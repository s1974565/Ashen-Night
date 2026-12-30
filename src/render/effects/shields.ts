// The energy shields over the swarm's large bases and the mother of its nests (sim/shields.ts; those over its gates: energydome.ts): a dome of hexagonal cells in the colour of embers. Hits run over it in
// rings; the weaker it gets, the more of its cells go out while the seams between them burn, and in the end it bursts into its triangles.
import type { World, Shielded } from '../../sim/types.ts';
import type { Position, Ev, Disc } from '../types.ts';
import type { Toolkit } from './toolkit.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { FX } from '../../config/index.ts';
import { clamp, TAU } from '../../core/math.ts';
import { valueNoise } from '../../core/noise.ts';
import { ADD, FOG_FADE, withFog } from './glsl.ts';
import { budget, count, hash, pick, rand, rgb } from './util.ts';

type ShieldDraw = ReturnType<typeof createDome>;
type Dome = NonNullable<Shielded['shield']>;

const shieldLook = FX.shield, burstLook = shieldLook.burst;

/** The numbers of FX.shield.look, hit and shard as the shaders read them: LOOK_rim, HIT_life, SHARD_spin ... */
const DEFINES = Object.fromEntries((['look', 'hit', 'shard'] as const).flatMap((part) =>
  Object.entries(shieldLook[part]).map(([name, value]) => [`${part.toUpperCase()}_${name}`, value.toFixed(4)])));

