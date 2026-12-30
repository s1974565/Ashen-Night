// The blast of the ark's gun (config/fleet/ark.ts, `shot`), kilometres off beyond the horizon, the greatest of the game. Its body is one instanced mesh whose puffs know from the age of the blast alone where they are: a dome of
// fire first, then a cap that rolls up on a pillar, a ring torn into the clouds, and dust that surges out over the ground; the front that runs ahead of it is a ring of thin walls on the terrain, which passes the player.
// It lies beyond what the camera draws, so all of it is drawn nearer and smaller, the farther the more (NEARER), which looks the same.
import type { Toolkit } from './toolkit.ts';
import type * as Three from 'three';
interface BlastSite { x: number; y: number; z: number; r: number; t0: number; slot: number; passed: boolean }
import * as THREE from 'three';
import { ARK } from '../../config/index.ts';
import { clamp, TAU } from '../../core/math.ts';
import { PREMUL, QUAD, withFog } from './glsl.ts';
import { hash, rand, rgb } from './util.ts';

const shotLook = ARK.shot, frontLook = shotLook.front, MAX = shotLook.max, WALLS = [[0, 1], [0.05, 0.6], [0.13, 0.35]]; // walls of the front: how far behind the first (share of the radius), how thick
const GONE = -1e6, f3 = (posX: number) => posX.toFixed(3);
const vec = (hex: Three.ColorRepresentation, by = 1) => `vec3(${rgb(hex, by).map(f3).join(', ')})`;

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
  float t = (uTime - more[at].x) * ${f3(shotLook.pace)}, R = blast.w, life = ${f3(shotLook.life * shotLook.pace)} * (0.86 + 0.14 * seed.w);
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
    p = vec3(out_.x * R * far, R * (${f3(shotLook.ring.height)} + 0.05 * seed.y), out_.y * R * far);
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
  vPuff = vec4(heat, 1.0 - smoothstep(kind.x > 1.5 ? 3.0 : ${f3(shotLook.fade * shotLook.pace)}, life, t), seed.w * 7.0 + seed.y, t);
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
  vec3 smoke = mix(${vec(shotLook.smoke)}, ${vec(shotLook.lit)}, 0.25 + 0.75 * smoothstep(0.35, 0.8, n));
  smoke = mix(smoke, vec3(0.62, 0.64, 0.68), vPale);
  vec3 light = keyCol * max(dot(N, keyDir) * 0.8 + 0.2, 0.0) * 0.8 + mix(groundCol, skyCol, N.y * 0.5 + 0.5) * 1.5;
  float glow = exp(-vPuff.w * ${f3(shotLook.glows)}); // the fire under it all lights the smoke from below
  light += mix(${vec(shotLook.fire[2])}, ${vec(shotLook.fire[1])}, 0.45) * glow * (0.06 + 1.5 * pow(max(0.0, 0.45 - N.y) / 1.45, 1.5)) * mix(1.6, 0.8, smoothstep(0.2, 1.6, vHigh)) * (1.0 - 0.5 * vPale);
  float h = clamp(vPuff.x * (0.2 + 1.5 * n) * (1.12 - 0.5 * r), 0.0, 1.3);
  vec3 fire = mix(${vec(shotLook.fire[3], 1.2)}, ${vec(shotLook.fire[2], 1.7)}, smoothstep(0.1, 0.36, h));
  fire = mix(fire, ${vec(shotLook.fire[1], 2.3)}, smoothstep(0.38, 0.8, h));
  fire = mix(fire, ${vec(shotLook.fire[0], 2.6)}, smoothstep(0.85, 1.3, h));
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
  float R = blasts[at].w, t = uTime - more[at].x, run = t * ${f3(frontLook.speed)} / R - stand.y;
  if (t < 0.0 || run < 0.05 || run > ${f3(frontLook.reach)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float tall = R * mix(${f3(frontLook.height[0])}, ${f3(frontLook.height[1])}, smoothstep(0.3, 2.6, run)) * (0.75 + 0.5 * stand.z);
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
  float hot = 1.0 - smoothstep(0.86, 1.12, vRun), left = 1.0 - smoothstep(${f3(frontLook.reach * 0.45)}, ${f3(frontLook.reach)}, vRun);
  float a = top * min(1.0, vThick * 1.25) * left * mix(0.85, 0.95, hot) * smoothstep(${f3(frontLook.near[0])}, ${f3(frontLook.near[1])}, vFar);
  vec3 dust = ${vec(frontLook.dust)} * (skyCol * 1.4 + keyCol * 0.45 + ${vec(frontLook.hot)} * 1.1 * exp(-vRun * 0.5) * (1.3 - vAt.y)) * (0.55 + 0.9 * n);
  vec3 c = mix(dust, mix(${vec(frontLook.hot, 1.5)}, ${vec(shotLook.fire[0], 2.4)}, smoothstep(0.55, 0.8, n) * (1.0 - vAt.y)), hot);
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
  if (t < 0.0 || t > ${f3(frontLook.shell.life)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 p = vec4(blasts[at].xyz + position * vec3(1.0, 0.8, 1.0) * (blasts[at].w * 0.25 + t * ${f3(frontLook.speed)}), 1.0);
  float small;
  vec3 to = cameraPosition - p.xyz, n = normalize(position);
  float far = length(to), rim = 1.0 - abs(dot(n, to / far)), left = 1.0 - t / ${f3(frontLook.shell.life)};
  vRim = rim * rim * rim * rim * left * left * smoothstep(100.0, 900.0, far);
  p.xyz = nearer(p.xyz, small);
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
const SHELL_FRAG = `varying float vRim; void main() { gl_FragColor = vec4(${vec(frontLook.shell.color, frontLook.shell.gain)} * vRim, 0.0); }`;

/** Where along the ring point i of the front stands: closer and closer together toward the eye (0). */
const alongFront = (index: number) => { const progress = (2 * index) / frontLook.segments - 1; return Math.sign(progress) * Math.abs(progress) ** 2.2; };

/** The puffs of all blasts, each blast's in the order from its far side to the near one: so they cover one another as they should without sorting. */
function puffGeometry(count: number) {
  const geo = new THREE.InstancedBufferGeometry(), seed = [], kind = [];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(QUAD.position, 3));
  geo.setIndex(QUAD.index);
  for (let index = 0; index < MAX; index++) {
    for (let slot = 0; slot < count; slot++) {
      const fraction = (slot + 0.5) / count, what = hash(slot * 3.1 + 0.7), near = Math.abs(fraction - 0.5) < shotLook.share.stem / 2;
      const gain = near ? 1 : what < shotLook.share.cap / (1 - shotLook.share.stem) ? 0 : what < (shotLook.share.cap + shotLook.share.clouds) / (1 - shotLook.share.stem) ? 3 : 2;
      seed.push((slot % 2 ? 1 : -1) * Math.PI * (gain === 1 ? hash(slot * 5.3) : fraction), hash(slot * 7.7 + 1.3), hash(slot * 11.3 + 2.9), hash(slot * 13.9 + 4.1));
      kind.push(gain, index);
    }
  }
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 4));
  geo.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(kind), 2));
  geo.instanceCount = count * MAX;
  return geo;
}

