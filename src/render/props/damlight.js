// The light and the water of the great dam (dam.js), one mesh that moves: the floodlights over its whole face, what falls out of its spillways, foams and stands as spray at its foot, and shafts of
// light that stand over its crown, to be seen over the ridges from the far end of the valley.
import { PROPS } from '../../config/index.js';
import { PREMUL } from '../effects/glsl.js';
import { f } from './commonglsl.js';
import { arch, bulge, fallAt, openBays } from './dam.js';

const A = PROPS.dam, L = A.light, F = A.fall, B = A.burst, PART = { face: 0, water: 1, foam: 2, shaft: 3, cloud: 4, burst: 5, flood: 6, spray: 7, puff: 8 };

/** Geometry of all of it for dam `o`: aAt is what the shader reads, [across, along or up, how far it goes, part]. */
function geometry({ THREE, heightAt }, o) {
  const position = [], at = [], index = [], cos = Math.cos(-o.rot), sin = Math.sin(-o.rot), base = heightAt(o.x, o.y), top = o.height - A.crown;
  const grid = (n, m, part, point) => {
    const first = position.length / 3;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const [[x, y, z], [u, v, w]] = point(i / n, j / m);
      position.push(o.x + x * cos + z * sin, base + y, o.y - x * sin + z * cos);
      at.push(u, v, w, part);
      if (i === n || j === m) continue;
      const k = first + j * (n + 1) + i;
      index.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1);
    }
  };
  grid(48, 16, PART.face, (u, t) => {
    const z = (u * 2 - 1) * o.hh;
    return [arch(z, bulge(t) + L.off, top * t), [z, t, top]];
  });
  for (const { z, w } of openBays(o.hh)) {
    grid(4, 20, PART.water, (u, t) => {
      const [out, y] = fallAt(t, o.height), side = (u - 0.5) * w * (F.width[0] + (F.width[1] - F.width[0]) * t);
      return [arch(z + side, out, y), [side + z, t, u * 2 - 1]];
    });
    grid(8, 8, PART.foam, (u, v) => {
      const [x, , at] = arch(z + (u - 0.5) * 2 * F.pool, fallAt(1, o.height)[0] + (v - 0.4) * 2 * F.pool, 0);
      const ground = heightAt(o.x + x * cos + at * sin, o.y - x * sin + at * cos) - base;
      return [[x, ground + F.lift, at], [(u - 0.5) * 2, (v - 0.4) * 2, z]];
    });
  }
  const M = F.spray, foot = fallAt(1, o.height)[0];
  for (let k = 0; k < M.count; k++) { // spray over the basin: soft balls of it, thickest where the water comes down, that rise, drift off and thin out
    const at = (n) => { const s = Math.sin((k + 1) * 127.1 + n * 311.7) * 43758.5453; return s - Math.floor(s); }, bays = openBays(o.hh), bay = bays[k % bays.length], near = at(1) < M.near;
    const z = near ? bay.z + (at(2) - 0.5) * bay.w * 3 : (at(2) * 2 - 1) * M.half, out = near ? M.out[0] + at(3) * M.out[1] : M.out[2] + at(3) * M.reach, size = M.size[0] + (M.size[1] - M.size[0]) * at(4);
    const [x, , side] = arch(z, foot + out, 0), ground = heightAt(o.x + x * cos + side * sin, o.y - x * sin + side * cos) - base;
    grid(1, 1, PART.puff, (u, v) => [[x, ground + size * 0.3, side], [(u * 2 - 1) * size, (v * 2 - 1) * size, k + size / 10000]]);
  }
  for (const z of L.shafts.at) grid(1, 1, PART.shaft, (u, v) => [arch(z, A.lean - 30, o.height + 20), [u * 2 - 1, v, 0]]);
  for (const [z, y, half, high] of A.clouds.at) grid(1, 1, PART.cloud, (u, v) => {
    const [x, , side] = arch(z, bulge(y / top) + A.clouds.before, 0);
    return [[x, y + v * high, side + (u * 2 - 1) * half], [u * 2 - 1, v, z]];
  });
  for (let k = 0; k < B.sheets; k++) grid(12, 18, PART.burst, (u, t) => {
    const [z0, y0] = B.at, side = (u * 2 - 1) * (B.width[0] + (B.width[1] - B.width[0]) * Math.sqrt(t)) * (1 - k * 0.12), y1 = y0 + (1 - k) * 240 + (1 - (u * 2 - 1) ** 2) * 220 * (1 - t);
    return [arch(z0 + side * 0.8, bulge(y0 / top) + 20 + B.out * t * (0.75 + 0.25 * k), y1 * (1 - t * t)), [u * 2 - 1, t, k * 7.3]];
  });
  grid(1, 1, PART.spray, (u, v) => [arch(0, B.out * 0.7, -40), [u * 2 - 1, v, 3]]);
  grid(10, 26, PART.flood, (u, v) => {
    const out = B.flood.from + v * B.flood.reach, side = (u * 2 - 1) * B.flood.half;
    return [[out, heightAt(o.x + out * cos + side * sin, o.y - out * sin + side * cos) - base + B.flood.lift, side], [u * 2 - 1, v, 0]];
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 4));
  geo.setIndex(index);
  return geo;
}

