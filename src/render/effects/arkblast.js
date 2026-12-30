// The blast of the ark's gun (config/ark.js, `shot`), kilometres off beyond the horizon, the greatest of the game. Its body is one instanced mesh whose puffs know from the age of the blast alone where they are: a dome of
// fire first, then a cap that rolls up on a pillar, a ring torn into the clouds, and dust that surges out over the ground; the front that runs ahead of it is a ring of thin walls on the terrain, which passes the player.
// It lies beyond what the camera draws, so all of it is drawn nearer and smaller, the farther the more (NEARER), which looks the same.
import * as THREE from 'three';
import { ARK } from '../../config/index.js';
import { clamp, lerp, TAU } from '../../core/math.js';
import { PREMUL, QUAD, withFog } from './glsl.js';
import { hash, rand, rgb } from './util.js';

const S = ARK.shot, F = S.front, MAX = S.max, WALLS = [[0, 1], [0.05, 0.6], [0.13, 0.35]]; // walls of the front: how far behind the first (share of the radius), how thick
const GONE = -1e6, f3 = (x) => x.toFixed(3);
const vec = (hex, by = 1) => `vec3(${rgb(hex, by).map(f3).join(', ')})`;

/** nearer(p, k): a point of the world pulled toward the eye so that it lies within the far plane, and how many times as large what is there has to be drawn. uReach: up to where nothing is moved, and where the horizon comes to lie. */
const NEARER = `
uniform vec2 uReach;
vec3 nearer(vec3 p, out float k) {
  vec3 v = p - cameraPosition;
  float d = length(v), room = uReach.y - uReach.x;
  k = d <= uReach.x ? 1.0 : (uReach.x + room * (1.0 - exp(-(d - uReach.x) / room))) / d;
  return cameraPosition + v * k;
}`;