function frontGeometry() {
  const way = [], stand = [], index: number[] = [], segments = frontLook.segments;
  for (let slot = 0; slot < MAX; slot++) for (const [behind, thick] of WALLS) {
    const first = way.length / 3;
    for (let itemIndex = 0; itemIndex <= segments; itemIndex++) for (const head of [0, 1]) { const angle = alongFront(itemIndex); way.push(angle, angle * 3, head); stand.push(slot, behind, thick); }
    for (let itemIndex = 0; itemIndex < segments; itemIndex++) index.push(
      first + itemIndex * 2, first + itemIndex * 2 + 1, first + itemIndex * 2 + 2, first + itemIndex * 2 + 1,
      first + itemIndex * 2 + 3, first + itemIndex * 2 + 2
    );
  }
  const geo = new THREE.BufferGeometry(), set = (name: string, list: number[], gain: number) => geo.setAttribute(name, new THREE.Float32BufferAttribute(list, gain));
  set('position', new Array(way.length).fill(0), 3);
  set('way', way, 3);
  set('stand', stand, 3);
  geo.setAttribute('floor_', new THREE.BufferAttribute(new Float32Array(way.length / 3), 1).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(index);
  return geo;
}

function shellGeometry() {
  const parts = Array.from(
    { length: MAX }, () => new THREE.SphereGeometry(1, 48, 14, 0, TAU, 0, Math.PI / 2)
  ), geo = new THREE.BufferGeometry(), index: number[] = [], count = parts[0].attributes.position.count;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(parts.flatMap((part) => [...part.attributes.position.array]), 3));
  geo.setAttribute('which', new THREE.Float32BufferAttribute(parts.flatMap((_, slot) => Array(count).fill(slot)), 1));
  parts.forEach((part, slot) => { for (const vertex of part.index!.array) index.push(vertex + slot * count); });
  geo.setIndex(index);
  return geo;
}