const VERT = /* glsl */`
attribute vec4 aAt; uniform float uBurst, uTime;
varying vec3 vAt; flat varying float vPart;
#include <fog_pars_vertex>
void main() {
  vAt = aAt.xyz; vPart = aAt.w;
  vec3 p = position;
  if (vPart > 7.5) {
    float k = floor(aAt.z), size = fract(aAt.z) * 10000.0, age = fract(uTime / ${f(F.spray.life)} + fract(k * 0.618)), grown = 0.55 + 0.75 * age;
    vec3 to = normalize(cameraPosition - p), side = normalize(vec3(-to.z, 0.0, to.x)), up = cross(side, to);
    p.y += size * age * ${f(F.spray.rise)};
    p += (side * aAt.x + up * aAt.y) * grown;
    vAt = vec3(aAt.xy / size, k + min(age, 0.999));
  } else if (vPart > 6.5) {
    float grown = smoothstep(${f(B.delay)}, ${f(B.delay + B.fill * 1.6)}, uBurst);
    vec2 to = cameraPosition.xz - p.xz, side = vec2(-to.y, to.x) * inversesqrt(max(dot(to, to), 1.0));
    p.xz += side * aAt.x * ${f(B.spray.half)} * grown;
    p.y += aAt.y * ${f(B.spray.high)} * grown;
  } else if (vPart > 2.5 && vPart < 3.5) { // a shaft turns its broad side to the eye
    vec2 to = cameraPosition.xz - p.xz;
    vec2 side = vec2(-to.y, to.x) * inversesqrt(max(dot(to, to), 1.0));
    p.xz += side * aAt.x * mix(${f(L.shafts.width[0])}, ${f(L.shafts.width[1])}, aAt.y);
    p.y += aAt.y * ${f(L.shafts.high)};
  }
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = vPart > 4.5 && vPart < 7.5 && uBurst < ${f(B.delay)} ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */`
uniform float uTime; uniform float uBurst; uniform vec3 uLight; uniform vec3 uWater;
varying vec3 vAt; flat varying float vPart;
#include <fog_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), k = fract(p);
  k = k * k * (3.0 - 2.0 * k);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), k.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), k.x), k.y);
}
/** Pools of light on the concrete: one lamp every so far, its beam wider and weaker with the way it has gone. */
float pools(float along, float way) {
  float p = (fract(along) - 0.5) / (0.2 + 0.55 * way);
  return exp(-p * p * 2.0) * exp(-way * ${f(L.fade)});
}
vec4 face() {
  float up = vAt.y, y = up * vAt.z;
  float light = ${f(L.foot)} * pools(vAt.x / ${f(L.every)}, up) + ${f(L.crown)} * pools(vAt.x / ${f(L.every)} + 0.5, 1.0 - up) + ${f(L.least)};
  float streaks = noise(vec2(vAt.x / 13.0, y / 420.0)) * noise(vec2(vAt.x / 47.0, y / 700.0 + 9.0));
  float wall = 0.8 + 0.3 * noise(vec2(vAt.x, y) / 90.0) - 0.75 * streaks * (0.4 + 0.6 * up);
  float px = max(fwidth(y), 1e-3), joint = 1.0 - smoothstep(1.5, 1.5 + px * 1.5, abs(fract(y / ${f(L.lift)}) - 0.5) * ${f(L.lift)});
  vec4 lit = vec4(uLight * light * max(wall, 0.1) * (1.0 - 0.3 * joint / (1.0 + px)), 0.0);
  if (uBurst <= 0.0) return lit;
  vec2 q = vec2(vAt.x, y) - vec2(${f(B.at[0])}, ${f(B.at[1])}); // it gives way: cracks, its lights go out, a hole
  float d = length(q), jag = noise(q / 130.0) * 0.6 + noise(q / 43.0) * 0.4, crack = abs(noise(q / 240.0 + 3.0) - 0.5) + abs(noise(q / 90.0 + 8.0) - 0.5) * 0.35;
  float ran = 1.0 - smoothstep(0.75, 1.0, d / (uBurst * 1500.0 + 1.0)), dark = smoothstep(0.0, ${f(B.dark)}, uBurst + 0.25 * step(0.6, hash(vec2(floor(uTime * 14.0), floor(vAt.x / 500.0)))));
  lit *= (1.0 - 0.72 * dark);
  float cover = ran * (1.0 - smoothstep(0.02, 0.05, crack));
  float hole = ${f(B.hole)} * smoothstep(${f(B.delay * 0.6)}, ${f(B.delay + B.open)}, uBurst), gone = hole > 1.0 ? 1.0 - smoothstep(0.9, 1.0, d * (0.75 + 0.5 * jag) / hole) : 0.0;
  cover = max(cover, gone);
  return vec4(lit.rgb * (1.0 - cover) + uWater * 0.1 * gone, cover * 0.95);
}
vec4 burst() {
  float age = uBurst - ${f(B.delay)}, front = age / ${f(B.fill)} * 1.4, fall = vAt.y * 5.0 - uTime * 2.6;
  float n = noise(vec2(vAt.x * 6.0 + vAt.z, fall)) * 0.5 + noise(vec2(vAt.x * 15.0 + vAt.z, fall * 1.7)) * 0.3 + noise(vec2(vAt.x * 34.0, fall * 3.1 + vAt.z)) * 0.2;
  float edge = 1.0 - smoothstep(0.5, 1.0, abs(vAt.x) + (n - 0.5) * 0.7), out0 = 1.0 - smoothstep(front - 0.12, front, vAt.y + (n - 0.5) * 0.2);
  float a = edge * out0 * clamp(0.35 + n * 1.2, 0.0, 1.0) * smoothstep(0.0, 0.5, age);
  return vec4(uWater * (0.12 + 0.75 * n * n + 0.15 * vAt.y) * a, a);
}
vec4 flood() {
  float gone = (uBurst - ${f(B.delay + B.fill * 0.5)}) * ${f(B.flood.speed / B.flood.reach)}, n = noise(vec2(vAt.x * 9.0, vAt.y * 24.0 - uTime * 2.4)) * 0.6 + noise(vec2(vAt.x * 23.0, vAt.y * 60.0 - uTime * 5.0)) * 0.4;
  float a = (1.0 - smoothstep(gone - 0.05, gone, vAt.y + (n - 0.5) * 0.1)) * (1.0 - smoothstep(0.75, 1.0, abs(vAt.x) + (n - 0.5) * 0.3)), crest = smoothstep(gone - 0.16, gone - 0.02, vAt.y);
  return vec4(uWater * (0.08 + 0.35 * n * n + 0.5 * crest * n) * a, a);
}
vec4 spray() {
  vec2 p = vec2(vAt.x * 2.0, vAt.y * 2.0 - uTime * 0.5);
  float n = noise(p * 1.7) * 0.55 + noise(p * 4.1 + 5.0) * 0.45, across = 1.0 - vAt.x * vAt.x;
  float a = clamp(across * across * exp(-vAt.y * 1.8) * (1.0 - vAt.y) * (0.25 + 1.5 * n) * smoothstep(${f(B.delay)}, ${f(B.delay + B.fill)}, uBurst), 0.0, 0.9);
  return vec4(uWater * 0.34 * a, a);
}
vec4 water() {
  float fall = sqrt(max(vAt.y, 1e-4)) * 9.0 - uTime * ${f(F.speed)};
  float n = noise(vec2(vAt.x / 5.0, fall * 1.3)) * 0.5 + noise(vec2(vAt.x / 13.0, fall * 0.8)) * 0.35 + noise(vec2(vAt.x / 2.2, fall * 3.0)) * 0.15;
  float edge = 1.0 - smoothstep(0.55, 1.0, abs(vAt.z) + (n - 0.5) * 0.5);
  float a = edge * clamp(0.55 + n * 0.9 - 0.15 * vAt.y, 0.0, 1.0);
  return vec4(uWater * (0.3 + 0.95 * n * n + 0.25 * vAt.y) * a, a);
}
vec4 foam() {
  float d = length(vAt.xy), a = 1.0 - smoothstep(0.25, 1.0, d + (noise(vAt.xy * 5.0 + vec2(vAt.z, -uTime * 0.5)) - 0.5) * 0.7);
  float n = noise(vAt.xy * 11.0 + vec2(vAt.z, -uTime * 1.6)) * 0.6 + noise(vAt.xy * 23.0 + vec2(uTime * 0.7, -uTime * 2.2)) * 0.4;
  a *= 0.35 + 0.65 * n;
  return vec4(uWater * (0.25 + 0.6 * n) * a, a);
}
vec4 shaft() {
  float across = 1.0 - vAt.x * vAt.x;
  return vec4(uLight * ${f(L.shafts.gain)} * across * across * exp(-vAt.y * 3.0) * (1.0 - vAt.y), 0.0);
}
vec4 cloud() {
  vec2 p = vec2(vAt.x * 2.6 + vAt.z + uTime * 0.018, vAt.y * 1.5 + uTime * 0.007), q = vec2(1.0 - vAt.x * vAt.x, 4.0 * vAt.y * (1.0 - vAt.y));
  float n = noise(p) * 0.5 + noise(p * 2.3 + 4.0) * 0.32 + noise(p * 5.1 + 9.0) * 0.18, a = smoothstep(0.32, 0.8, n) * q.x * q.y * ${f(A.clouds.gain)} * 2.0;
  return vec4(uLight * 0.3 * a, a * 0.75);
}
vec4 ball() {
  float k = floor(vAt.z), age = fract(vAt.z), r = length(vAt.xy);
  vec2 p = vAt.xy * 1.3 + vec2(k * 3.7, k * 1.9 + uTime * 0.05);
  float n = noise(p * 1.6) * 0.6 + noise(p * 4.0 + 3.0) * 0.4;
  float a = clamp((1.0 - smoothstep(0.15, 1.0, r + (n - 0.5) * 0.7)) * (0.35 + 0.9 * n), 0.0, 1.0) * smoothstep(0.0, 0.18, age) * (1.0 - smoothstep(0.45, 1.0, age)) * ${f(F.spray.gain)};
  return vec4(uWater * (0.3 + 0.25 * n) * a, a);
}
void main() {
  vec4 c = vPart > 7.5 ? ball() : vPart < 0.5 ? face() : vPart < 1.5 ? water() : vPart < 2.5 ? foam() : vPart < 3.5 ? shaft() : vPart < 4.5 ? cloud() : vPart < 5.5 ? burst() : vPart < 6.5 ? flood() : spray();
  #if defined(USE_FOG) && defined(FOG_EXP2)
    float d = fogDensity * vFogDepth * ${f(L.haze)}; // it is brighter than the haze
    c *= exp(-d * d);
  #endif
  gl_FragColor = c;
}`;

/** The mesh for the dam on this map, update(time, dt) and breaks(): it gives way; or null where there is none. */
export function damLight(ctx, map) {
  const o = map.obstacles.find((q) => q.kind === 'dam'), { THREE, materials } = ctx;
  if (!o) return null;
  const mat = materials.keep('damLight', () => new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uBurst: { value: 0 }, uLight: { value: new THREE.Color(L.color) }, uWater: { value: new THREE.Color(F.color) } },
    vertexShader: VERT, fragmentShader: FRAG, fog: true, side: THREE.DoubleSide, ...PREMUL,
  }));
  const mesh = new THREE.Mesh(geometry(ctx, o), mat);
  mesh.name = 'damLight';
  mesh.frustumCulled = false; // its shafts reach far over its box
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 1;
  const { uTime, uBurst } = mat.uniforms;
  uBurst.value = 0;
  return {
    mesh,
    breaks() { uBurst.value = 0.001; },
    update(time, dt) {
      uTime.value = time;
      if (uBurst.value > 0) uBurst.value += dt;
    },
  };
}