const PUFF_VERT = `${NEARER}
attribute vec4 seed;  // angle (from the far side to the near one), and three random numbers
attribute vec2 kind;  // 0 cap, 1 pillar, 2 surge, 3 clouds; which blast
uniform float uTime; uniform vec4 blasts[${MAX}]; uniform vec3 more[${MAX}]; uniform vec2 wind;
varying float vPale; varying vec2 vUv; varying vec4 vPuff; varying float vHigh; varying vec3 vSide, vUp;
#include <fog_pars_vertex>
void main() {
  int at = int(kind.y + 0.5);
  vec4 blast = blasts[at];
  float t = (uTime - more[at].x) * ${f3(S.pace)}, R = blast.w, life = ${f3(S.life * S.pace)} * (0.86 + 0.14 * seed.w);
  if (t < 0.0 || t > life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float a = more[at].y + seed.x, q = mix(0.5, 1.0, sqrt(seed.z)), fast = 1.0 - exp(-t * 3.2), rise = R * (0.5 + 1.75 * (1.0 - exp(-t / 4.0)));
  vec2 out_ = vec2(cos(a), sin(a));
  vPale = step(2.5, kind.x);
  vec3 p; float size, heat;
  if (kind.x < 0.5) {
    float u = seed.y, h = sqrt(max(0.0, 1.0 - u * u)), dome = R * 1.12 * fast * q;
    float roll = seed.y * ${f3(TAU)} + 9.0 * (1.0 - exp(-t * 0.13)), wide = R * (0.45 + 0.42 * (1.0 - exp(-t / 4.0))), tube = wide * 0.56 * q;
    vec3 first = vec3(out_.x * h, u * 1.05 + 0.06, out_.y * h) * dome;
    vec3 cap = vec3(out_.x * (wide + tube * cos(roll)), rise + tube * 0.78 * sin(roll), out_.y * (wide + tube * cos(roll)));
    float up = smoothstep(0.4, 3.4, t);
    p = mix(first, cap, up);
    size = R * mix(0.27, 0.42, seed.w) * (0.35 + 0.65 * fast) * (1.0 + 0.2 * smoothstep(1.0, 9.0, t));
    heat = exp(-t / (2.1 + 1.6 * seed.z)) * (1.0 - 0.45 * up * (0.5 + 0.5 * cos(roll))) * 1.25;
  } else if (kind.x < 1.5) {
    float f = fract(seed.y + t * 0.075), thin = 0.1 + 0.26 * pow(1.0 - f, 4.0) + 0.12 * f * f;
    p = vec3(out_.x * R * thin * q, f * rise, out_.y * R * thin * q);
    p.xz += R * 0.1 * vec2(sin(f * 5.0 + seed.z * 4.0 + t * 0.3), cos(f * 4.0 + seed.w * 4.0));
    size = R * (0.18 + 0.12 * f) * (0.65 + 0.6 * seed.w) * smoothstep(0.25, 1.4, t);
    heat = exp(-t / (2.6 + 2.0 * seed.z)) * (1.15 - 0.5 * f);
  } else if (kind.x > 2.5) { // the clouds, torn open in a ring that runs outward
    float far = 0.6 + 1.5 * (1.0 - exp(-t * 0.42)) + 0.3 * seed.z * seed.z;
    size = R * (0.05 + 0.07 * seed.w) * smoothstep(0.1, 0.8, t);
    life = 9.0 + 5.0 * seed.y;
    p = vec3(out_.x * R * far, R * (${f3(S.ring.height)} + 0.05 * seed.y), out_.y * R * far);
    heat = 0.0;
  } else {
    float far = (0.3 + 0.95 * (1.0 - exp(-t * 0.95))) * (0.72 + 0.4 * seed.z);
    size = R * (0.09 + 0.1 * (1.0 - exp(-t * 0.6))) * (0.7 + 0.6 * seed.w);
    life = 9.0 + 4.0 * seed.y;
    p = vec3(out_.x * R * far, size * (0.32 + 0.3 * seed.y), out_.y * R * far);
    heat = exp(-t * 1.5) * 1.1;
  }
  p.xz += wind * max(0.0, t - 2.0) * p.y / (R * 3.0);
  vHigh = p.y;
  p += blast.xyz;
  float turn = (seed.z * 6.28 + (seed.w - 0.5) * t * 0.35) * (1.0 - vPale), c = cos(turn), s = sin(turn);
  vUv = position.xy;
  vPuff = vec4(heat, 1.0 - smoothstep(kind.x > 1.5 ? 3.0 : ${f3(S.fade * S.pace)}, life, t), seed.w * 7.0 + seed.y, t);
  vSide = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vHigh = (vHigh + (position.x * s + position.y * c) * size) / R;
  float small; p = nearer(p, small); size *= small;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  mvPosition.xy += vec2(position.x * c - position.y * s, position.x * s + position.y * c) * size * vec2(1.0 + 0.8 * vPale, 1.0 - 0.45 * vPale); // clouds lie flat
  // the lighting needs the puff's own up on the screen, not that of its picture
  vUv = vec2(position.x, position.y);
  vSide = vSide * c + vUp * s; vUp = cross(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), vSide);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const PUFF_FRAG = `
