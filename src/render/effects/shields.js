// The energy shields over the swarm's large bases and the mother of its nests (sim/shields.js; those over its gates: gatedomes.js): a dome of hexagonal cells in the colour of embers. Hits run over it in
// rings; the weaker it gets, the more of its cells go out while the seams between them burn, and in the end it bursts into its triangles.
import * as THREE from 'three';
import { FX } from '../../config/index.js';
import { clamp, TAU } from '../../core/math.js';
import { valueNoise } from '../../core/noise.js';
import { ADD, FOG_FADE, withFog } from './glsl.js';
import { budget, count, hash, pick, rand, rgb } from './util.js';

const S = FX.shield, B = S.burst;

/** The numbers of FX.shield.look, hit and shard as the shaders read them: LOOK_rim, HIT_life, SHARD_spin ... */
const DEFINES = Object.fromEntries(['look', 'hit', 'shard'].flatMap((part) =>
  Object.entries(S[part]).map(([name, v]) => [`${part.toUpperCase()}_${name}`, v.toFixed(4)])));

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
  const whole = new THREE.IcosahedronGeometry(1, S.cells), from = whole.getAttribute('position').array;
  const at = [], mid = [], corner = [], cells = [], key = (v) => Math.round(v * 500);
  yield;
  for (let i = 0; i < from.length; i += 9) {
    const tri = from.subarray(i, i + 9), m = [0, 1, 2].map((k) => (tri[k] + tri[k + 3] + tri[k + 6]) / 3);
    if (m[1] < -S.under) continue;
    const ids = [0, 3, 6].map((k) => hash(key(tri[k]) + key(tri[k + 1]) * 1.7 + key(tri[k + 2]) * 2.3));
    at.push(...tri);
    corner.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
    for (let k = 0; k < 3; k++) {
      mid.push(...m);
      cells.push(...ids);
    }
  }
  whole.dispose();
  const geometry = new THREE.BufferGeometry(), add = (name, values) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
  add('position', at);
  add('aMid', mid);
  add('aCorner', corner);
  add('aCells', cells);
  return geometry;
}

/** One dome, waiting for a base that has a shield. */
function createDome(fx, geometry) {
  const own = {
    uSize: { value: new THREE.Vector3(1, 1, 1) }, uBroken: { value: 0 }, uLeft: { value: 1 }, uGain: { value: 1 },
    uHits: { value: Array.from({ length: fx.Q.shieldHits }, () => new THREE.Vector4(0, 0, 0, -1e3)) }, uForce: { value: new Array(fx.Q.shieldHits).fill(0) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: withFog({ ...own, uTime: fx.U.uTime, uColor: { value: new THREE.Color(S.color) }, uHot: { value: new THREE.Color(S.hot) } }),
    defines: { ...DEFINES, HITS: fx.Q.shieldHits }, vertexShader: VERT, fragmentShader: FRAG, fog: true, side: THREE.DoubleSide, ...ADD,
  });
  const mesh = new THREE.Mesh(geometry, material), hits = own.uHits.value;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  fx.scene.add(mesh);
  return {
    mesh, own, base: null, broken: -1, // broken: s since it burst, less than 0 while it stands
    take(base) {
      this.base = base;
      mesh.position.set(base.x, base.shield.ground, base.y);
      own.uSize.value.set(base.shield.r, base.shield.h, base.shield.r);
    },
    /** A ring runs out from where it was hit, in place of the oldest one. */
    ring({ x, y, z }, force) {
      let i = 0;
      for (let k = 1; k < hits.length; k++) if (hits[k].w < hits[i].w) i = k;
      hits[i].set(x - mesh.position.x, z - mesh.position.y, y - mesh.position.z, fx.now);
      own.uForce.value[i] = force;
    },
    dispose() { fx.scene.remove(mesh); material.dispose(); },
  };
}

