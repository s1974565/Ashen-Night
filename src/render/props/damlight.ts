import type { RenderContext } from '../types.ts';
import type { GameMap, Obstacle } from '../../sim/terrain.ts';
// The light and the water of the great dam (dam.ts), one mesh that moves: the floodlights over its whole face, what falls out of its spillways, foams and stands as spray at its foot, and shafts of
// light that stand over its crown, to be seen over the ridges from the far end of the valley.
import { PROPS } from '../../config/index.ts';
import { PREMUL } from '../effects/glsl.ts';
import { glslFloat } from './commonglsl.ts';
import { arch, bulge, fallAt, openBays } from './dam.ts';

type GridPoint = (along: number, across: number) => [number[], number[]];

const dam = PROPS.dam, light = dam.light, fall = dam.fall, burst = dam.burst, PART = { face: 0, water: 1, foam: 2, shaft: 3, cloud: 4, burst: 5, flood: 6, spray: 7, puff: 8 };

/** Geometry of all of it for dam `o`: aAt is what the shader reads, [across, along or up, how far it goes, part]. */
function geometry({ THREE, heightAt }: RenderContext, obstacle: Obstacle & { shape: 'box' }) {
  const position: number[] = [], at: number[] = [], index: number[] = [], cos = Math.cos(-obstacle.rot), sin = Math.sin(-obstacle.rot), base = heightAt(obstacle.x, obstacle.y), top = obstacle.height - dam.crown;
  const grid = (columns: number, rows: number, part: number, point: GridPoint) => {
    const first = position.length / 3;
    for (let row = 0; row <= rows; row++) for (let localIndex = 0; localIndex <= columns; localIndex++) {
      const [[posX, posY, posZ], [along, across, width]] = point(localIndex / columns, row / rows);
      position.push(obstacle.x + posX * cos + posZ * sin, base + posY, obstacle.y - posX * sin + posZ * cos);
      at.push(along, across, width, part);
      if (localIndex === columns || row === rows) continue;
      const offset = first + row * (columns + 1) + localIndex;
      index.push(offset, offset + 1, offset + columns + 2, offset, offset + columns + 2, offset + columns + 1);
    }
  };
  grid(48, 16, PART.face, (along, progress) => {
    const posZ = (along * 2 - 1) * obstacle.hh;
    return [arch(posZ, bulge(progress) + light.off, top * progress), [posZ, progress, top]];
  });
  for (const { z: posZ, w: width } of openBays(obstacle.hh)) {
    grid(4, 20, PART.water, (along, progress) => {
      const [out, posY] = fallAt(progress, obstacle.height), side = (along - 0.5) * width * (fall.width[0] + (fall.width[1] - fall.width[0]) * progress);
      return [arch(posZ + side, out, posY), [side + posZ, progress, along * 2 - 1]];
    });
    grid(8, 8, PART.foam, (along, across) => {
      const [posX, , at] = arch(posZ + (along - 0.5) * 2 * fall.pool, fallAt(1, obstacle.height)[0] + (across - 0.4) * 2 * fall.pool, 0);
      const ground = heightAt(obstacle.x + posX * cos + at * sin, obstacle.y - posX * sin + at * cos) - base;
      return [[posX, ground + fall.lift, at], [(along - 0.5) * 2, (across - 0.4) * 2, posZ]];
    });
  }
  const spray = fall.spray, foot = fallAt(1, obstacle.height)[0];
  for (let column = 0; column < spray.count; column++) { // spray over the basin: soft balls of it, thickest where the water comes down, that rise, drift off and thin out
    const at = (columns: number) => { const sine = Math.sin((column + 1) * 127.1 + columns * 311.7) * 43758.5453; return sine - Math.floor(sine); }, bays = openBays(obstacle.hh), bay = bays[column % bays.length], near = at(1) < spray.near;
    const posZ = near ? bay.z + (at(2) - 0.5) * bay.w * 3 : (at(2) * 2 - 1) * spray.half, out = near ? spray.out[0] + at(3) * spray.out[1] : spray.out[2] + at(3) * spray.reach, size = spray.size[0] + (spray.size[1] - spray.size[0]) * at(4);
    const [posX, , side] = arch(posZ, foot + out, 0), ground = heightAt(obstacle.x + posX * cos + side * sin, obstacle.y - posX * sin + side * cos) - base;
    grid(1, 1, PART.puff, (along, across) => [[posX, ground + size * 0.3, side], [(along * 2 - 1) * size, (across * 2 - 1) * size, column + size / 10000]]);
  }
  for (const posZ of light.shafts.at) grid(1, 1, PART.shaft, (along, across) => [arch(posZ, dam.lean - 30, obstacle.height + 20), [along * 2 - 1, across, 0]]);
  for (const [posZ, posY, half, high] of dam.clouds.at) grid(1, 1, PART.cloud, (along, across) => {
    const [posX, , side] = arch(posZ, bulge(posY / top) + dam.clouds.before, 0);
    return [[posX, posY + across * high, side + (along * 2 - 1) * half], [along * 2 - 1, across, posZ]];
  });
  for (let column = 0; column < burst.sheets; column++) grid(12, 18, PART.burst, (along, progress) => {
    const [z0, y0] = burst.at, side = (along * 2 - 1) * (burst.width[0] + (burst.width[1] - burst.width[0]) * Math.sqrt(progress)) * (1 - column * 0.12), y1 = y0 + (1 - column) * 240 + (1 - (along * 2 - 1) ** 2) * 220 * (1 - progress);
    return [arch(z0 + side * 0.8, bulge(y0 / top) + 20 + burst.out * progress * (0.75 + 0.25 * column), y1 * (1 - progress * progress)), [along * 2 - 1, progress, column * 7.3]];
  });
  grid(1, 1, PART.spray, (along, across) => [arch(0, burst.out * 0.7, -40), [along * 2 - 1, across, 3]]);
  grid(10, 26, PART.flood, (along, across) => {
    const out = burst.flood.from + across * burst.flood.reach, side = (along * 2 - 1) * burst.flood.half;
    return [[out, heightAt(obstacle.x + out * cos + side * sin, obstacle.y - out * sin + side * cos) - base + burst.flood.lift, side], [along * 2 - 1, across, 0]];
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
    float k = floor(aAt.z), size = fract(aAt.z) * 10000.0, age = fract(uTime / ${glslFloat(fall.spray.life)} + fract(k * 0.618)), grown = 0.55 + 0.75 * age;
    vec3 to = normalize(cameraPosition - p), side = normalize(vec3(-to.z, 0.0, to.x)), up = cross(side, to);
    p.y += size * age * ${glslFloat(fall.spray.rise)};
    p += (side * aAt.x + up * aAt.y) * grown;
    vAt = vec3(aAt.xy / size, k + min(age, 0.999));
  } else if (vPart > 6.5) {
    float grown = smoothstep(${glslFloat(burst.delay)}, ${glslFloat(burst.delay + burst.fill * 1.6)}, uBurst);
    vec2 to = cameraPosition.xz - p.xz, side = vec2(-to.y, to.x) * inversesqrt(max(dot(to, to), 1.0));
    p.xz += side * aAt.x * ${glslFloat(burst.spray.half)} * grown;
    p.y += aAt.y * ${glslFloat(burst.spray.high)} * grown;
  } else if (vPart > 2.5 && vPart < 3.5) { // a shaft turns its broad side to the eye
    vec2 to = cameraPosition.xz - p.xz;
    vec2 side = vec2(-to.y, to.x) * inversesqrt(max(dot(to, to), 1.0));
    p.xz += side * aAt.x * mix(${glslFloat(light.shafts.width[0])}, ${glslFloat(light.shafts.width[1])}, aAt.y);
    p.y += aAt.y * ${glslFloat(light.shafts.high)};
  }
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = vPart > 4.5 && vPart < 7.5 && uBurst < ${glslFloat(burst.delay)} ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition;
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
  return exp(-p * p * 2.0) * exp(-way * ${glslFloat(light.fade)});
}
vec4 face() {
  float up = vAt.y, y = up * vAt.z;
  float light = ${glslFloat(light.foot)} * pools(vAt.x / ${glslFloat(light.every)}, up) + ${glslFloat(light.crown)} * pools(vAt.x / ${glslFloat(light.every)} + 0.5, 1.0 - up) + ${glslFloat(light.least)};
  float streaks = noise(vec2(vAt.x / 13.0, y / 420.0)) * noise(vec2(vAt.x / 47.0, y / 700.0 + 9.0));
  float wall = 0.8 + 0.3 * noise(vec2(vAt.x, y) / 90.0) - 0.75 * streaks * (0.4 + 0.6 * up);
  float px = max(fwidth(y), 1e-3), joint = 1.0 - smoothstep(1.5, 1.5 + px * 1.5, abs(fract(y / ${glslFloat(light.lift)}) - 0.5) * ${glslFloat(light.lift)});
  vec4 lit = vec4(uLight * light * max(wall, 0.1) * (1.0 - 0.3 * joint / (1.0 + px)), 0.0);
  if (uBurst <= 0.0) return lit;
  vec2 q = vec2(vAt.x, y) - vec2(${glslFloat(burst.at[0])}, ${glslFloat(burst.at[1])}); // it gives way: cracks, its lights go out, a hole
  float d = length(q), jag = noise(q / 130.0) * 0.6 + noise(q / 43.0) * 0.4, crack = abs(noise(q / 240.0 + 3.0) - 0.5) + abs(noise(q / 90.0 + 8.0) - 0.5) * 0.35;
  float ran = 1.0 - smoothstep(0.75, 1.0, d / (uBurst * 1500.0 + 1.0)), dark = smoothstep(0.0, ${glslFloat(burst.dark)}, uBurst + 0.25 * step(0.6, hash(vec2(floor(uTime * 14.0), floor(vAt.x / 500.0)))));
  lit *= (1.0 - 0.72 * dark);
  float cover = ran * (1.0 - smoothstep(0.02, 0.05, crack));
  float hole = ${glslFloat(burst.hole)} * smoothstep(${glslFloat(burst.delay * 0.6)}, ${glslFloat(burst.delay + burst.open)}, uBurst), gone = hole > 1.0 ? 1.0 - smoothstep(0.9, 1.0, d * (0.75 + 0.5 * jag) / hole) : 0.0;
  cover = max(cover, gone);
  return vec4(lit.rgb * (1.0 - cover) + uWater * 0.1 * gone, cover * 0.95);
}
vec4 burst() {
  float age = uBurst - ${glslFloat(burst.delay)}, front = age / ${glslFloat(burst.fill)} * 1.4, fall = vAt.y * 5.0 - uTime * 2.6;
  float n = noise(vec2(vAt.x * 6.0 + vAt.z, fall)) * 0.5 + noise(vec2(vAt.x * 15.0 + vAt.z, fall * 1.7)) * 0.3 + noise(vec2(vAt.x * 34.0, fall * 3.1 + vAt.z)) * 0.2;
  float edge = 1.0 - smoothstep(0.5, 1.0, abs(vAt.x) + (n - 0.5) * 0.7), out0 = 1.0 - smoothstep(front - 0.12, front, vAt.y + (n - 0.5) * 0.2);
  float a = edge * out0 * clamp(0.35 + n * 1.2, 0.0, 1.0) * smoothstep(0.0, 0.5, age);
  return vec4(uWater * (0.12 + 0.75 * n * n + 0.15 * vAt.y) * a, a);
}
vec4 flood() {
  float gone = (uBurst - ${glslFloat(burst.delay + burst.fill * 0.5)}) * ${glslFloat(burst.flood.speed / burst.flood.reach)}, n = noise(vec2(vAt.x * 9.0, vAt.y * 24.0 - uTime * 2.4)) * 0.6 + noise(vec2(vAt.x * 23.0, vAt.y * 60.0 - uTime * 5.0)) * 0.4;
  float a = (1.0 - smoothstep(gone - 0.05, gone, vAt.y + (n - 0.5) * 0.1)) * (1.0 - smoothstep(0.75, 1.0, abs(vAt.x) + (n - 0.5) * 0.3)), crest = smoothstep(gone - 0.16, gone - 0.02, vAt.y);
  return vec4(uWater * (0.08 + 0.35 * n * n + 0.5 * crest * n) * a, a);
}
vec4 spray() {
  vec2 p = vec2(vAt.x * 2.0, vAt.y * 2.0 - uTime * 0.5);
  float n = noise(p * 1.7) * 0.55 + noise(p * 4.1 + 5.0) * 0.45, across = 1.0 - vAt.x * vAt.x;
  float a = clamp(across * across * exp(-vAt.y * 1.8) * (1.0 - vAt.y) * (0.25 + 1.5 * n) * smoothstep(${glslFloat(burst.delay)}, ${glslFloat(burst.delay + burst.fill)}, uBurst), 0.0, 0.9);
  return vec4(uWater * 0.34 * a, a);
}
vec4 water() {
  float fall = sqrt(max(vAt.y, 1e-4)) * 9.0 - uTime * ${glslFloat(fall.speed)};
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
  return vec4(uLight * ${glslFloat(light.shafts.gain)} * across * across * exp(-vAt.y * 3.0) * (1.0 - vAt.y), 0.0);
}
vec4 cloud() {
  vec2 p = vec2(vAt.x * 2.6 + vAt.z + uTime * 0.018, vAt.y * 1.5 + uTime * 0.007), q = vec2(1.0 - vAt.x * vAt.x, 4.0 * vAt.y * (1.0 - vAt.y));
  float n = noise(p) * 0.5 + noise(p * 2.3 + 4.0) * 0.32 + noise(p * 5.1 + 9.0) * 0.18, a = smoothstep(0.32, 0.8, n) * q.x * q.y * ${glslFloat(dam.clouds.gain)} * 2.0;
  return vec4(uLight * 0.3 * a, a * 0.75);
}
vec4 ball() {
  float k = floor(vAt.z), age = fract(vAt.z), r = length(vAt.xy);
  vec2 p = vAt.xy * 1.3 + vec2(k * 3.7, k * 1.9 + uTime * 0.05);
  float n = noise(p * 1.6) * 0.6 + noise(p * 4.0 + 3.0) * 0.4;
  float a = clamp((1.0 - smoothstep(0.15, 1.0, r + (n - 0.5) * 0.7)) * (0.35 + 0.9 * n), 0.0, 1.0) * smoothstep(0.0, 0.18, age) * (1.0 - smoothstep(0.45, 1.0, age)) * ${glslFloat(fall.spray.gain)};
  return vec4(uWater * (0.3 + 0.25 * n) * a, a);
}
void main() {
  vec4 c = vPart > 7.5 ? ball() : vPart < 0.5 ? face() : vPart < 1.5 ? water() : vPart < 2.5 ? foam() : vPart < 3.5 ? shaft() : vPart < 4.5 ? cloud() : vPart < 5.5 ? burst() : vPart < 6.5 ? flood() : spray();
  #if defined(USE_FOG) && defined(FOG_EXP2)
    float d = fogDensity * vFogDepth * ${glslFloat(light.haze)}; // it is brighter than the haze
    c *= exp(-d * d);
  #endif
  gl_FragColor = c;
}`;

/** The mesh for the dam on this map, update(time, dt) and breaks(): it gives way; or null where there is none. */
export function damLight(ctx: RenderContext, map: GameMap) {
  const localDam = map.obstacles.find((obstacle) => obstacle.kind === 'dam'), { THREE, materials } = ctx;
  if (!localDam) return null;
  const mat = materials.keep('damLight', () => new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uBurst: { value: 0 },
      uLight: { value: new THREE.Color(light.color) }, uWater: { value: new THREE.Color(fall.color) }
    },
    vertexShader: VERT, fragmentShader: FRAG, fog: true, side: THREE.DoubleSide, ...PREMUL,
  }));
  const mesh = new THREE.Mesh(geometry(ctx, localDam as Obstacle & { shape: 'box' }), mat);
  mesh.name = 'damLight';
  mesh.frustumCulled = false; // its shafts reach far over its box
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 1;
  const { uTime, uBurst } = mat.uniforms;
  uBurst.value = 0;
  return {
    mesh,
    breaks() { uBurst.value = 0.001; },
    update(time: number, dt: number) {
      uTime.value = time;
      if (uBurst.value > 0) uBurst.value += dt;
    },
  };
}
