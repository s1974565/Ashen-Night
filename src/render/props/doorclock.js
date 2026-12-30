// The board over a flood door that stands open (doors.js, truss): the seconds until it is down, large enough to be read from the last line, and under them a bar that runs out. Blue and dark
// while nobody needs it yet; the figures come with the run for that door (world.defence), amber, red in the end. While that lasts the same figures stand larger on the leaf itself and come down with
// it, between warning lights that flash, faster in the end and while it hangs there and waits. One mesh for all doors, a quad for each of these to each side of each.
import { PROPS } from '../../config/index.js';
import { besideGate, frontOf } from '../../core/gate.js';
import { PREMUL } from '../effects/glsl.js';
import { f } from './commonglsl.js';

const D = PROPS.gate.door, K = D.clock;

/** Which of the segments (top, top right, bottom right, bottom, bottom left, top left, middle) every figure lights, as bits. */
const FIGURES = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'].map((s) => parseInt([...s].reverse().join(''), 2));

const VERT = (n) => `
attribute vec4 aAt; uniform vec3 uLeft[${n}];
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
    float beat = fract(uTime / ${f(K.beacons.beat)} * (left < ${f(K.lateFrom)} ? 2.0 : 1.0) + step(0.0, vAt.x - 2.0) * 0.5), on = 0.25 + 1.4 * exp(-16.0 * (beat - 0.3) * (beat - 0.3)), d = length(fract(vAt * 0.5) * 2.0 - 1.0);
    c = left < ${f(K.lateFrom)} ? uLate : uRun;
    a = on * (smoothstep(0.2, 0.12, d) * 1.6 + 0.5 * pow(max(0.0, 1.0 - d), 2.5));
  } else if (left < 0.0) a = 0.5 * step(abs(vAt.y + ${f(K.tall / 2 - 6)}), 2.0) * step(-0.5, left); // dark, but for a line
  else {
    c = left < ${f(K.lateFrom)} ? uLate : uRun;
    int s = int(ceil(left)), tens = s / 10;
    vec2 p = vAt - vec2(0.0, 5.0);
    if (tens > 0) a = figure(p + vec2(17.0, 0.0), tens);
    a = max(a, figure(p - vec2(tens > 0 ? 17.0 : 0.0, 0.0), s - tens * 10));
    float x = abs(vAt.x) / ${f(K.wide / 2 - 5)}, on = step(x, vLeft.y), cell = fract(vAt.x / ${f(K.bar)});
    a = max(a, step(abs(vAt.y + ${f(K.tall / 2 - 5)}), 3.0) * step(x, 1.0) * mix(0.1, 1.0, on) * step(0.2, cell));
    if (left < ${f(K.lateFrom)}) a *= 0.45 + 0.55 * step(0.35, fract(left * 2.0));
  }
  gl_FragColor = vec4(c * a * ${f(K.gain)}, back);
}`;

/** update(run, lifts, time): run {line, left, share}: for the doors of the line everybody runs to, s until they are down and how much of the time that is; null: nobody runs. lifts: how far each leaf is drawn up. */
export function doorClocks({ THREE, materials }, doors, sill) {
  if (!doors.length) return null;
  const position = [], at = [], index = [], { leaf: L, beacons: B } = K;
  doors.forEach((s, door) => {
    const base = sill(s), c = Math.cos(frontOf(s)), q = Math.sin(frontOf(s)), [x0, y0] = besideGate(s, 0, -D.leaf.x);
    /** A quad on the side `face` looks to, its middle `u` along the door and `y` high. at: [x, y] its shader sees at a corner. */
    const quad = (face, u, y, wide, tall, out, kind, seen) => {
      const first = position.length / 3;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const side = -face * (u + (i * wide) / 2); // read from where it faces
        position.push(x0 + c * face * out - q * side, base + y + (j * tall) / 2, y0 + q * face * out + c * side);
        at.push(...seen(i, j), door, kind);
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    };
    const figures = (i, j) => [(i * K.wide) / 2, (j * K.tall) / 2];
    for (const face of [1, -1]) {
      const out = L.out[face > 0 ? 0 : 1];
      quad(face, 0, K.at, K.wide, K.tall, K.out, 0, figures);
      quad(face, 0, L.at, L.wide, L.tall, out, 1, figures);
      for (const side of [0, 1]) quad(face, (side * 2 - 1) * (s.half - B.beside), B.at, B.size, B.size, out, 2, (i, j) => [side * 2 + 1 + i * 0.999, 1 + j * 0.999]); // [0, 2] the one, [2, 4] the other
    }
  });
  const geo = new THREE.BufferGeometry(), color = (hex) => ({ value: new THREE.Color(hex) });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 4));
  geo.setIndex(index);
  const mat = materials.keep(`doorClocks${doors.length}`, () => new THREE.ShaderMaterial({
    uniforms: { uLeft: { value: Array.from({ length: doors.length }, () => new THREE.Vector3()) }, uTime: { value: 0 }, uWait: color(K.shut), uRun: color(K.color), uLate: color(K.late) },
    vertexShader: VERT(doors.length), fragmentShader: FRAG, side: THREE.DoubleSide, ...PREMUL,
  }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'doorClocks';
  mesh.renderOrder = 5;
  mesh.matrixAutoUpdate = false;
  return {
    mesh,
    update(run, liftOf, time) {
      mat.uniforms.uTime.value = time % 600;
      doors.forEach((s, i) => mat.uniforms.uLeft.value[i].set(s.hp <= 0 ? -2 : s.open && run && run.line === s.line ? run.left : -0.2, run ? run.share : 0, liftOf(s)));
    },
  };
}
