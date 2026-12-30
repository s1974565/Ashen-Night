// A large machine of the swarm as it is drawn, in Node: every triangle of its model, put in place by the same steps as on the screen (the unit shader, then the matrix of its instance), and what a ray meets of them first.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { newStance, stepStance } from '../../src/sim/enemies.js';
import { bodiesOf, buildEnemyModel } from '../../src/models/swarm.js';

const LEG = 1, HEAD = 3, THROAT = 10, GAPE = 11; // models/kit.js
const { PI } = Math, clamp = (v) => Math.min(1, Math.max(0, v));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const models = new Map();
function modelOf(type, body) {
  const key = `${type} ${body}`;
  if (!models.has(key)) {
    const steps = buildEnemyModel(type, 1, body);
    let step;
    do step = steps.next(); while (!step.done);
    models.set(key, step.value);
  }
  return models.get(key);
}

/** The foot of a leg in its gait, as gaitFoot in the shader. */
function gaitFoot(ph) {
  const u = ph / (2 * PI) - Math.floor(ph / (2 * PI)), s = u * 2 - 1;
  return u < 0.5 ? [1 - 4 * u, 0] : [-1 + 2 * s * s * (3 - 2 * s), Math.sin(s * PI)];
}

/** Corner i of a layer in model units, moved as unitAnim in the shader moves it. */
function cornerOf({ position: p, aLeg: leg, aPivot: joint }, i, { phase, amp, atk, open, rear, stamp }) {
  const at = [p.getX(i), p.getY(i), p.getZ(i)], [own, w, mode, k] = [leg.getX(i), leg.getY(i), leg.getZ(i), leg.getW(i)];
  if (mode === LEG) {
    const [along, up] = gaitFoot(phase + own), bend = Math.sin(clamp(w) * PI), raised = rear * Math.max(k, 0) + stamp * Math.abs(k);
    return [at[0] + along * w * amp + raised * (0.45 * w + 0.4 * bend), at[1] + up * amp * (0.35 * w + 0.9 * bend) + raised * w, at[2]];
  }
  if (mode !== HEAD && mode !== THROAT && mode !== GAPE) return at;
  const turn = (mode === GAPE ? open : atk) * k, pivot = [joint.getX(i), joint.getY(i), joint.getZ(i)], size = mode === THROAT ? 0.2 + 0.8 * clamp(atk) : 1, [x, y, z] = sub(at, pivot).map((n) => n * size), c = Math.cos(turn), s = Math.sin(turn);
  return [pivot[0] + x * c - y * s, pivot[1] + x * s + y * c, pivot[2] + z];
}

/** [{t: three corners [x, up, y] over its foot, e1, e2: two of its sides, light: how bright it glows (0: it does not), weight: how weak its shell is painted there, 0..1}]. */
export function drawn(e) {
  const { stance: s } = e, model = modelOf(e.type, e.id % bodiesOf(e.type)), out = [], pose = { phase: s.phase, amp: s.amp, atk: 0, open: s.open, rear: 0, stamp: 0, [s.act === 'attack' ? 'atk' : s.act]: s.atk - s.sag };
  const place = new Matrix4().compose(new Vector3(0, s.over, 0), new Quaternion().setFromEuler(new Euler(s.roll, s.yaw, s.pitch, 'YZX')), new Vector3(s.sx, s.sy, s.sx));
  for (const layer of ['body', 'glow']) {
    if (!model[layer]) continue;
    const { attributes } = model[layer], { position, color, aMat } = attributes, corner = (i) => new Vector3(...cornerOf(attributes, i, pose)).applyMatrix4(place).toArray();
    for (let i = 0; i < position.count; i += 3) {
      const t = [corner(i), corner(i + 1), corner(i + 2)];
      out.push({ t, e1: sub(t[1], t[0]), e2: sub(t[2], t[0]), light: layer === 'glow' ? color.getX(i) + color.getY(i) + color.getZ(i) : 0, weight: aMat ? (aMat.getW(i) + aMat.getW(i + 1) + aMat.getW(i + 2)) / 3 : 0 });
    }
  }
  return out;
}

/** The triangle that a ray from o along d meets first, and how far along (times d): {q, at}, or null. */
export function firstMet(triangles, o, d) {
  let best = Infinity, met = null;
  for (const q of triangles) {
    const h = cross(d, q.e2), a = dot(q.e1, h);
    if (Math.abs(a) < 1e-9) continue;
    const s = sub(o, q.t[0]), u = dot(s, h) / a, k = cross(s, q.e1), v = dot(d, k) / a;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const at = dot(q.e2, k) / a;
    if (at > 1e-3 && at < best) { best = at; met = q; }
  }
  return met && { q: met, at: best };
}

export const middleOf = ({ t }) => [0, 1, 2].map((n) => (t[0][n] + t[1][n] + t[2][n]) / 3);
/** The unit vector from a to b. */
export function toward(a, b) {
  const v = sub(b, a), l = Math.hypot(...v);
  return v.map((n) => n / l);
}

const LEVEL = { height: { x0: 0, y0: 0, cell: 1, cols: 2, rows: 2, data: [0, 0, 0, 0] } };
/** One at the origin on level ground, that has done `held` s of what `more` says (state, vx, vy, ...). */
export function standing(type, more = {}, held = 3) {
  const e = { type, id: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, facing: 0, state: 'move', st: 0, stT: 0, stun: 0, slabs: 0, bare: 0, walked: true, scutes: null, ...more };
  e.stance = newStance(e.id, e.state);
  const { height } = modelOf(type, e.id % bodiesOf(type));
  for (let t = 0; t < held; t += 1 / 60) stepStance(e.stance, e, LEVEL, 1 / 60, t, height);
  return e;
}
