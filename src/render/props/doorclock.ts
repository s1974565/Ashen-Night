import type { GateSite } from './gates.ts';
import type { RenderContext } from '../types.ts';
// The board over a flood door that stands open (doors.ts, truss): the seconds until it is down, large enough to be read from the last line, and under them a bar that runs out. Blue and dark
// while nobody needs it yet; the figures come with the run for that door (world.defence), amber, red in the end. While that lasts the same figures stand larger on the leaf itself and come down with
// it, between warning lights that flash, faster in the end and while it hangs there and waits. One mesh for all doors, a quad for each of these to each side of each.
import { PROPS } from '../../config/index.ts';
import { besideGate, frontOf } from '../../core/world/gate.ts';
import { PREMUL } from '../effects/glsl.ts';
import { glslFloat } from './commonglsl.ts';

export interface RunTime { line: number; left: number; share: number }

const sceneDoor = PROPS.gate.door, clock = sceneDoor.clock;

/** Which of the segments (top, top right, bottom right, bottom, bottom left, top left, middle) every figure lights, as bits. */
const FIGURES = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'].map((side) => parseInt([...side].reverse().join(''), 2));

const VERT = (count: number) => `
attribute vec4 aAt; uniform vec3 uLeft[${count}];
varying vec2 vAt; flat varying vec2 vLeft; flat varying float vKind;
void main() {
  vec3 at = uLeft[int(aAt.z + 0.5)];
  vAt = aAt.xy; vLeft = at.xy; vKind = aAt.w;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(0.0, vKind > 0.5 ? at.z : 0.0, 0.0), 1.0);
}`;
const FRAG = `
uniform vec3 uWait, uRun, uLate; uniform float uTime;
varying vec2 vAt; flat varying vec2 vLeft; flat varying float vKind;
const int FIGURES[10] = int[](${FIGURES.join(', ')});
float stroke(vec2 p, vec2 a, vec2 b) {
  vec2 d = b - a;
  float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0), px = max(length(fwidth(vAt)), 1e-3);
  return 1.0 - smoothstep(2.7 - px * 0.5, 2.7 + px, length(p - a - d * t));
}
float figure(vec2 p, int n) {
  const float W = 9.0, H = 17.0;
  vec2 tl = vec2(-W, H), tr = vec2(W, H), ml = vec2(-W, 0.0), mr = vec2(W, 0.0), bl = vec2(-W, -H), br = vec2(W, -H), u = vec2(0.0, 3.4), r = vec2(3.4, 0.0);
  int bits = FIGURES[n];
  float a = 0.0;
  if ((bits & 1) > 0) a = max(a, stroke(p, tl + r, tr - r));
  if ((bits & 2) > 0) a = max(a, stroke(p, tr - u, mr + u));
  if ((bits & 4) > 0) a = max(a, stroke(p, mr - u, br + u));
  if ((bits & 8) > 0) a = max(a, stroke(p, bl + r, br - r));
  if ((bits & 16) > 0) a = max(a, stroke(p, ml - u, bl + u));
  if ((bits & 32) > 0) a = max(a, stroke(p, tl - u, ml + u));
  if ((bits & 64) > 0) a = max(a, stroke(p, ml + r, mr - r));
  return a;
}
void main() {
  float left = vLeft.x, a = 0.0, back = 0.0;
  vec3 c = uWait;
  if (vKind > 0.5) { // on the leaf: nothing until everybody runs, then on a dark board
    if (left < 0.0) discard;
    back = vKind < 1.5 ? 0.86 : 0.0;
  }
  if (vKind > 1.5) { // a warning light: it turns, a flash and its glow
    float beat = fract(uTime / ${glslFloat(clock.beacons.beat)} * (left < ${glslFloat(clock.lateFrom)} ? 2.0 : 1.0) + step(0.0, vAt.x - 2.0) * 0.5), on = 0.25 + 1.4 * exp(-16.0 * (beat - 0.3) * (beat - 0.3)), d = length(fract(vAt * 0.5) * 2.0 - 1.0);
    c = left < ${glslFloat(clock.lateFrom)} ? uLate : uRun;
    a = on * (smoothstep(0.2, 0.12, d) * 1.6 + 0.5 * pow(max(0.0, 1.0 - d), 2.5));
  } else if (left < 0.0) a = 0.5 * step(abs(vAt.y + ${glslFloat(clock.tall / 2 - 6)}), 2.0) * step(-0.5, left); // dark, but for a line
  else {
    c = left < ${glslFloat(clock.lateFrom)} ? uLate : uRun;
    int s = int(ceil(left)), tens = s / 10;
    vec2 p = vAt - vec2(0.0, 5.0);
    if (tens > 0) a = figure(p + vec2(17.0, 0.0), tens);
    a = max(a, figure(p - vec2(tens > 0 ? 17.0 : 0.0, 0.0), s - tens * 10));
    float x = abs(vAt.x) / ${glslFloat(clock.wide / 2 - 5)}, on = step(x, vLeft.y), cell = fract(vAt.x / ${glslFloat(clock.bar)});
    a = max(a, step(abs(vAt.y + ${glslFloat(clock.tall / 2 - 5)}), 3.0) * step(x, 1.0) * mix(0.1, 1.0, on) * step(0.2, cell));
    if (left < ${glslFloat(clock.lateFrom)}) a *= 0.45 + 0.55 * step(0.35, fract(left * 2.0));
  }
  gl_FragColor = vec4(c * a * ${glslFloat(clock.gain)}, back);
}`;