export function createArkBlast(fx: Toolkit) {
  const { scene, env, ground, em } = fx, colors = {
    dust: rgb(frontLook.dust), glare: rgb(shotLook.fire[0]), after: rgb(shotLook.after.color)
  }, reach = new THREE.Vector2(...shotLook.reach), vector = new THREE.Vector3();
  const v3 = () => ({ value: new THREE.Vector3() }), blasts = Array.from({ length: MAX }, () => new THREE.Vector4(0, 0, 0, 1)), more = Array.from({ length: MAX }, () => new THREE.Vector3(GONE, 0, 0));
  const shared = {
    ...fx.U, uReach: { value: reach }, blasts: { value: blasts }, more: { value: more },
    wind: { value: new THREE.Vector2() }, keyDir: v3(), keyCol: { value: new THREE.Color() },
    skyCol: { value: new THREE.Color() }, groundCol: { value: new THREE.Color() }
  };
  const make = (geometry: Three.BufferGeometry, vertexShader: string, fragmentShader: string, order: number) => {
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: withFog(shared), vertexShader, fragmentShader, fog: true, side: THREE.DoubleSide, ...PREMUL }));
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  };
  const front = make(frontGeometry(), FRONT_VERT, FRONT_FRAG, 3.5), puffs = make(puffGeometry(shotLook.puffs[fx.Q.name] ?? shotLook.puffs.medium), PUFF_VERT, PUFF_FRAG, 3.6);
  const shell = make(shellGeometry(), SHELL_VERT, SHELL_FRAG, 3.7);
  const sites: BlastSite[] = []; // {x, y, z, r, t0, slot, passed}
  let head = 0;

  /** Age of the youngest blast, or Infinity. */
  const youngest = () => sites.reduce((age, site) => Math.min(age, fx.now - site.t0), Infinity);

  /** The same as NEARER: [the point, k]. */
  function nearer(posX: number, posY: number, posZ: number) {
    const distance = vector.set(posX, posY, posZ).sub(fx.camPos).length(), room = reach.y - reach.x, gain = distance <= reach.x ? 1 : (reach.x + room * (1 - Math.exp(-(distance - reach.x) / room))) / distance;
    return [vector.multiplyScalar(gain).add(fx.camPos), gain] as const;
  }

  function land(posX: number, posZ: number, radius: number) {
    const groundY = ground(posX, posZ), cam = fx.camPos, slot = head;
    head = (head + 1) % MAX;
    blasts[slot].set(posX, groundY, posZ, radius);
    more[slot].set(fx.now, Math.atan2(posZ - cam.z, posX - cam.x), 0);
    for (let index = sites.length - 1; index >= 0; index--) if (sites[index].slot === slot) sites.splice(index, 1);
    sites.push({ x: posX, y: groundY, z: posZ, r: radius, t0: fx.now, slot, passed: false });
    const [at, gain] = nearer(posX, groundY + radius * 0.45, posZ);
    fx.flash(at.x, at.y, at.z, radius * gain * shotLook.glare.size, colors.glare, shotLook.glare.gain, shotLook.glare.life);
    fx.lights.pulse(at.x, at.y + radius * gain * 0.45, at.z, shotLook.light.color, shotLook.light.level, reach.y * shotLook.light.reach, shotLook.light.life);
  }

  /** The front reaches the eye: it throws up what lies there and takes the ash with it. */
  function pass(site: BlastSite) {
    const cam = fx.camPos, far = Math.hypot(cam.x - site.x, cam.z - site.z), dx = (cam.x - site.x) / far, dz = (cam.z - site.z) / far, gain = clamp(1.5 - far / (site.r * frontLook.reach), 0.3, 1);
    fx.ash.gust(dx * frontLook.gust * gain, dz * frontLook.gust * gain);
    for (let index = 0, count = Math.round(26 * em * gain); index < count; index++) {
      const side = rand(-420, 420), along = rand(-260, 320), posX = cam.x + dx * along - dz * side, posZ = cam.z + dz * along + dx * side, groundY = ground(posX, posZ);
      fx.smokePuff(
        posX, groundY + rand(6, 60), posZ, dx * rand(300, 620) * gain, rand(20, 90), dz * rand(300, 620) * gain,
        colors.dust, rand(20, 40), rand(80, 150), rand(1.1, 2.4), 12, 1.1, rand(0, 0.12), groundY, 0, null, 0.5
      );
    }
  }

  /** The front's walls stand on the ground they run over. */
  function layFront() {
    const attr = front.geometry.attributes.floor_, per = (frontLook.segments + 1) * 2;
    let any = false;
    for (const site of sites) {
      const run = (fx.now - site.t0) * frontLook.speed;
      if (run > site.r * frontLook.reach * 1.2) continue;
      any = true;
      WALLS.forEach(([behind], width) => {
        const radius = Math.max(0, run - behind * site.r), base = (site.slot * WALLS.length + width) * per;
        for (let index = 0; index <= frontLook.segments; index++) { const angle = more[site.slot].y + Math.PI * (1 + alongFront(index)), groundY = ground(
          site.x + Math.cos(angle) * radius, site.z + Math.sin(angle) * radius
        ); attr.array[base + index * 2] = attr.array[base + index * 2 + 1] = groundY; }
      });
    }
    if (any) attr.needsUpdate = true;
    front.visible = any;
  }

  /** Its fire goes on shining over the horizon, weaker and weaker. */
  function drawGlow({ x: posX, y: posY, z: posZ, r: radius  }: BlastSite, age: number) {
    const { size, gain, life } = shotLook.after, left = clamp(1 - age / life, 0, 1), [at, strength] = nearer(posX, posY + radius * 0.3, posZ);
    fx.tracers.glow(at.x, at.y, at.z, radius * strength * size, colors.after, gain * left * left);
  }

  return {
    land,
    /** How much the flash of the youngest blast lights the whole land now: { light, sky, x, y, z } or null. */
    glare() {
      const time = youngest(), flashLook = shotLook.flash;
      if (!(time < 9)) return null;
      const blastSite = sites.find((site) => fx.now - site.t0 === time)!, gain = Math.min(1, (time + 0.016) / flashLook.rise) * ((1 - flashLook.rest) * Math.exp(-time / flashLook.quick) + flashLook.rest * Math.exp(-time / flashLook.slow));
      return { light: flashLook.light * gain, sky: flashLook.sky * gain, x: blastSite.x, y: blastSite.y + blastSite.r, z: blastSite.z };
    },
    draw() {
      const { keyDir, lights: { key, hemi } } = env;
      shared.keyDir.value.copy(keyDir); shared.keyCol.value.copy(key.color).multiplyScalar(key.intensity * 0.32);
      shared.skyCol.value.copy(hemi.color).multiplyScalar(hemi.intensity * 0.32); shared.groundCol.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity * 0.32);
      shared.wind.value.fromArray(fx.wind()).multiplyScalar(1.5);
      for (let index = sites.length - 1; index >= 0; index--) {
        const site = sites[index], age = fx.now - site.t0;
        if (age > shotLook.life) { sites.splice(index, 1); continue; }
        drawGlow(site, age);
        if (!site.passed && age * frontLook.speed > Math.hypot(fx.camPos.x - site.x, fx.camPos.z - site.z)) { site.passed = true; pass(site); }
      }
      layFront();
      puffs.visible = youngest() < shotLook.life;
      shell.visible = youngest() < frontLook.shell.life;
    },
    dispose() { for (const mesh of [front, puffs, shell]) { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); } },
  };
}