/** Step generator: the shields' effects on the shared toolkit -> {handlers, draw(world, dt), dispose}. */
export function* buildShieldEffects(fx) {
  const { spark, sparkBurst, flash, transient, lights, ground, em } = fx, geometry = yield* domeGeometry();
  yield;
  const domes = Array.from({ length: S.max }, () => createDome(fx, geometry)), domeOf = (id) => domes.find(({ base }) => base?.id === id);
  const ember = rgb(S.color, S.spark.gain), hot = rgb(S.hot), room = budget(S.hits);

  /** Sparks thrown back from where it was hit. */
  function sparks(dome, { x, y, z }, force) {
    const K = S.spark, { base: b, own } = dome, r = own.uSize.value.x, nx = (x - b.x) / r, nz = (y - b.y) / r;
    for (let i = count(K.count * force * em, 1); i > 0; i--) {
      const v = pick(K.speed);
      spark(x, z, y, nx * v + rand(-1, 1) * K.side, rand(-0.3, 1) * K.side, nz * v + rand(-1, 1) * K.side, ember, 1, pick(K.life), K.width, K.width * 0.3,
        420, 0.6, 0.04, ground(x, y) + 0.5);
    }
    flash(x, z, y, K.flash * force, hot, 0.8, 0.1);
  }

  /** Something met it; light rounds that come thick and fast show only now and then. */
  function met(ev, amount) {
    const dome = domeOf(ev.id), force = clamp(Math.sqrt(amount / S.force.at), ...S.force.range);
    if (!dome || dome.broken >= 0 || (amount < S.force.at && !room(fx.now))) return;
    dome.ring(ev, force);
    sparks(dome, ev, force);
    if (amount >= S.blow.from * (dome.base.shield?.maxHp ?? Infinity)) blow(ev, dome.base.shield);
  }

  /** A large share of it goes at once: a flash where that was met, and a wave over all of it. */
  function blow({ x, y, z }, { x: x0, y: y0, r, ground: foot }) {
    const K = S.blow;
    flash(x, z, y, K.flash, hot, 1.3, 0.35);
    sparkBurst(x, z, y, count(K.sparks * em, 16), K.speed, hot, 1.8, 2.2, 300, 0.05, foot);
    transient('shockDome', x0, y0, foot, r * K.wave, 0.6, ember);
    lights.pulse(x, z, y, S.color, K.light, r * 2, 0.6);
  }

  /** Its strength is gone: a flash over all of it, a wave along the ground, sparks and embers from everywhere on it. */
  function burst({ x, y, r, h }) {
    const y0 = ground(x, y);
    for (let i = count(B.sparks * em, 30); i > 0; i--) {
      const a = Math.random() * TAU, up = Math.random(), out = Math.sqrt(1 - up * up), c = Math.cos(a) * out, d = Math.sin(a) * out, v = pick(B.speed);
      spark(x + c * r, y0 + up * h, y + d * r, c * v, rand(-0.2, 0.8) * v, d * v, ember, 1, pick(B.life), B.width, B.width * 0.3, B.gravity, 0.7, 0.05,
        y0 + 0.5, (1 - up) * S.shard.spread);
    }
    flash(x, y0 + h, y, r * B.flash, hot, 1.2, 0.4);
    sparkBurst(x, y0 + h, y, count(B.sparks * 0.3 * em, 10), B.speed[1], hot, 1.6, 2, B.gravity, 0.05, y0);
    transient('shock', x, y, y0, r * B.wave, 1.1, ember, 0.4);
    transient('shockDome', x, y, y0, r * B.shell, 0.7, ember);
    lights.pulse(x, y0 + h * 1.3, y, S.color, B.light, r * B.reach, 1.1);
  }

  return {
    handlers: {
      shieldWear: (ev) => met(ev, ev.amount),
      shieldTouch: (ev) => met(ev, S.force.at),
      shieldDown: (ev) => { if (domeOf(ev.id)) burst(ev); },
    },
    draw(w, dt) {
      for (const base of w.shielded ?? []) if (base.shield && !base.hostile && !domeOf(base.id)) domes.find((d) => !d.base)?.take(base);
      for (const dome of domes) {
        const { mesh, own, base } = dome, shield = base?.shield;
        if (!shield && base && dome.broken < S.shard.last) dome.broken = Math.max(0, dome.broken) + dt;
        mesh.visible = !!shield || (dome.broken >= 0 && dome.broken < S.shard.last);
        if (!mesh.visible) continue;
        const left = shield ? shield.hp / shield.maxHp : 0, dip = clamp((S.falter.from - left) / S.falter.from, 0, 1) * valueNoise(fx.now * S.falter.rate, base.id);
        own.uBroken.value = Math.max(0, dome.broken);
        own.uLeft.value = left;
        own.uGain.value = (1 - S.falter.depth * dip) * fx.through(base.x, shield ? shield.ground + shield.h : mesh.position.y, base.y, S.floor);
      }
    },
    dispose() {
      for (const dome of domes) dome.dispose();
      geometry.dispose();
    },
  };
}