uniform sampler2D uNoise; uniform vec3 keyDir, keyCol, skyCol, groundCol;
varying float vPale; varying vec2 vUv; varying vec4 vPuff; varying float vHigh; varying vec3 vSide, vUp;
#include <fog_pars_fragment>
void main() {
  float r = length(vUv);
  if (r >= 1.0) discard;
  vec2 q = vUv * 0.21 + vPuff.z * vec2(0.37, 0.73);
  vec4 big = texture2D(uNoise, q - vPuff.w * 0.004), fine = texture2D(uNoise, q * 2.7 + big.r * 0.12 + vPuff.w * 0.009);
  float n = big.r * 0.55 + fine.r * 0.45, edge = r + (n - 0.5) * 0.8;
  float a = (1.0 - smoothstep(mix(0.56, 0.22, vPale), 0.8, edge)) * (1.0 - 0.3 * vPale) * smoothstep(1.0, 0.82, r) * vPuff.y * smoothstep(-0.02, 0.07, vHigh);
  if (a < 0.004) discard;
  vec2 bump = (vec2(big.r, fine.r) - 0.5) * 1.5;
  vec3 out_ = vSide * (vUv.x + bump.x * 0.6) + vUp * (vUv.y + bump.y * 0.6);
  vec3 N = out_ * inversesqrt(max(dot(out_, out_) + 0.35, 1e-3));
  float hollow = (0.4 + 0.95 * smoothstep(0.28, 0.7, n)) * (0.62 + 0.38 * N.y);
  vec3 smoke = mix(${vec(S.smoke)}, ${vec(S.lit)}, 0.25 + 0.75 * smoothstep(0.35, 0.8, n));
  smoke = mix(smoke, vec3(0.62, 0.64, 0.68), vPale);
  vec3 light = keyCol * max(dot(N, keyDir) * 0.8 + 0.2, 0.0) * 0.8 + mix(groundCol, skyCol, N.y * 0.5 + 0.5) * 1.5;
  float glow = exp(-vPuff.w * ${f3(S.glows)}); // the fire under it all lights the smoke from below
  light += mix(${vec(S.fire[2])}, ${vec(S.fire[1])}, 0.45) * glow * (0.06 + 1.5 * pow(max(0.0, 0.45 - N.y) / 1.45, 1.5)) * mix(1.6, 0.8, smoothstep(0.2, 1.6, vHigh)) * (1.0 - 0.5 * vPale);
  float h = clamp(vPuff.x * (0.2 + 1.5 * n) * (1.12 - 0.5 * r), 0.0, 1.3);
  vec3 fire = mix(${vec(S.fire[3], 1.2)}, ${vec(S.fire[2], 1.7)}, smoothstep(0.1, 0.36, h));
  fire = mix(fire, ${vec(S.fire[1], 2.3)}, smoothstep(0.38, 0.8, h));
  fire = mix(fire, ${vec(S.fire[0], 2.6)}, smoothstep(0.85, 1.3, h));
  vec3 c = mix(smoke * light * hollow, fire, smoothstep(0.06, 0.3, h));
  gl_FragColor = vec4(c * a, a);
  #ifdef USE_FOG
    float fogF = (1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth)) * (1.0 - 0.8 * smoothstep(0.1, 1.2, vHigh)) * 0.7;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, fogF);
  #endif
}`;
const FRONT_VERT = `${NEARER}
attribute vec3 way;   // along the ring (-1..1, 0 toward the eye, closer together there), share, foot 0 or head 1
attribute vec3 stand; // which blast, how far behind the first wall, how thick it is
attribute float floor_;
uniform float uTime; uniform vec4 blasts[${MAX}]; uniform vec3 more[${MAX}];
varying vec2 vAt; varying float vThick, vRun, vFar;
#include <fog_pars_vertex>
void main() {
  int at = int(stand.x + 0.5);
  float R = blasts[at].w, t = uTime - more[at].x, run = t * ${f3(F.speed)} / R - stand.y;
  if (t < 0.0 || run < 0.05 || run > ${f3(F.reach)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float tall = R * mix(${f3(F.height[0])}, ${f3(F.height[1])}, smoothstep(0.3, 2.6, run)) * (0.75 + 0.5 * stand.z);
  float a = more[at].y + ${f3(Math.PI)} + way.x * ${f3(Math.PI)}, small;
  vec3 p = nearer(vec3(blasts[at].x + cos(a) * run * R, floor_ - 4.0 + way.z * tall, blasts[at].z + sin(a) * run * R), small);
  vAt = vec2(way.y * run * 14.0 + stand.y * 9.0, way.z);
  vThick = stand.z; vRun = run;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  vFar = length(mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRONT_FRAG = `
uniform sampler2D uNoise; uniform float uTime; uniform vec3 skyCol, keyCol;
varying vec2 vAt; varying float vThick, vRun, vFar;
#include <fog_pars_fragment>
void main() {
  float n = texture2D(uNoise, vec2(vAt.x * 0.13, vAt.y * 0.32 - uTime * 0.5)).r * 0.6 + texture2D(uNoise, vec2(vAt.x * 0.41, vAt.y * 0.8 - uTime * 0.9)).r * 0.4;
  float top = smoothstep(0.0, 0.16, vAt.y + 0.1) * (1.0 - smoothstep(0.25, 0.95, vAt.y + (n - 0.5) * 0.9));
  float hot = 1.0 - smoothstep(0.86, 1.12, vRun), left = 1.0 - smoothstep(${f3(F.reach * 0.45)}, ${f3(F.reach)}, vRun);
  float a = top * min(1.0, vThick * 1.25) * left * mix(0.85, 0.95, hot) * smoothstep(${f3(F.near[0])}, ${f3(F.near[1])}, vFar);
  vec3 dust = ${vec(F.dust)} * (skyCol * 1.4 + keyCol * 0.45 + ${vec(F.hot)} * 1.1 * exp(-vRun * 0.5) * (1.3 - vAt.y)) * (0.55 + 0.9 * n);
  vec3 c = mix(dust, mix(${vec(F.hot, 1.5)}, ${vec(S.fire[0], 2.4)}, smoothstep(0.55, 0.8, n) * (1.0 - vAt.y)), hot);
  gl_FragColor = vec4(c * a, a);
  #ifdef USE_FOG
    float fogF = (1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth)) * 0.7;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, fogF);
  #endif
}`;

const SHELL_VERT = `${NEARER}
uniform float uTime; uniform vec4 blasts[${MAX}]; uniform vec3 more[${MAX}]; attribute float which;
varying float vRim;
void main() {
  int at = int(which + 0.5);
  float t = uTime - more[at].x;
  if (t < 0.0 || t > ${f3(F.shell.life)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 p = vec4(blasts[at].xyz + position * vec3(1.0, 0.8, 1.0) * (blasts[at].w * 0.25 + t * ${f3(F.speed)}), 1.0);
  float small;
  vec3 to = cameraPosition - p.xyz, n = normalize(position);
  float far = length(to), rim = 1.0 - abs(dot(n, to / far)), left = 1.0 - t / ${f3(F.shell.life)};
  vRim = rim * rim * rim * rim * left * left * smoothstep(100.0, 900.0, far);
  p.xyz = nearer(p.xyz, small);
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
const SHELL_FRAG = `varying float vRim; void main() { gl_FragColor = vec4(${vec(F.shell.color, F.shell.gain)} * vRim, 0.0); }`;

/** Where along the ring point i of the front stands: closer and closer together toward the eye (0). */
const alongFront = (i) => { const u = (2 * i) / F.segments - 1; return Math.sign(u) * Math.abs(u) ** 2.2; };

/** The puffs of all blasts, each blast's in the order from its far side to the near one: so they cover one another as they should without sorting. */
function puffGeometry(n) {
  const geo = new THREE.InstancedBufferGeometry(), seed = [], kind = [];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(QUAD.position, 3));
  geo.setIndex(QUAD.index);
  for (let b = 0; b < MAX; b++) {
    for (let i = 0; i < n; i++) {
      const g = (i + 0.5) / n, what = hash(i * 3.1 + 0.7), near = Math.abs(g - 0.5) < S.share.stem / 2;
      const k = near ? 1 : what < S.share.cap / (1 - S.share.stem) ? 0 : what < (S.share.cap + S.share.clouds) / (1 - S.share.stem) ? 3 : 2;
      seed.push((i % 2 ? 1 : -1) * Math.PI * (k === 1 ? hash(i * 5.3) : g), hash(i * 7.7 + 1.3), hash(i * 11.3 + 2.9), hash(i * 13.9 + 4.1));
      kind.push(k, b);
    }
  }
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 4));
  geo.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(kind), 2));
  geo.instanceCount = n * MAX;
  return geo;
}

function frontGeometry() {
  const way = [], stand = [], index = [], n = F.segments;
  for (let b = 0; b < MAX; b++) for (const [behind, thick] of WALLS) {
    const first = way.length / 3;
    for (let i = 0; i <= n; i++) for (const head of [0, 1]) { const a = alongFront(i); way.push(a, a * 3, head); stand.push(b, behind, thick); }
    for (let i = 0; i < n; i++) index.push(first + i * 2, first + i * 2 + 1, first + i * 2 + 2, first + i * 2 + 1, first + i * 2 + 3, first + i * 2 + 2);
  }
  const geo = new THREE.BufferGeometry(), set = (name, list, k) => geo.setAttribute(name, new THREE.Float32BufferAttribute(list, k));
  set('position', new Array(way.length).fill(0), 3); set('way', way, 3); set('stand', stand, 3); set('floor_', new Array(way.length / 3).fill(0), 1);
  geo.setIndex(index);
  geo.attributes.floor_.setUsage(THREE.DynamicDrawUsage);
  return geo;
}

function shellGeometry() {
  const parts = Array.from({ length: MAX }, () => new THREE.SphereGeometry(1, 48, 14, 0, TAU, 0, Math.PI / 2)), geo = new THREE.BufferGeometry(), index = [], n = parts[0].attributes.position.count;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(parts.flatMap((p) => [...p.attributes.position.array]), 3));
  geo.setAttribute('which', new THREE.Float32BufferAttribute(parts.flatMap((_, i) => Array(n).fill(i)), 1));
  parts.forEach((p, i) => { for (const k of p.index.array) index.push(k + i * n); });
  geo.setIndex(index);
  return geo;
}

export function createArkBlast(fx) {
  const { scene, env, ground, em } = fx, C = { dust: rgb(F.dust), glare: rgb(S.fire[0]), after: rgb(S.after.color) }, reach = new THREE.Vector2(...S.reach), v = new THREE.Vector3();
  const v3 = () => ({ value: new THREE.Vector3() }), blasts = Array.from({ length: MAX }, () => new THREE.Vector4(0, 0, 0, 1)), more = Array.from({ length: MAX }, () => new THREE.Vector3(GONE, 0, 0));
  const shared = { ...fx.U, uReach: { value: reach }, blasts: { value: blasts }, more: { value: more }, wind: { value: new THREE.Vector2() }, keyDir: v3(), keyCol: { value: new THREE.Color() }, skyCol: { value: new THREE.Color() }, groundCol: { value: new THREE.Color() } };
  const make = (geometry, vertexShader, fragmentShader, order) => {
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: withFog(shared), vertexShader, fragmentShader, fog: true, side: THREE.DoubleSide, ...PREMUL }));
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  };
  const front = make(frontGeometry(), FRONT_VERT, FRONT_FRAG, 3.5), puffs = make(puffGeometry(S.puffs[fx.Q.name] ?? S.puffs.medium), PUFF_VERT, PUFF_FRAG, 3.6);
  const shell = make(shellGeometry(), SHELL_VERT, SHELL_FRAG, 3.7);
  const sites = []; // {x, y, z, r, t0, slot, passed}
  let head = 0;

  /** Age of the youngest blast, or Infinity. */
  const youngest = () => sites.reduce((t, s) => Math.min(t, fx.now - s.t0), Infinity);

  /** The same as NEARER: [the point, k]. */
  function nearer(x, y, z) {
    const d = v.set(x, y, z).sub(fx.camPos).length(), room = reach.y - reach.x, k = d <= reach.x ? 1 : (reach.x + room * (1 - Math.exp(-(d - reach.x) / room))) / d;
    return [v.multiplyScalar(k).add(fx.camPos), k];
  }

  function land(x, z, r) {
    const y = ground(x, z), cam = fx.camPos, slot = head;
    head = (head + 1) % MAX;
    blasts[slot].set(x, y, z, r);
    more[slot].set(fx.now, Math.atan2(z - cam.z, x - cam.x), 0);
    for (let i = sites.length - 1; i >= 0; i--) if (sites[i].slot === slot) sites.splice(i, 1);
    sites.push({ x, y, z, r, t0: fx.now, slot, passed: false });
    const [at, k] = nearer(x, y + r * 0.45, z);
    fx.flash(at.x, at.y, at.z, r * k * S.glare.size, C.glare, S.glare.gain, S.glare.life);
    fx.lights.pulse(at.x, at.y + r * k * 0.45, at.z, S.light.color, S.light.level, reach.y * S.light.reach, S.light.life);
  }

  /** The front reaches the eye: it throws up what lies there and takes the ash with it. */
  function pass(site) {
    const cam = fx.camPos, far = Math.hypot(cam.x - site.x, cam.z - site.z), dx = (cam.x - site.x) / far, dz = (cam.z - site.z) / far, k = clamp(1.5 - far / (site.r * F.reach), 0.3, 1);
    fx.ash.gust(dx * F.gust * k, dz * F.gust * k);
    for (let i = 0, n = Math.round(26 * em * k); i < n; i++) {
      const side = rand(-420, 420), along = rand(-260, 320), x = cam.x + dx * along - dz * side, z = cam.z + dz * along + dx * side, y = ground(x, z);
      fx.smokePuff(x, y + rand(6, 60), z, dx * rand(300, 620) * k, rand(20, 90), dz * rand(300, 620) * k, C.dust, rand(20, 40), rand(80, 150), rand(1.1, 2.4), 12, 1.1, rand(0, 0.12), y, 0, null, 0.5);
    }
  }

  /** The front's walls stand on the ground they run over. */
  function layFront() {
    const attr = front.geometry.attributes.floor_, per = (F.segments + 1) * 2;
    let any = false;
    for (const s of sites) {
      const run = (fx.now - s.t0) * F.speed;
      if (run > s.r * F.reach * 1.2) continue;
      any = true;
      WALLS.forEach(([behind], w) => {
        const r = Math.max(0, run - behind * s.r), base = (s.slot * WALLS.length + w) * per;
        for (let i = 0; i <= F.segments; i++) { const a = more[s.slot].y + Math.PI * (1 + alongFront(i)), y = ground(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r); attr.array[base + i * 2] = attr.array[base + i * 2 + 1] = y; }
      });
    }
    if (any) attr.needsUpdate = true;
    front.visible = any;
  }

  /** Its fire goes on shining over the horizon, weaker and weaker. */
  function drawGlow({ x, y, z, r }, age) {
    const { size, gain, life } = S.after, left = clamp(1 - age / life, 0, 1), [at, k] = nearer(x, y + r * 0.3, z);
    fx.tracers.glow(at.x, at.y, at.z, r * k * size, C.after, gain * left * left);
  }

  return {
    land,
    /** How much the flash of the youngest blast lights the whole land now: { light, sky, x, y, z } or null. */
    glare() {
      const t = youngest(), L = S.flash;
      if (!(t < 9)) return null;
      const s = sites.find((o) => fx.now - o.t0 === t), k = Math.min(1, (t + 0.016) / L.rise) * ((1 - L.rest) * Math.exp(-t / L.quick) + L.rest * Math.exp(-t / L.slow));
      return { light: L.light * k, sky: L.sky * k, x: s.x, y: s.y + s.r, z: s.z };
    },
    draw() {
      const { keyDir, lights: { key, hemi } } = env;
      shared.keyDir.value.copy(keyDir); shared.keyCol.value.copy(key.color).multiplyScalar(key.intensity * 0.32);
      shared.skyCol.value.copy(hemi.color).multiplyScalar(hemi.intensity * 0.32); shared.groundCol.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity * 0.32);
      shared.wind.value.set(...fx.wind()).multiplyScalar(1.5);
      for (let i = sites.length - 1; i >= 0; i--) {
        const s = sites[i], age = fx.now - s.t0;
        if (age > S.life) { sites.splice(i, 1); continue; }
        drawGlow(s, age);
        if (!s.passed && age * F.speed > Math.hypot(fx.camPos.x - s.x, fx.camPos.z - s.z)) { s.passed = true; pass(s); }
      }
      layFront();
      puffs.visible = youngest() < S.life;
      shell.visible = youngest() < F.shell.life;
    },
    dispose() { for (const m of [front, puffs, shell]) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } },
  };
}
