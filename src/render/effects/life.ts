// Ambient life: bird flocks that burst off roofs and trees when the fighting comes near (species and roosts per
// biome) and a few circling high overhead, fireflies over calm night fields, moths around street lamps, embers
// drifting through industrial and burning places, and how much ash falls.
import type { World } from '../../sim/types.ts';
import type { GameMap } from '../../sim/terrain.ts';
import type { Toolkit } from './toolkit.ts';
import type { Ev } from '../types.ts';
import type { Variant } from '../../config/records.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { FX } from '../../config/index.ts';
import { clamp, TAU } from '../../core/math.ts';
import { createBirdGeometry } from '../models.ts';
import { rgb, rand, pick, hash, NO_FLOOR, emits } from './util.ts';
import { liveInstances, prefixUploader } from '../geometry.ts';

interface Roost { x: number; y: number; h: number; cool: number; id: number }
interface Lamp { x: number; y: number; h: number; d2?: number }
type BirdBiome = Variant<typeof BD.biomes[keyof typeof BD.biomes]>;

const BD = FX.birds;
const FF = FX.fireflies;
const MO = FX.moths;
const EM = FX.embers;

/** Instanced flock with wing flapping in the vertex shader (aBird = phase, amplitude per instance). */
function createFlockMesh(scene: Three.Scene, max: number) {
  const geo = createBirdGeometry();
  const flap = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aBird', flap);
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: BD.emissive });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aWing;\nattribute vec2 aBird;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float fl = sin(aBird.x);
      transformed.y += fl * aBird.y * aWing * 0.55;
      transformed.z *= 1.0 - 0.18 * aBird.y * aWing * max(fl, 0.0);`);
  };
  mat.customProgramCacheKey = () => 'bird-flock';
  const mesh = liveInstances(THREE, geo, mat, max);
  scene.add(mesh);
  return { mesh, flap, geo, mat, upload: prefixUploader([mesh.instanceMatrix, mesh.instanceColor, flap]) };
}

/** Ambient life on the shared toolkit: returns {handlers, draw(world, dt), dispose()}. */
export function createLife(fx: Toolkit) {
  const { streaks, ground } = fx;
  const em = fx.em;
  const flock = createFlockMesh(fx.scene, fx.Q.birds);
  const species = Object.fromEntries(Object.entries(BD.species).map(([kind, definition]) => [kind, { ...definition, c: new THREE.Color(definition.color) }]));
  const birds = Array.from({ length: fx.Q.birds }, () => ({
    on: false, mode: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hx: 1, hz: 0, phase: 0, amp: 1, life: 0, sp: null as typeof species[string] | null, seed: 0, y0: 0,
    cx: 0, cz: 0, ang: 0, rad: 0, alt: 0,
  }));
  const colors = { firefly: rgb(FF.color), moth: rgb(MO.color), ember: rgb(EM.color, EM.gain) };
  const m4 = new THREE.Matrix4(), orientation = new THREE.Quaternion(), rotation = new THREE.Euler(), vector = new THREE.Vector3(), direction = new THREE.Vector3();

  let map: GameMap | null = null, biome: BirdBiome | null = null;
  let roosts: Roost[] = [], lamps: Lamp[] = [], nearLamps: Lamp[] = [], lampT = 0, shotPending = false, shotT = 0;
  let fireflyOn = false, mothOn = false, emberRate = 0;
  const motes = Array.from({ length: Math.round(fx.Q.motes * FF.share) }, () => ({ on: false, x: 0, y: 0, z: 0, seed: 0, rate: 1 }));

  /** Rebuild roosts, lamps and the ambient switches for a new map. */
  function syncMap(nextMap: GameMap) {
    if (nextMap === map) return;
    map = nextMap;
    biome = BD.biomes[nextMap?.biome as keyof typeof BD.biomes] || null;
    roosts = [];
    if (biome) {
      const kinds = new Set(biome.roosts), share = biome.share;
      const cand = (nextMap.obstacles || []).filter((obstacle) => kinds.has(obstacle.kind) && hash(obstacle.id * 1.37 + 0.5) < share);
      const stride = Math.max(1, Math.ceil(cand.length / BD.maxRoosts));
      for (let index = 0; index < cand.length; index += stride) {
        const obstacle = cand[index];
        roosts.push({ x: obstacle.x, y: obstacle.y, h: (obstacle.height || 40) * BD.perch, cool: 0, id: obstacle.id });
      }
    }
    lamps = (nextMap?.decor || []).filter((decoration) => MO.lamps[decoration.kind as keyof typeof MO.lamps]).map((decoration) => ({
      x: decoration.x, y: decoration.y,
      h: MO.lamps[decoration.kind as keyof typeof MO.lamps] * (decoration.scale || 1)
    }));
    nearLamps = [];
    lampT = 0;
    const time = nextMap?.time || 'night', wk = nextMap?.weather?.kind || 'clear';
    fireflyOn = FF.biomes.includes(nextMap?.biome) && FF.times.includes(time) && FF.weather.includes(wk);
    mothOn = MO.times.includes(time) && MO.weather.includes(wk);
    emberRate = (EM.byBiome[nextMap?.biome as keyof typeof EM.byBiome] || 0) + (EM.byWeather[wk as keyof typeof EM.byWeather] || 0);
    const ashLook = FX.ash;
    fx.ash.setDensity(nextMap?.weather ? (ashLook.byWeather[wk as keyof typeof ashLook.byWeather] ?? 0) + (ashLook.byBiome[nextMap.biome as keyof typeof ashLook.byBiome] || 0) : ashLook.fallback);
    for (const bird of birds) bird.on = false;
    for (const mote of motes) mote.on = false;
    if (biome?.circling) spawnCircling(biome.circling);
  }

  function freeBird() {
    return birds.find((bird) => !bird.on) || null;
  }

  /** A flock bursts off a roost, fleeing away from (sx, sy). */
  function burstFlock(roost: Roost, sx: number, sy: number) {
    if (!biome) return;
    const sp = species[biome.species] || species.crow;
    const groundY = ground(roost.x, roost.y);
    let ax = roost.x - sx, az = roost.y - sy;
    const distance = Math.hypot(ax, az);
    if (distance > 1e-3) { ax /= distance; az /= distance; } else { const angle = Math.random() * TAU; ax = Math.cos(angle); az = Math.sin(angle); }
    const base = Math.atan2(az, ax) + rand(-0.5, 0.5);
    const burstLook = BD.burst;
    for (let index = 0, count = Math.max(1, Math.round(pick(biome.flock) * (0.5 + 0.5 * em))); index < count; index++) {
      const bird = freeBird();
      if (!bird) return;
      const height = base + rand(-0.6, 0.6), out = pick(burstLook.out);
      Object.assign(bird, {
        on: true, mode: 0, sp, x: roost.x + rand(-12, 12), y: groundY + roost.h + rand(-4, 4), z: roost.y + rand(-12, 12), hx: Math.cos(height), hz: Math.sin(height),
        vx: Math.cos(height) * out, vy: pick(burstLook.up), vz: Math.sin(height) * out, phase: rand(0, TAU), amp: 1, life: BD.life * rand(0.8, 1.2), seed: Math.random() * 100,
      });
      bird.y0 = bird.y;
    }
  }

  /** A few birds riding thermals high over the camera. */
  function spawnCircling([kind, count]: [string,number]) {
    const sp = species[kind] || species.crow, CI = BD.circle;
    const cx = fx.camPos.x + rand(-400, 400), cz = fx.camPos.z + rand(-400, 400);
    for (let index = 0; index < count; index++) {
      const bird = freeBird();
      if (!bird) return;
      Object.assign(bird, { on: true, mode: 1, sp, cx, cz, alt: pick(CI.altitude), rad: pick(CI.radius), ang: Math.random() * TAU, phase: rand(0, TAU),
        amp: 0.15, life: Infinity, seed: Math.random() * 100 });
    }
  }

  /** Something loud at (x, y): flocks within radius R take off (the nearest few roosts, each then rests a while). */
  function disturb(posX: number, posY: number, radius: number) {
    if (!biome || !Number.isFinite(posX + posY + radius)) return;
    const now = fx.now, R2 = radius * radius;
    for (let index = 0; index < BD.flocksPerEvent; index++) {
      let best = null, bd = R2;
      for (const roost of roosts) {
        if (roost.cool > now) continue;
        const distance = (roost.x - posX) ** 2 + (roost.y - posY) ** 2;
        if (distance < bd) { bd = distance; best = roost; }
      }
      if (!best) return;
      best.cool = now + BD.cooldown * rand(0.8, 1.3);
      burstFlock(best, posX, posY);
    }
  }

  function updateBirds(dt: number) {
    const burstLook = BD.burst, CI = BD.circle, cam = fx.camPos;
    let count = 0;
    const ic = flock.mesh.instanceColor.array, fa = flock.flap.array;
    for (const bird of birds) {
      if (!bird.on || !bird.sp) continue;
      const sp = bird.sp;
      if (bird.mode === 1) { // circling: glide on a wide ring, flap now and then, move with the camera when left behind
        if ((bird.cx - cam.x) ** 2 + (bird.cz - cam.z) ** 2 > CI.relocate * CI.relocate) { bird.cx = cam.x + rand(-300, 300); bird.cz = cam.z + rand(-300, 300); }
        const angularSpeed = (CI.speed * sp.speed) / 100; // rad/s
        bird.ang += angularSpeed * dt;
        bird.x = bird.cx + Math.cos(bird.ang) * bird.rad; bird.z = bird.cz + Math.sin(bird.ang) * bird.rad;
        bird.y = ground(bird.cx, bird.cz) + bird.alt + Math.sin(fx.now * 0.3 + bird.seed) * 20;
        bird.vx = -Math.sin(bird.ang) * bird.rad * angularSpeed; bird.vz = Math.cos(bird.ang) * bird.rad * angularSpeed; bird.vy = 0;
        bird.amp = Math.sin(fx.now * 0.4 + bird.seed) > 0.7 ? 1 : 0.12;
      } else { // fleeing: climb hard, then level off and fly away, wandering a little
        bird.life -= dt;
        const climbing = bird.y - bird.y0 < 140;
        const wob = Math.sin(fx.now * 1.7 + bird.seed) * burstLook.wander * dt;
        const hx = bird.hx * Math.cos(wob) - bird.hz * Math.sin(wob), hz = bird.hx * Math.sin(wob) + bird.hz * Math.cos(wob);
        bird.hx = hx; bird.hz = hz;
        const gain = Math.min(1, dt * burstLook.turn);
        bird.vx += (hx * sp.speed - bird.vx) * gain;
        bird.vz += (hz * sp.speed - bird.vz) * gain;
        bird.vy += ((climbing ? sp.climb : 5) - bird.vy) * gain;
        bird.x += bird.vx * dt; bird.y += bird.vy * dt; bird.z += bird.vz * dt;
        bird.amp = climbing || Math.sin(fx.now * 0.9 + bird.seed) > -0.2 ? 1 : 0.15;
        if (bird.life <= 0 || (bird.x - cam.x) ** 2 + (bird.z - cam.z) ** 2 > BD.despawn * BD.despawn) { bird.on = false; continue; }
      }
      bird.phase = (bird.phase + sp.flap * TAU * dt * (bird.amp > 0.5 ? 1 : 0.2)) % (TAU * 1000);
      const hs = Math.hypot(bird.vx, bird.vz);
      rotation.set(0, -Math.atan2(bird.vz, bird.vx), clamp(Math.atan2(bird.vy, Math.max(hs, 1)) * 0.6, -0.6, 0.6), 'YZX');
      m4.compose(vector.set(bird.x, bird.y, bird.z), orientation.setFromEuler(rotation), direction.set(sp.size * 2, sp.size * 2, sp.size * 2));
      m4.toArray(flock.mesh.instanceMatrix.array, count * 16);
      ic[count * 3] = sp.c.r; ic[count * 3 + 1] = sp.c.g; ic[count * 3 + 2] = sp.c.b;
      fa[count * 2] = bird.phase; fa[count * 2 + 1] = bird.amp;
      count++;
    }
    flock.mesh.count = count;
    flock.mesh.visible = count > 0;
    flock.upload(count);
  }

  function drawFireflies() {
    if (!fireflyOn || !map?.surface) return;
    const cam = fx.camPos, now = fx.now, far = FF.range[1] * 1.2;
    let tries = FF.tries;
    for (const mote of motes) {
      if (!mote.on) {
        if (tries-- <= 0) continue;
        const angle = Math.random() * TAU, distance = rand(FF.range[0], FF.range[1]);
        const posX = cam.x + Math.cos(angle) * distance, posZ = cam.z + Math.sin(angle) * distance;
        if (!FF.surfaces.includes(fx.surface(posX, posZ))) continue;
        Object.assign(mote, { on: true, x: posX, z: posZ, y: ground(posX, posZ) + pick(FF.height), seed: Math.random() * 100, rate: pick(FF.blink) });
        continue;
      }
      if ((mote.x - cam.x) ** 2 + (mote.z - cam.z) ** 2 > far * far) { mote.on = false; continue; }
      const second = Math.max(0, Math.sin(now * mote.rate * TAU * 0.5 + mote.seed * 10));
      const glow = second * second * second * second;
      if (glow < 0.02) continue;
      const wander = FF.wander, speed = FF.speed;
      streaks.glow(mote.x + Math.sin(now * speed * 1.3 + mote.seed * 7) * wander, mote.y + Math.sin(now * 0.9 + mote.seed) * 4, mote.z + Math.cos(now * speed + mote.seed * 3) * wander,
        FF.size, colors.firefly, FF.gain * glow);
    }
  }

  function drawMoths(dt: number) {
    if (!mothOn || !lamps.length) return;
    const cam = fx.camPos;
    if ((lampT -= dt) <= 0) { // re-pick the nearest lamps now and then
      lampT = MO.every;
      nearLamps.length = 0;
      const R2 = MO.range * MO.range;
      for (const lamp of lamps) {
        lamp.d2 = (lamp.x - cam.x) ** 2 + (lamp.y - cam.z) ** 2;
        if (lamp.d2 < R2) nearLamps.push(lamp);
      }
      nearLamps.sort((first, second) => first.d2! - second.d2!);
      nearLamps.length = Math.min(nearLamps.length, MO.nearest);
    }
    const now = fx.now, orbit = MO.orbit;
    for (let li = 0; li < nearLamps.length; li++) {
      const lamp = nearLamps[li], gy = ground(lamp.x, lamp.y) + lamp.h;
      for (let index = 0; index < MO.perLamp; index++) {
        const sd = li * 13.7 + index * 3.1, r1 = MO.rate[0] + hash(sd) * (MO.rate[1] - MO.rate[0]), r2 = r1 * 1.37, r3 = r1 * 0.83, t0 = now - 0.04;
        const ax = lamp.x + Math.sin(t0 * r1 + sd) * orbit, ay = gy + Math.sin(t0 * r2 + sd * 2) * orbit * 0.6, az = lamp.y + Math.cos(t0 * r3 + sd * 3) * orbit;
        const bx = lamp.x + Math.sin(now * r1 + sd) * orbit, by = gy + Math.sin(now * r2 + sd * 2) * orbit * 0.6, bz = lamp.y + Math.cos(now * r3 + sd * 3) * orbit;
        streaks.add(ax, ay, az, bx, by, bz, MO.size, colors.moth, MO.gain, 0.3);
      }
    }
  }

  function drawEmbers(dt: number) {
    if (emberRate <= 0) return;
    const cam = fx.camPos, [wx, wz] = map?.weather?.wind || [0, 0];
    for (let index = 0, count = emits(emberRate * em * dt); index < count; index++) {
      const posX = cam.x + rand(-0.5, 0.5) * EM.box, posZ = cam.z + rand(-0.5, 0.5) * EM.box, groundY = ground(posX, posZ);
      fx.spark(posX, groundY + pick(EM.height), posZ, wx * EM.wind + rand(-12, 12), rand(5, 20), wz * EM.wind + rand(-12, 12), colors.ember, rand(0.6, 1.3),
        pick(EM.life), EM.width, EM.width * 0.4, -EM.rise * 0.5, 0.5, 0.05, NO_FLOOR);
    }
  }

  const scareLook = BD.scare;
  return {
    handlers: {
      shot: () => { shotPending = true; },
      rocketSalvo: () => { shotPending = true; },
      explosion: (ev: Ev<'explosion'>) => disturb(ev.x, ev.y, Math.max(scareLook.min, (ev.radius || 60) * scareLook.explosion)),
      chainBlast: (ev: Ev<'chainBlast'>) => disturb(ev.x, ev.y, scareLook.chainBlast),
      collapse: (ev: Ev<'collapse'>) => disturb(ev.x, ev.y, scareLook.collapse),
    },
    /** Per-frame: flocks, fireflies, moths, embers (and roosts/lamps for a new map). */
    draw(world: World, dt: number) {
      syncMap(world.map);
      shotT -= dt;
      if (shotPending && shotT <= 0 && world.player) {
        shotPending = false;
        shotT = scareLook.shotEvery;
        disturb(world.player.x, world.player.y, scareLook.shot);
      }
      updateBirds(dt);
      drawFireflies();
      drawMoths(dt);
      drawEmbers(dt);
    },
    dispose() {
      fx.scene.remove(flock.mesh);
      flock.mesh.dispose();
      flock.geo.dispose();
      flock.mat.dispose();
    },
  };
}
