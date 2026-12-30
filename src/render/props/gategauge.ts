import type { GateSite } from './gates.ts';
import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { GameMap } from '../../sim/terrain.ts';
// The gauges of the gates (gates.ts) as one mesh of added light: on the claws of the swarm's, and along the parapet and the leaf of a flood door, what the gate can still take.
import { PROPS } from '../../config/index.ts';
import { besideGate } from '../../core/world/gate.ts';
import { clamp } from '../../core/math.ts';
import { deckOf } from '../../sim/terrain.ts';
import { ADD } from '../effects/glsl.ts';
import { fogKeep } from '../fogglsl.ts';
import { glslFloat } from './commonglsl.ts';

type GaugePoint = (column: number, row: number) => [number[], number[]];

const sceneGate = PROPS.gate, sceneColors = sceneGate.colors;

/** One quad for each strip of lamps; aAt: across it, up it, which gate. */
function gaugeGeometry({ THREE, heightAt }: RenderContext, gates: GateSite[], map: GameMap) {
  const position: number[] = [], at: number[] = [], index: number[] = [];
  const quad = (gate: number, point: GaugePoint) => {
    const offset = position.length / 3;
    for (const [localIndex, step] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const [localPoint, uv] = point(localIndex, step);
      position.push(...localPoint);
      at.push(...uv, gate);
    }
    index.push(offset, offset + 1, offset + 3, offset, offset + 3, offset + 2);
  };
  gates.forEach((inputGate, gate) => {
    const beside = (along: number, across: number) => besideGate(inputGate, along, across);
    if (inputGate.door) { // on the inside of the parapet and across the leaf
      const { top } = deckOf(map, inputGate)!, { share, rail, leaf } = sceneGate.door.gauge, wide = inputGate.half * share;
      for (const [across, { over: [low, high], lean }] of [[rail.behind, rail], [-sceneGate.door.leaf.x - leaf.before, leaf]] as const) quad(gate, (inputIndex, step) => {
        const [posX, posY] = beside((step * 2 - 1) * wide, across + (inputIndex ? 0 : lean));
        return [[posX, top + (inputIndex ? high : low), posY], [inputIndex, step]];
      });
      return;
    }
    for (const side of [-1, 1]) for (const face of [-1, 1]) {
      const { width, from, to, out } = sceneGate.gauge, off = sceneGate.pylon.outside + 4, along = side * (inputGate.half + off), base = heightAt(...beside(side * inputGate.half, 0));
      quad(gate, (inputIndex, step) => {
        const [posX, posY] = beside(along + (inputIndex - 0.5) * width, face * out);
        return [[posX, base + (step ? to : from), posY], [inputIndex, step]];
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
const VERT = (count: number) => /* glsl */`
attribute vec3 aAt;
uniform vec3 uState[${count}]; uniform vec3 uColor[${count}];
varying vec2 vAt; flat varying vec3 vState; flat varying vec3 vColor;
#include <fog_pars_vertex>
void main() {
  int g = int(aAt.z + 0.5);
  vAt = aAt.xy; vState = uState[g]; vColor = uColor[g];
  vec4 mvPosition = viewMatrix * vec4(position, 1.0);
  gl_Position = vState.z > ${glslFloat(sceneGate.fall.gauge)} ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */`
varying vec2 vAt; flat varying vec3 vState; flat varying vec3 vColor;
#include <fog_pars_fragment>
void main() { // segments that go out from the top as the gate wears
  float n = vAt.y * ${glslFloat(sceneGate.gauge.steps)}, i = floor(n), lit = step(i, vState.x * ${glslFloat(sceneGate.gauge.steps)} - 0.01);
  float bar = smoothstep(0.08, 0.2, n - i) * (1.0 - smoothstep(0.8, 0.92, n - i));
  float a = bar * mix(${glslFloat(sceneGate.gauge.dim)}, ${glslFloat(sceneGate.gauge.gain)}, lit) * vState.y * exp(-vState.z * 20.0);
  ${fogKeep('  ')}
  gl_FragColor = vec4((vColor + dot(vColor, vec3(0.3)) * smoothstep(0.6, 1.6, a)) * a * fogKeep, 1.0);
}`;

function gaugeMaterial(THREE: typeof Three, count: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uState: { value: Array.from({ length: count }, () => new THREE.Vector3()) },
      uColor: { value: Array.from({ length: count }, () => new THREE.Color()) }
    },
    vertexShader: VERT(count), fragmentShader: FRAG, fog: true, side: THREE.DoubleSide, ...ADD,
  });
}

/** Step generator: the mesh of all gauges and one state per gate. write(state, index, fall) passes a gate's state on to the shader; fall: s since it broke, 0 while it stands. */
export function* gateGauges(ctx: RenderContext, gates: GateSite[], map: GameMap) {
  const { THREE, materials } = ctx, mat = materials.keep(`gateGauges${gates.length}`, () => gaugeMaterial(THREE, gates.length)), uniforms = mat.uniforms;
  const mesh = new THREE.Mesh(gaugeGeometry(ctx, gates, map), mat);
  mesh.renderOrder = 5;
  mesh.matrixAutoUpdate = false;
  mesh.name = 'gateGauges';
  yield;
  const palette = (colors: typeof sceneColors.ours) => (['low', 'mid', 'full'] as const).map((offset) => new THREE.Color(colors[offset])), ours = palette(sceneColors.ours), theirs = palette(sceneColors.theirs);
  const [danger, worn] = sceneColors.turns as [number[], number];
  /** Blue while it holds, amber as it wears, red near its end; blends right at the shares the player is warned at. The swarm's: orange to red. */
  function tint(color: Three.Color, [low, mid, full]: readonly Three.Color[], share: number) {
    if (share < worn) color.copy(low).lerp(mid, clamp((share - danger[0]) / (danger[1] - danger[0]), 0, 1));
    else color.copy(mid).lerp(full, clamp((share - worn) / sceneColors.blend, 0, 1));
  }
  return {
    mesh,
    states: gates.map((gate, index) => ({
      share: gate.maxHp > 0 ? gate.hp / gate.maxHp : 0, power: gate.sealed ? sceneGate.standby : 1,
      color: uniforms.uColor.value[index], colors: gate.hostile ? theirs : ours
    })),
    write(state: { color: Three.Color; colors: Three.Color[]; share: number; power: number }, index: number, fall: number) {
      tint(state.color, state.colors, state.share);
      uniforms.uState.value[index].set(state.share, state.power, fall);
    },
  };
}