/** update(run, lifts, time): run {line, left, share}: for the doors of the line everybody runs to, s until they are down and how much of the time that is; null: nobody runs. lifts: how far each leaf is drawn up. */
export function doorClocks({ THREE, materials }: RenderContext, doors: GateSite[], sill: (door: GateSite) => number) {
  if (!doors.length) return null;
  const position: number[] = [], at: number[] = [], index: number[] = [], { leaf, beacons } = clock;
  doors.forEach((inputSide, door) => {
    const base = sill(inputSide), cosine = Math.cos(frontOf(inputSide)), sine = Math.sin(frontOf(inputSide)), [x0, y0] = besideGate(inputSide, 0, -sceneDoor.leaf.x);
    /** A quad on the side `face` looks to, its middle `u` along the door and `y` high. at: [x, y] its shader sees at a corner. */
    const quad = (face: number, along: number, posY: number, wide: number, tall: number, out: number, kind: number, seen: (side: number, row: number) => number[]) => {
      const first = position.length / 3;
      for (const [localIndex, digitIndex] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const side = -face * (along + (localIndex * wide) / 2); // read from where it faces
        position.push(x0 + cosine * face * out - sine * side, base + posY + (digitIndex * tall) / 2, y0 + sine * face * out + cosine * side);
        at.push(...seen(localIndex, digitIndex), door, kind);
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    };
    const figures = (inputIndex: number, digitIndex: number) => [(inputIndex * clock.wide) / 2, (digitIndex * clock.tall) / 2];
    for (const face of [1, -1]) {
      const out = leaf.out[face > 0 ? 0 : 1];
      quad(face, 0, clock.at, clock.wide, clock.tall, clock.out, 0, figures);
      quad(face, 0, leaf.at, leaf.wide, leaf.tall, out, 1, figures);
      for (const side of [0, 1]) quad(
        face, (side * 2 - 1) * (inputSide.half - beacons.beside), beacons.at, beacons.size, beacons.size, out, 2,
        (inputIndex, digitIndex) => [side * 2 + 1 + inputIndex * 0.999, 1 + digitIndex * 0.999]
      ); // [0, 2] the one, [2, 4] the other
    }
  });
  const geo = new THREE.BufferGeometry(), color = (hex: number) => ({ value: new THREE.Color(hex) });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 4));
  geo.setIndex(index);
  const mat = materials.keep(`doorClocks${doors.length}`, () => new THREE.ShaderMaterial({
    uniforms: {
      uLeft: { value: Array.from({ length: doors.length }, () => new THREE.Vector3()) }, uTime: { value: 0 },
      uWait: color(clock.shut), uRun: color(clock.color), uLate: color(clock.late)
    },
    vertexShader: VERT(doors.length), fragmentShader: FRAG, side: THREE.DoubleSide, ...PREMUL,
  }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'doorClocks';
  mesh.renderOrder = 5;
  mesh.matrixAutoUpdate = false;
  return {
    mesh,
    update(run: RunTime | null, liftOf: (door: GateSite) => number, time: number) {
      mat.uniforms.uTime.value = time % 600;
      doors.forEach((side, inputIndex) => mat.uniforms.uLeft.value[inputIndex].set(
        side.hp <= 0 ? -2 : side.open && run && run.line === side.line ? run.left : -0.2, run ? run.share : 0,
        liftOf(side)
      ));
    },
  };
}
