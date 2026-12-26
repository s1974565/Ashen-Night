// Ambient life: bird flocks that burst off roofs and trees when the fighting comes near (species and roosts per
// biome) and a few circling high overhead, fireflies over calm night fields, moths around street lamps, embers
// drifting through industrial and burning places, and how much ash falls.
import * as THREE from 'three';
import { FX } from '../../config/index.js';
import { clamp, TAU } from '../../core/math.js';
import { createBirdGeometry } from '../models.js';
import { rgb, rand, pick, hash, NO_FLOOR, emits } from './util.js';
import { liveInstances, prefixUploader } from '../geometry.js';

const BD = FX.birds;
const FF = FX.fireflies;
const MO = FX.moths;
const EM = FX.embers;

/** Instanced flock with wing flapping in the vertex shader (aBird = phase, amplitude per instance). */
function createFlockMesh(scene, max) {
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
export function createLife(fx) {
  const { streaks, ground } = fx;
  const em = fx.em;
  const flock = createFlockMesh(fx.scene, fx.Q.birds);
  const species = Object.fromEntries(Object.entries(BD.species).map(([k, s]) => [k, { ...s, c: new THREE.Color(s.color) }]));
  const birds = Array.from({ length: fx.Q.birds }, () => ({
    on: false, mode: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hx: 1, hz: 0, phase: 0, amp: 1, life: 0, sp: null, seed: 0, y0: 0,
    cx: 0, cz: 0, ang: 0, rad: 0, alt: 0,
  }));
  const C = { firefly: rgb(FF.color), moth: rgb(MO.color), ember: rgb(EM.color, EM.gain) };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();

  let map = null, biome = null, roosts = [], lamps = [], nearLamps = [], lampT = 0, shotPending = false, shotT = 0;
  let fireflyOn = false, mothOn = false, emberRate = 0;
  const motes = Array.from({ length: Math.round(fx.Q.motes * FF.share) }, () => ({ on: false, x: 0, y: 0, z: 0, seed: 0, rate: 1 }));

  /** Rebuild roosts, lamps and the ambient switches for a new map. */
  function syncMap(m) {
    if (m === map) return;
    map = m;
    biome = BD.biomes[m?.biome] || null;
    roosts = [];
    if (biome) {
      const kinds = new Set(biome.roosts);
      const cand = (m.obstacles || []).filter((o) => kinds.has(o.kind) && hash(o.id * 1.37 + 0.5) < biome.share);
      const stride = Math.max(1, Math.ceil(cand.length / BD.maxRoosts));
      for (let i = 0; i < cand.length; i += stride) {
        const o = cand[i];
        roosts.push({ x: o.x, y: o.y, h: (o.height || 40) * BD.perch, cool: 0, id: o.id });
      }
    }
    lamps = (m?.decor || []).filter((d) => MO.lamps[d.kind]).map((d) => ({ x: d.x, y: d.y, h: MO.lamps[d.kind] * (d.scale || 1) }));
    nearLamps = [];
    lampT = 0;
    const time = m?.time || 'night', wk = m?.weather?.kind || 'clear';
    fireflyOn = FF.biomes.includes(m?.biome) && FF.times.includes(time) && FF.weather.includes(wk);
    mothOn = MO.times.includes(time) && MO.weather.includes(wk);
    emberRate = (EM.byBiome[m?.biome] || 0) + (EM.byWeather[wk] || 0);
    const A = FX.ash;
    fx.ash.setDensity(m?.weather ? (A.byWeather[wk] ?? 0) + (A.byBiome[m.biome] || 0) : A.fallback);
    for (const b of birds) b.on = false;
    for (const f of motes) f.on = false;
    if (biome?.circling) spawnCircling(biome.circling);
  }

  function freeBird() {
    return birds.find((b) => !b.on) || null;
  }

  /** A flock bursts off a roost, fleeing away from (sx, sy). */
  function burstFlock(r, sx, sy) {
    const sp = species[biome.species] || species.crow;
    const g = ground(r.x, r.y);
    let ax = r.x - sx, az = r.y - sy;
    const l = Math.hypot(ax, az);
    if (l > 1e-3) { ax /= l; az /= l; } else { const a = Math.random() * TAU; ax = Math.cos(a); az = Math.sin(a); }
    const base = Math.atan2(az, ax) + rand(-0.5, 0.5);
    const B = BD.burst;
    for (let i = 0, n = Math.max(1, Math.round(pick(biome.flock) * (0.5 + 0.5 * em))); i < n; i++) {
      const b = freeBird();
      if (!b) return;
      const h = base + rand(-0.6, 0.6), out = pick(B.out);
      Object.assign(b, {
        on: true, mode: 0, sp, x: r.x + rand(-12, 12), y: g + r.h + rand(-4, 4), z: r.y + rand(-12, 12), hx: Math.cos(h), hz: Math.sin(h),
        vx: Math.cos(h) * out, vy: pick(B.up), vz: Math.sin(h) * out, phase: rand(0, TAU), amp: 1, life: BD.life * rand(0.8, 1.2), seed: Math.random() * 100,
      });
      b.y0 = b.y;
    }
  }

  /** A few birds riding thermals high over the camera. */
  function spawnCircling([kind, n]) {
    const sp = species[kind] || species.crow, CI = BD.circle;
    const cx = fx.camPos.x + rand(-400, 400), cz = fx.camPos.z + rand(-400, 400);
    for (let i = 0; i < n; i++) {
      const b = freeBird();
      if (!b) return;
      Object.assign(b, { on: true, mode: 1, sp, cx, cz, alt: pick(CI.altitude), rad: pick(CI.radius), ang: Math.random() * TAU, phase: rand(0, TAU),
        amp: 0.15, life: Infinity, seed: Math.random() * 100 });
    }
  }

  /** Something loud at (x, y): flocks within radius R take off (the nearest few roosts, each then rests a while). */
  function disturb(x, y, R) {
    if (!biome || !Number.isFinite(x + y + R)) return;
    const now = fx.now, R2 = R * R;
    for (let k = 0; k < BD.flocksPerEvent; k++) {
      let best = null, bd = R2;
      for (const r of roosts) {
        if (r.cool > now) continue;
        const d = (r.x - x) ** 2 + (r.y - y) ** 2;
        if (d < bd) { bd = d; best = r; }
      }
      if (!best) return;
      best.cool = now + BD.cooldown * rand(0.8, 1.3);
      burstFlock(best, x, y);
    }
  }

  function updateBirds(dt) {
    const B = BD.burst, CI = BD.circle, cam = fx.camPos;
    let n = 0;
    const ic = flock.mesh.instanceColor.array, fa = flock.flap.array;
    for (const b of birds) {
      if (!b.on) continue;
      const sp = b.sp;
      if (b.mode === 1) { // circling: glide on a wide ring, flap now and then, move with the camera when left behind
        if ((b.cx - cam.x) ** 2 + (b.cz - cam.z) ** 2 > CI.relocate * CI.relocate) { b.cx = cam.x + rand(-300, 300); b.cz = cam.z + rand(-300, 300); }
        const w = (CI.speed * sp.speed) / 100; // rad/s
        b.ang += w * dt;
        b.x = b.cx + Math.cos(b.ang) * b.rad; b.z = b.cz + Math.sin(b.ang) * b.rad;
        b.y = ground(b.cx, b.cz) + b.alt + Math.sin(fx.now * 0.3 + b.seed) * 20;
        b.vx = -Math.sin(b.ang) * b.rad * w; b.vz = Math.cos(b.ang) * b.rad * w; b.vy = 0;
        b.amp = Math.sin(fx.now * 0.4 + b.seed) > 0.7 ? 1 : 0.12;
      } else { // fleeing: climb hard, then level off and fly away, wandering a little
        b.life -= dt;
        const climbing = b.y - b.y0 < 140;
        const wob = Math.sin(fx.now * 1.7 + b.seed) * B.wander * dt;
        const hx = b.hx * Math.cos(wob) - b.hz * Math.sin(wob), hz = b.hx * Math.sin(wob) + b.hz * Math.cos(wob);
        b.hx = hx; b.hz = hz;
        const k = Math.min(1, dt * B.turn);
        b.vx += (hx * sp.speed - b.vx) * k;
        b.vz += (hz * sp.speed - b.vz) * k;
        b.vy += ((climbing ? sp.climb : 5) - b.vy) * k;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        b.amp = climbing || Math.sin(fx.now * 0.9 + b.seed) > -0.2 ? 1 : 0.15;
        if (b.life <= 0 || (b.x - cam.x) ** 2 + (b.z - cam.z) ** 2 > BD.despawn * BD.despawn) { b.on = false; continue; }
      }
      b.phase = (b.phase + sp.flap * TAU * dt * (b.amp > 0.5 ? 1 : 0.2)) % (TAU * 1000);
      const hs = Math.hypot(b.vx, b.vz);
      e.set(0, -Math.atan2(b.vz, b.vx), clamp(Math.atan2(b.vy, Math.max(hs, 1)) * 0.6, -0.6, 0.6), 'YZX');
      m4.compose(p.set(b.x, b.y, b.z), q.setFromEuler(e), s.set(sp.size * 2, sp.size * 2, sp.size * 2));
      m4.toArray(flock.mesh.instanceMatrix.array, n * 16);
      ic[n * 3] = sp.c.r; ic[n * 3 + 1] = sp.c.g; ic[n * 3 + 2] = sp.c.b;
      fa[n * 2] = b.phase; fa[n * 2 + 1] = b.amp;
      n++;
    }
    flock.mesh.count = n;
    flock.upload(n);
  }

  function drawFireflies() {
    if (!fireflyOn || !map?.surface) return;
    const cam = fx.camPos, t = fx.now, far = FF.range[1] * 1.2;
    let tries = FF.tries;
    for (const f of motes) {
      if (!f.on) {
        if (tries-- <= 0) continue;
        const a = Math.random() * TAU, d = rand(FF.range[0], FF.range[1]);
        const x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d;
        if (!FF.surfaces.includes(fx.surface(x, z))) continue;
        Object.assign(f, { on: true, x, z, y: ground(x, z) + pick(FF.height), seed: Math.random() * 100, rate: pick(FF.blink) });
        continue;
      }
      if ((f.x - cam.x) ** 2 + (f.z - cam.z) ** 2 > far * far) { f.on = false; continue; }
      const b = Math.max(0, Math.sin(t * f.rate * TAU * 0.5 + f.seed * 10));
      const glow = b * b * b * b;
      if (glow < 0.02) continue;
      const w = FF.wander, k = FF.speed;
      streaks.glow(f.x + Math.sin(t * k * 1.3 + f.seed * 7) * w, f.y + Math.sin(t * 0.9 + f.seed) * 4, f.z + Math.cos(t * k + f.seed * 3) * w,
        FF.size, C.firefly, FF.gain * glow);
    }
  }

  function drawMoths(dt) {
    if (!mothOn || !lamps.length) return;
    const cam = fx.camPos;
    if ((lampT -= dt) <= 0) { // re-pick the nearest lamps now and then
      lampT = MO.every;
      nearLamps.length = 0;
      const R2 = MO.range * MO.range;
      for (const l of lamps) {
        l.d2 = (l.x - cam.x) ** 2 + (l.y - cam.z) ** 2;
        if (l.d2 < R2) nearLamps.push(l);
      }
      nearLamps.sort((a, b) => a.d2 - b.d2);
      nearLamps.length = Math.min(nearLamps.length, MO.nearest);
    }
    const t = fx.now, o = MO.orbit;
    for (let li = 0; li < nearLamps.length; li++) {
      const l = nearLamps[li], gy = ground(l.x, l.y) + l.h;
      for (let i = 0; i < MO.perLamp; i++) {
        const sd = li * 13.7 + i * 3.1, r1 = MO.rate[0] + hash(sd) * (MO.rate[1] - MO.rate[0]), r2 = r1 * 1.37, r3 = r1 * 0.83, t0 = t - 0.04;
        const ax = l.x + Math.sin(t0 * r1 + sd) * o, ay = gy + Math.sin(t0 * r2 + sd * 2) * o * 0.6, az = l.y + Math.cos(t0 * r3 + sd * 3) * o;
        const bx = l.x + Math.sin(t * r1 + sd) * o, by = gy + Math.sin(t * r2 + sd * 2) * o * 0.6, bz = l.y + Math.cos(t * r3 + sd * 3) * o;
        streaks.add(ax, ay, az, bx, by, bz, MO.size, C.moth, MO.gain, 0.3);
      }
    }
  }

  function drawEmbers(dt) {
    if (emberRate <= 0) return;
    const cam = fx.camPos, [wx, wz] = map?.weather?.wind || [0, 0];
    for (let i = 0, n = emits(emberRate * em * dt); i < n; i++) {
      const x = cam.x + rand(-0.5, 0.5) * EM.box, z = cam.z + rand(-0.5, 0.5) * EM.box, g = ground(x, z);
      fx.spark(x, g + pick(EM.height), z, wx * EM.wind + rand(-12, 12), rand(5, 20), wz * EM.wind + rand(-12, 12), C.ember, rand(0.6, 1.3),
        pick(EM.life), EM.width, EM.width * 0.4, -EM.rise * 0.5, 0.5, 0.05, NO_FLOOR);
    }
  }

  const S = BD.scare;
  return {
    handlers: {
      shot: () => { shotPending = true; },
      rocketSalvo: () => { shotPending = true; },
      explosion: (ev) => disturb(ev.x, ev.y, Math.max(S.min, (ev.radius || 60) * S.explosion)),
      chainBlast: (ev) => disturb(ev.x, ev.y, S.chainBlast),
      collapse: (ev) => disturb(ev.x, ev.y, S.collapse),
      lightning: (ev) => { if (ev.phase !== 'warn') disturb(ev.x, ev.y, S.lightning); },
    },
    /** Per-frame: flocks, fireflies, moths, embers (and roosts/lamps for a new map). */
    draw(w, dt) {
      syncMap(w.map);
      shotT -= dt;
      if (shotPending && shotT <= 0 && w.player) {
        shotPending = false;
        shotT = S.shotEvery;
        disturb(w.player.x, w.player.y, S.shot);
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