// aMid: middle of its triangle, aCorner: which corner of it, aCells: a random number for the cell around each corner; uBroken: s since it burst
const VERT = `
attribute vec3 aMid; attribute vec3 aCorner; attribute vec3 aCells;
uniform vec3 uSize; uniform float uBroken;
varying vec3 vAt; varying vec3 vN; varying vec3 vView; varying vec3 vCorner; varying vec3 vCells; varying float vGone;
#include <fog_pars_vertex>
void main() {
  vec3 at = position * uSize, mid = aMid * uSize;
  float t = max(0.0, uBroken - (1.0 - clamp(aMid.y, 0.0, 1.0)) * SHARD_spread - aCells.x * SHARD_scatter); // from the top down
  vGone = clamp(t / SHARD_life, 0.0, 1.0);
  if (t > 0.0) { // a shard flies off, turning, and falls
    float a = t * (aCells.y - 0.5) * SHARD_spin, c = cos(a), s = sin(a);
    vec3 d = (at - mid) * (1.0 - vGone * vGone);
    d = vec3(c * d.x - s * d.y, s * d.x + c * d.y, d.z);
    d = vec3(d.x, c * d.y - s * d.z, s * d.y + c * d.z);
    at = mid + d + aMid * t * SHARD_speed * (0.3 + aCells.z);
    at.y -= SHARD_gravity * 0.5 * t * t;
  }
  vec4 mvPosition = modelViewMatrix * vec4(at, 1.0);
  vAt = at; vCorner = aCorner; vCells = aCells;
  vN = normalMatrix * (position / uSize);
  vView = -mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

// The nearest corner of its triangle says which cell a point lies in and how far away the seam is. uHits: where each hit was met and when,
// uForce: how hard; uLeft: share of its strength
const FRAG = `
uniform vec3 uColor; uniform vec3 uHot; uniform vec4 uHits[HITS]; uniform float uForce[HITS]; uniform float uTime; uniform float uLeft; uniform float uGain;
varying vec3 vAt; varying vec3 vN; varying vec3 vView; varying vec3 vCorner; varying vec3 vCells; varying float vGone;
#include <fog_pars_fragment>
void main() {
  if (vGone >= 1.0) discard;
  float top = max(vCorner.x, max(vCorner.y, vCorner.z)), low = min(vCorner.x, min(vCorner.y, vCorner.z)), gap = 2.0 * top + low - 1.0;
  float cell = vCorner.x >= top ? vCells.x : vCorner.y >= top ? vCells.y : vCells.z;
  float px = max(fwidth(gap), 1e-4);
  float seam = (1.0 - smoothstep(LOOK_seam, LOOK_seam + px * 1.5, gap)) * min(1.0, LOOK_seam / px + 0.1); // thinner than a pixel: fainter
  float rim = 1.0 - clamp(abs(dot(vN, vView)) * inversesqrt(max(dot(vN, vN) * dot(vView, vView), 1e-12)), 0.0, 1.0);
  rim *= rim * rim;
  float foot = 1.0 - smoothstep(0.0, LOOK_foot, abs(vAt.y));
  float worn = 1.0 - uLeft, beat = 0.5 + 0.5 * sin(uTime * (2.0 + 7.0 * cell) + cell * 40.0);
  float dead = smoothstep(0.0, 0.08, worn * LOOK_dead - cell) * (0.7 + 0.3 * beat);
  float light = (LOOK_body * (0.5 + cell * beat) + rim * LOOK_rim + foot * LOOK_footGain) * (1.0 - 0.9 * dead)
    + seam * (LOOK_seamGain * (0.25 + rim) + worn * dead * beat * LOOK_crack);
  float hot = seam * dead * beat;
  for (int i = 0; i < HITS; i++) {
    float q = clamp((uTime - uHits[i].w) / HIT_life, 0.0, 1.0), reach = max(HIT_reach * uForce[i], 1.0), d = distance(vAt, uHits[i].xyz);
    float ring = 1.0 - smoothstep(0.0, reach * 0.16, abs(d - reach * sqrt(q))), glow = 1.0 - smoothstep(0.0, reach * 0.6, d);
    float met = (ring * 0.7 + glow * (1.0 - q)) * (1.0 - q) * (0.35 + 0.5 * cell + seam * 1.5);
    light += met * HIT_gain;
    hot += met;
  }
  if (vGone > 0.0) {
    light = (0.4 + cell) * (1.0 - vGone) * SHARD_gain;
    hot = 1.0 - vGone;
  }
  gl_FragColor = vec4(mix(uColor, uHot, clamp(hot, 0.0, 1.0)) * light * uGain * (gl_FrontFacing ? 1.0 : LOOK_behind), 1.0);
  ${FOG_FADE}
}`;

/** Step generator: the dome each shield is drawn with, radius 1, down to a little under its foot: loose triangles whose corners are the middles of the cells. */
function* domeGeometry() {
  const whole = new THREE.IcosahedronGeometry(1, shieldLook.cells), from = whole.getAttribute('position').array;
  const at = [], mid = [], corner = [], cells = [], key = (value: number) => Math.round(value * 500);
  yield;
  for (let index = 0; index < from.length; index += 9) {
    const tri = from.subarray(index, index + 9), map = [0, 1, 2].map((gain) => (tri[gain] + tri[gain + 3] + tri[gain + 6]) / 3);
    if (map[1] < -shieldLook.under) continue;
    const ids = [0, 3, 6].map((gain) => hash(key(tri[gain]) + key(tri[gain + 1]) * 1.7 + key(tri[gain + 2]) * 2.3));
    at.push(...tri);
    corner.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
    for (let slot = 0; slot < 3; slot++) {
      mid.push(...map);
      cells.push(...ids);
    }
  }
  whole.dispose();
  const geometry = new THREE.BufferGeometry(), add = (name: string, values: number[]) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
  add('position', at);
  add('aMid', mid);
  add('aCorner', corner);
  add('aCells', cells);
  return geometry;
}

/** One dome, waiting for a base that has a shield. */
function createDome(fx: Toolkit, geometry: Three.BufferGeometry) {
  const own = {
    uSize: { value: new THREE.Vector3(1, 1, 1) }, uBroken: { value: 0 }, uLeft: { value: 1 }, uGain: { value: 1 },
    uHits: { value: Array.from({ length: fx.Q.shieldHits }, () => new THREE.Vector4(0, 0, 0, -1e3)) }, uForce: { value: new Array(fx.Q.shieldHits).fill(0) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: withFog({ ...own, uTime: fx.U.uTime, uColor: { value: new THREE.Color(shieldLook.color) }, uHot: { value: new THREE.Color(shieldLook.hot) } }),
    defines: { ...DEFINES, HITS: fx.Q.shieldHits }, vertexShader: VERT, fragmentShader: FRAG, fog: true, side: THREE.DoubleSide, ...ADD,
  });
  const mesh = new THREE.Mesh(geometry, material), hits = own.uHits.value;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  fx.scene.add(mesh);
  return {
    mesh, own, base: null as Shielded | null, broken: -1, // broken: s since it burst, less than 0 while it stands
    take(base: Shielded, shield: Dome) {
      this.base = base;
      mesh.position.set(base.x, shield.ground, base.y);
      own.uSize.value.set(shield.r, shield.h, shield.r);
    },
    /** A ring runs out from where it was hit, in place of the oldest one. */
    ring({ x: posX, y: posY, z: posZ }: Position, force: number) {
      let index = 0;
      for (let slot = 1; slot < hits.length; slot++) if (hits[slot].w < hits[index].w) index = slot;
      hits[index].set(posX - mesh.position.x, posZ - mesh.position.y, posY - mesh.position.z, fx.now);
      own.uForce.value[index] = force;
    },
    dispose() { fx.scene.remove(mesh); material.dispose(); },
  };
}

/** Step generator: the shields' effects on the shared toolkit -> {handlers, draw(world, dt), dispose}. */
export function* buildShieldEffects(fx: Toolkit) {
  const { spark, sparkBurst, flash, transient, lights, ground, em } = fx, geometry = yield* domeGeometry();
  yield;
  const domes = Array.from({ length: shieldLook.max }, () => createDome(fx, geometry)), domeOf = (id: number) => domes.find(({ base }) => base?.id === id);
  const ember = rgb(shieldLook.color, shieldLook.spark.gain), hot = rgb(shieldLook.hot), room = budget(shieldLook.hits);

  /** Sparks thrown back from where it was hit. */
  function sparks(dome: ShieldDraw, { x: posX, y: posY, z: posZ }: Position, force: number) {
    const sparkLook = shieldLook.spark, radius = dome.own.uSize.value.x;
    const nx = (posX - dome.mesh.position.x) / radius, nz = (posY - dome.mesh.position.z) / radius;
    for (let index = count(sparkLook.count * force * em, 1); index > 0; index--) {
      const speed = pick(sparkLook.speed);
      spark(posX, posZ, posY, nx * speed + rand(-1, 1) * sparkLook.side, rand(-0.3, 1) * sparkLook.side, nz * speed + rand(-1, 1) * sparkLook.side, ember, 1, pick(sparkLook.life), sparkLook.width, sparkLook.width * 0.3,
        420, 0.6, 0.04, ground(posX, posY) + 0.5);
    }
    flash(posX, posZ, posY, sparkLook.flash * force, hot, 0.8, 0.1);
  }

  /** Something met it; light rounds that come thick and fast show only now and then. */
  function met(ev: Position & { id: number }, amount: number) {
    const dome = domeOf(ev.id), force = clamp(Math.sqrt(amount / shieldLook.force.at), ...shieldLook.force.range);
    if (!dome || dome.broken >= 0 || (amount < shieldLook.force.at && !room(fx.now))) return;
    dome.ring(ev, force);
    sparks(dome, ev, force);
    const shield = dome.base?.shield;
    if (shield && amount >= shieldLook.blow.from * shield.maxHp) blow(ev, shield);
  }

  /** A large share of it goes at once: a flash where that was met, and a wave over all of it. */
  function blow({ x: posX, y: posY, z: posZ }: Position, { x: x0, y: y0, r: radius, ground: foot }: Dome) {
    const blowLook = shieldLook.blow;
    flash(posX, posZ, posY, blowLook.flash, hot, 1.3, 0.35);
    sparkBurst(posX, posZ, posY, count(blowLook.sparks * em, 16), blowLook.speed, hot, 1.8, 2.2, 300, 0.05, foot);
    transient('shockDome', x0, y0, foot, radius * blowLook.wave, 0.6, ember);
    lights.pulse(posX, posZ, posY, shieldLook.color, blowLook.light, radius * 2, 0.6);
  }

  /** Its strength is gone: a flash over all of it, a wave along the ground, sparks and embers from everywhere on it. */
  function burst({ x: posX, y: posY, r: radius, h: height }: Disc & { h: number }) {
    const y0 = ground(posX, posY);
    for (let index = count(burstLook.sparks * em, 30); index > 0; index--) {
      const angle = Math.random() * TAU, up = Math.random(), out = Math.sqrt(1 - up * up), cosine = Math.cos(angle) * out, sine = Math.sin(angle) * out, speed = pick(burstLook.speed);
      spark(posX + cosine * radius, y0 + up * height, posY + sine * radius, cosine * speed, rand(-0.2, 0.8) * speed, sine * speed, ember, 1, pick(burstLook.life), burstLook.width, burstLook.width * 0.3, burstLook.gravity, 0.7, 0.05,
        y0 + 0.5, (1 - up) * shieldLook.shard.spread);
    }
    flash(posX, y0 + height, posY, radius * burstLook.flash, hot, 1.2, 0.4);
    sparkBurst(posX, y0 + height, posY, count(burstLook.sparks * 0.3 * em, 10), burstLook.speed[1], hot, 1.6, 2, burstLook.gravity, 0.05, y0);
    transient('shock', posX, posY, y0, radius * burstLook.wave, 1.1, ember, 0.4);
    transient('shockDome', posX, posY, y0, radius * burstLook.shell, 0.7, ember);
    lights.pulse(posX, y0 + height * 1.3, posY, shieldLook.color, burstLook.light, radius * burstLook.reach, 1.1);
  }

  return {
    handlers: {
      shieldWear: (ev: Ev<'shieldWear'>) => met(ev, ev.amount),
      shieldTouch: (ev: Ev<'shieldTouch'>) => met(ev, shieldLook.force.at),
      shieldDown: (ev: Ev<'shieldDown'>) => { if (domeOf(ev.id)) burst(ev); },
    },
    draw(world: World, dt: number) {
      for (const base of world.shielded ?? []) if (base.shield && !('hostile' in base && base.hostile) && !domeOf(base.id)) domes.find((dome) => !dome.base)?.take(base, base.shield);
      for (const dome of domes) {
        const { mesh, own, base } = dome, shield = base?.shield;
        if (!shield && base && dome.broken < shieldLook.shard.last) dome.broken = Math.max(0, dome.broken) + dt;
        mesh.visible = !!shield || (dome.broken >= 0 && dome.broken < shieldLook.shard.last);
        if (!mesh.visible || !base) continue;
        const left = shield ? shield.hp / shield.maxHp : 0, dip = clamp((shieldLook.falter.from - left) / shieldLook.falter.from, 0, 1) * valueNoise(fx.now * shieldLook.falter.rate, base.id);
        own.uBroken.value = Math.max(0, dome.broken);
        own.uLeft.value = left;
        own.uGain.value = (1 - shieldLook.falter.depth * dip) * fx.through(base.x, shield ? shield.ground + shield.h : mesh.position.y, base.y, shieldLook.floor);
      }
    },
    dispose() {
      for (const dome of domes) dome.dispose();
      geometry.dispose();
    },
  };
}
