// The gauges of the gates (gates.js) as one mesh of added light: on the claws of the swarm's, and along the parapet and the leaf of a flood door, what the gate can still take.
import { PROPS } from '../../config/index.js';
import { besideGate } from '../../core/gate.js';
import { clamp } from '../../core/math.js';
import { deckOf } from '../../sim/terrain.js';
import { ADD } from '../effects/glsl.js';
import { fogKeep } from '../fogglsl.js';
import { f } from './commonglsl.js';

const G = PROPS.gate, C = G.colors;

/** One quad for each strip of lamps; aAt: across it, up it, which gate. */
function gaugeGeometry({ THREE, heightAt }, gates, map) {
  const position = [], at = [], index = [];
  const quad = (gate, point) => {
    const k = position.length / 3;
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const [p, uv] = point(i, j);
      position.push(...p);
      at.push(...uv, gate);
    }
    index.push(k, k + 1, k + 3, k, k + 3, k + 2);
  };
  gates.forEach((s, gate) => {
    const beside = (u, v) => besideGate(s, u, v);
    if (s.door) { // on the inside of the parapet and across the leaf
      const { top } = deckOf(map, s), { share, rail, leaf } = G.door.gauge, wide = s.half * share;
      for (const [v, { over: [low, high], lean }] of [[rail.behind, rail], [-G.door.leaf.x - leaf.before, leaf]]) quad(gate, (i, j) => {
        const [x, y] = beside((j * 2 - 1) * wide, v + (i ? 0 : lean));
        return [[x, top + (i ? high : low), y], [i, j]];
      });
      return;
    }
    for (const side of [-1, 1]) for (const face of [-1, 1]) {
      const { width, from, to, out } = G.gauge, off = G.pylon.outside + 4, u = side * (s.half + off), base = heightAt(...beside(side * s.half, 0));
      quad(gate, (i, j) => {
        const [x, y] = beside(u + (i - 0.5) * width, face * out);
        return [[x, base + (j ? to : from), y], [i, j]];
      });
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}

// uState per gate: x share of its hp, y power, z seconds since it broke
const VERT = (n) => /* glsl */`
attribute vec3 aAt;
uniform vec3 uState[${n}]; uniform vec3 uColor[${n}];
varying vec2 vAt; flat varying vec3 vState; flat varying vec3 vColor;
#include <fog_pars_vertex>
void main() {
  int g = int(aAt.z + 0.5);
  vAt = aAt.xy; vState = uState[g]; vColor = uColor[g];
  vec4 mvPosition = viewMatrix * vec4(position, 1.0);
  gl_Position = vState.z > ${f(G.fall.gauge)} ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */`
varying vec2 vAt; flat varying vec3 vState; flat varying vec3 vColor;
#include <fog_pars_fragment>
void main() { // segments that go out from the top as the gate wears
  float n = vAt.y * ${f(G.gauge.steps)}, i = floor(n), lit = step(i, vState.x * ${f(G.gauge.steps)} - 0.01);
  float bar = smoothstep(0.08, 0.2, n - i) * (1.0 - smoothstep(0.8, 0.92, n - i));
  float a = bar * mix(${f(G.gauge.dim)}, ${f(G.gauge.gain)}, lit) * vState.y * exp(-vState.z * 20.0);
  ${fogKeep('  ')}
  gl_FragColor = vec4((vColor + dot(vColor, vec3(0.3)) * smoothstep(0.6, 1.6, a)) * a * fogKeep, 1.0);
}`;

function gaugeMaterial(THREE, n) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uState: { value: Array.from({ length: n }, () => new THREE.Vector3()) }, uColor: { value: Array.from({ length: n }, () => new THREE.Color()) } },
    vertexShader: VERT(n), fragmentShader: FRAG, fog: true, side: THREE.DoubleSide, ...ADD,
  });
}

/** Step generator: the mesh of all gauges and one state per gate. write(state, index, fall) passes a gate's state on to the shader; fall: s since it broke, 0 while it stands. */
export function* gateGauges(ctx, gates, map) {
  const { THREE, materials } = ctx, mat = materials.keep(`gateGauges${gates.length}`, () => gaugeMaterial(THREE, gates.length)), U = mat.uniforms;
  const mesh = new THREE.Mesh(gaugeGeometry(ctx, gates, map), mat);
  mesh.renderOrder = 5;
  mesh.matrixAutoUpdate = false;
  mesh.name = 'gateGauges';
  yield;
  const palette = (colors) => ['low', 'mid', 'full'].map((k) => new THREE.Color(colors[k])), ours = palette(C.ours), theirs = palette(C.theirs);
  const [danger, worn] = C.turns;
  /** Blue while it holds, amber as it wears, red near its end; blends right at the shares the player is warned at. The swarm's: orange to red. */
  function tint(color, [low, mid, full], share) {
    if (share < worn) color.copy(low).lerp(mid, clamp((share - danger[0]) / (danger[1] - danger[0]), 0, 1));
    else color.copy(mid).lerp(full, clamp((share - worn) / C.blend, 0, 1));
  }
  return {
    mesh,
    states: gates.map((s, i) => ({ share: s.maxHp > 0 ? s.hp / s.maxHp : 0, power: s.sealed ? G.standby : 1, color: U.uColor.value[i], colors: s.hostile ? theirs : ours })),
    write(state, i, fall) {
      tint(state.color, state.colors, state.share);
      U.uState.value[i].set(state.share, state.power, fall);
    },
  };
}
