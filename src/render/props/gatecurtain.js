// The curtains of light in the gates (gates.js) as one mesh of added light: a hexagon mesh of thin lines, all but empty where the swarm
// (or the furnaces that feed one of the swarm's own) shows behind it, its frame and its glow on the snow; and on the pylons a gauge of what
// the gate can still take. A gate of the swarm's whose turn has not come is shut with a dark sheet that hides what is behind.
import { PROPS } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { PREMUL } from '../effects/glsl.js';
import { fogKeep } from '../fogglsl.js';
import { f } from './commonglsl.js';

const G = PROPS.gate, C = G.curtain;
const PART = { curtain: 0, ground: 1, gauge: 2 };

/** Growing vertex list of quads; `at` is what the shader reads: [along (units from the middle), up or across, gate, part]. */
function quadList() {
  const position = [], at = [], index = [];
  return {
    position, at, index,
    /** Strip of quads over the grid point(i, j) -> [[x, y, z], [along, up]], i up to n and j up to m. */
    grid(n, m, gate, part, point) {
      const first = position.length / 3;
      for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
        const [p, uv] = point(i, j);
        position.push(...p);
        at.push(...uv, gate, part);
        if (i === n || j === m) continue;
        const k = first + j * (n + 1) + i;
        index.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1);
      }
    },
  };
}

function curtainGeometry({ THREE, heightAt }, gates) {
  const q = quadList(), n = C.segments;
  gates.forEach((s, gate) => {
    const along = (i) => (i / n * 2 - 1) * s.half, foot = (i) => heightAt(s.x + along(i), s.y);
    q.grid(n, 1, gate, PART.curtain, (i, j) => [[s.x + along(i), foot(i) + j * C.height, s.y], [along(i), j * C.height]]);
    q.grid(n, 4, gate, PART.ground, (i, j) => {
      const x = s.x + along(i), across = (j / 2 - 1) * C.ground.reach;
      return [[x, heightAt(x, s.y + across) + C.ground.lift, s.y + across], [along(i), across]];
    });
    for (const side of [-1, 1]) for (const face of [-1, 1]) {
      const { width, from, to, out } = G.gauge, x = s.x + side * (s.half + G.pylon.outside + 4), base = heightAt(x, s.y);
      q.grid(1, 1, gate, PART.gauge, (i, j) => [[x + (i - 0.5) * width, base + (j ? to : from), s.y + face * out], [i, j]]);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(q.position, 3));
  geo.setAttribute('aAt', new THREE.Float32BufferAttribute(q.at, 4));
  geo.setIndex(q.index);
  geo.computeBoundingSphere();
  return geo;
}

// uState per gate: x share of its hp, y power, z where the last blow fell (units from the middle), w seconds since; uFall: seconds since it broke;
// uLook: x light of the mesh ×, y how far its sheet hides what is behind, z what is left of it right before the eye
const VERT = (n) => /* glsl */`
attribute vec4 aAt;
uniform vec4 uState[${n}]; uniform float uFall[${n}]; uniform vec3 uColor[${n}]; uniform vec3 uLook[${n}];
varying vec2 vAt; varying float vNear;
flat varying float vPart; flat varying vec4 vState; flat varying float vFall; flat varying vec3 vColor; flat varying vec3 vLook;
#include <fog_pars_vertex>
void main() {
  int g = int(aAt.z + 0.5);
  vAt = aAt.xy; vPart = aAt.w; vState = uState[g]; vFall = uFall[g]; vColor = uColor[g]; vLook = uLook[g];
  vec4 mvPosition = viewMatrix * vec4(position, 1.0);
  vNear = -mvPosition.z;
  gl_Position = vFall > ${f(G.fall.curtain)} ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */`
uniform float uTime; uniform float uHalf;
varying vec2 vAt; varying float vNear;
flat varying float vPart; flat varying vec4 vState; flat varying float vFall; flat varying vec3 vColor; flat varying vec3 vLook;
#include <fog_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
/** Hexagons one unit wide: xy the middle of the one p is in, z how far out p lies in it (0.5 at its edge). */
vec3 hexagon(vec2 p) {
  const vec2 R = vec2(1.0, 1.7320508);
  vec2 a = mod(p, R) - R * 0.5, b = mod(p - R * 0.5, R) - R * 0.5;
  vec2 g = dot(a, a) < dot(b, b) ? a : b, q = abs(g);
  return vec3(p - g, max(q.x, dot(q, R * 0.5)));
}
/** Fades right before the eye, so that nobody is blinded on the way through. */
float nearby() { return max(smoothstep(${f(C.near[0])}, ${f(C.near[1])}, vNear), vLook.z); }
float curtain() {
  float share = vState.x, power = vState.y, up = vAt.y / ${f(C.height)}, worn = 1.0 - smoothstep(0.1, 0.6, share);
  vec2 p = vAt / ${f(C.cell)};
  vec3 hex = hexagon(p);
  float px = max(length(fwidth(vAt)) / ${f(C.cell)}, 1e-4), width = max(${f(C.line)}, px * 1.4), h = hash(floor(hex.xy * 2.0 + 0.5));
  float line = smoothstep(0.5 - width, 0.5, hex.z) * min(1.0, ${f(C.line)} / width + 0.12);
  float high = smoothstep(0.42, 1.0, up); // free of light below, where the swarm is
  float a = ${f(C.fill)} * (0.35 + 2.2 * high * high);
  a += line * mix(${f(C.mesh[0])}, ${f(C.mesh[1])}, high) * (0.6 + 0.4 * sin(uTime * 1.7 + h * 40.0)) * step(h, 1.15 - worn * 0.75);
  a = a * vLook.x + vLook.y * ${f(G.hostile.sealed.gain)} * (0.35 + 0.65 * h) * (0.5 + 0.5 * up);
  float scan = fract(vAt.y / ${f(C.scan.gap)} - uTime * ${f(C.scan.speed)} * power);
  a += ${f(C.scan.gain)} * smoothstep(0.93, 1.0, scan) * (0.4 + 0.6 * high);
  float top = ${f(C.height)} - vAt.y, side = uHalf - abs(vAt.x);
  a += ${f(C.rim.top)} * (exp(-top / 7.0) * 0.45 + (1.0 - smoothstep(0.6, 2.6 + px * 8.0, top)) * 0.8);
  a += ${f(C.rim.foot)} * exp(-max(vAt.y, 0.0) / 3.5);
  a += ${f(C.rim.side)} * exp(-side / 5.0);
  float ring = abs(length(vAt - vec2(vState.z, ${f(C.ripple.height)})) - vState.w * ${f(C.ripple.speed)}) / ${f(C.ripple.width)};
  a += max(0.0, 1.0 - ring) * max(0.0, 1.0 - vState.w / ${f(C.ripple.life)}) * (${f(C.ripple.gain)} + line * ${f(C.ripple.mesh)});
  float flicker = 1.0 - worn * ${f(C.flicker)} * smoothstep(0.35, 0.8, hash(vec2(floor(uTime * 11.0), 3.0)));
  a *= flicker * power;
  if (vFall > 0.0) { // it flares up and is torn to cells, from the top down
    float k = vFall / ${f(G.fall.curtain)}, gone = k * 1.5 - (1.0 - up) * 0.35 - h * 0.45;
    a = (a * (1.0 + ${f(G.fall.flare)} * exp(-vFall * 9.0)) + line * 0.35 * exp(-vFall * 4.0)) * (1.0 - smoothstep(0.0, 0.12, gone));
  }
  return a * nearby();
}
float ground() {
  float edge = 1.0 - smoothstep(0.7, 1.0, abs(vAt.y) / ${f(C.ground.reach)});
  return ${f(C.ground.gain)} * exp(-abs(vAt.y) / ${f(C.ground.fade)}) * edge * vState.y * exp(-vFall * 5.0);
}
/** Segments that go out from the top as the gate wears. */
float gauge() {
  float n = vAt.y * ${f(G.gauge.steps)}, i = floor(n), lit = step(i, vState.x * ${f(G.gauge.steps)} - 0.01);
  float bar = smoothstep(0.08, 0.2, n - i) * (1.0 - smoothstep(0.8, 0.92, n - i));
  return bar * mix(${f(G.gauge.dim)}, ${f(G.gauge.gain)}, lit) * vState.y * exp(-vFall * 20.0);
}
void main() {
  float a = vPart < 0.5 ? curtain() : vPart < 1.5 ? ground() : gauge();
  ${fogKeep('  ')}
  vec3 light = (vColor + dot(vColor, vec3(0.3)) * smoothstep(0.6, 1.6, a)) * a * fogKeep, sheet = vColor * ${f(G.hostile.sealed.shade)};
  float cover = vPart < 0.5 ? vLook.y * nearby() * exp(-vFall * 8.0) : 0.0;
  #if defined(USE_FOG)
    sheet = mix(fogColor, sheet, fogKeep);
  #endif
  gl_FragColor = vec4(light + sheet * cover, cover);
}`;

function curtainMaterial(THREE, n) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uHalf: { value: 0 },
      uState: { value: Array.from({ length: n }, () => new THREE.Vector4()) },
      uColor: { value: Array.from({ length: n }, () => new THREE.Color()) }, uFall: { value: new Float32Array(n) },
      uLook: { value: Array.from({ length: n }, () => new THREE.Vector3()) } },
    vertexShader: VERT(n), fragmentShader: FRAG, fog: true, side: THREE.DoubleSide,
    ...PREMUL, // covers nothing but where a sheet is
  });
}

/**
 * Step generator: the mesh of all curtains and one state per gate. strike(state, along) sends a ripple out from there;
 * write(state, index, dt, time, fall) passes a gate's state on to the shader.
 */
export function* gateCurtain(ctx, gates) {
  const { THREE, materials } = ctx, mat = materials.keep(`gateCurtain${gates.length}`, () => curtainMaterial(THREE, gates.length)), U = mat.uniforms;
  const mesh = new THREE.Mesh(curtainGeometry(ctx, gates), mat);
  mesh.renderOrder = 5;
  mesh.matrixAutoUpdate = false;
  mesh.name = 'gateCurtains';
  yield;
  const palette = (colors) => ['low', 'mid', 'full'].map((k) => new THREE.Color(colors[k])), ours = palette(C.colors), theirs = palette(G.hostile.colors);
  const [danger, worn] = C.turns;
  U.uHalf.value = gates[0].half;
  /** Blue while it holds, amber as it wears, red near its end; blends right at the shares the player is warned at. The swarm's: orange to red. */
  function tint(color, [low, mid, full], share) {
    if (share < worn) color.copy(low).lerp(mid, clamp((share - danger[0]) / (danger[1] - danger[0]), 0, 1));
    else color.copy(mid).lerp(full, clamp((share - worn) / C.blend, 0, 1));
  }
  return {
    mesh,
    // cover: how far the sheet of one of the swarm's hides what is behind it
    states: gates.map((s, i) => {
      const { strength, near, sealed } = s.hostile ? G.hostile : { strength: 1, near: 0 }, shut = s.sealed && s.hostile;
      return { share: s.maxHp > 0 ? s.hp / s.maxHp : 0, power: s.sealed && !shut ? C.standby : 1, cover: shut ? sealed.cover : 0, ripple: 1e3, at: 0,
        color: U.uColor.value[i], colors: s.hostile ? theirs : ours, strength, near };
    }),
    strike(state, along) { state.ripple = 0; state.at = along; },
    write(state, i, dt, time, fall) {
      state.ripple += dt;
      tint(state.color, state.colors, state.share);
      U.uTime.value = time;
      U.uState.value[i].set(state.share, state.power, state.at, state.ripple);
      U.uLook.value[i].set(state.strength, state.cover, state.near);
      U.uFall.value[i] = fall;
    },
  };
}
