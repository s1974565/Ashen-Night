// Where to aim at the large machines that are met by their shape (shapes.js): looked for once a type, with shots at one that stands there with its mouth shut.
import { ENEMIES, VISUALS } from '../../config/index.js';
import { TAU, lerp } from '../../core/math.js';
import { runNow } from '../../core/tasks.js';
import { buildFigures, figureOf, isShaped } from '../../models/figure.js';
import { meetShape } from './shapes.js';

const aims = new Map(), SIDES = 16, OFF = 8; // looked at from so many sides, OFF × its radius away
const LEVELS = 24, ALONG = [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45], SLOPES = [0, 0.6, -0.3]; // on so many levels of the height, so far ahead of the middle (× its radius) and on so many slopes
const HIGH = 0.7; // from this share of its height on is its upper part
const BELT = { off: [-0.6, 0.6], up: [0.1, 0.9], wide: 13, high: 7, slopes: [0.1, 0.35, 0.6] }; // on the near side of a giant's belt: so far beside its middle (× its half length or width), between these shares of the height it has with the mouth shut; so many places, from below

/** One of this type at the origin that stands still and looks ahead. */
function modelOf(type) {
  const { radius, height } = ENEMIES[type], sx = radius * VISUALS.enemies[type].scale, sy = height / figureOf(type).height;
  return { type, id: 0, facing: 0, slabs: 0, stance: { act: 'attack', atk: 0, open: 0, sag: 0, phase: 0, amp: 0, age: 0, pitch: 0, roll: 0, sx, sy, over: 0 } };
}

/** Step generator: where to aim at a machine of this type whoever looks: `body`, where there is the most of its shape to be met from all sides, and `weak`, the same of what is weak on it (each stands for the other where there is none, or too little of it), `high`: the same as body in its upper part, for a shot over what hides the rest: {up, ahead} (from the middle of its foot, model units). */
function* fromAnywhere(type) {
  const { radius, height } = ENEMIES[type], figure = figureOf(type), away = radius * OFF, e = modelOf(type), found = { body: null, weak: null, high: null };
  for (const ahead of ALONG) {
    const seen = { body: new Array(LEVELS + 1).fill(0), weak: new Array(LEVELS + 1).fill(0) };
    for (let level = 1; level < LEVELS; level++) for (let i = 0; i < SIDES; i++) for (const slope of SLOPES) {
      const a = ((i + 0.5) / SIDES) * TAU, x = Math.cos(a), y = Math.sin(a), met = meetShape(e, -x * away - ahead * radius, -y * away, -x, -y, (level / LEVELS) * height - slope * away, slope, away);
      if (met) seen[met.part === 'weak' ? 'weak' : 'body'][level]++; // beyond that there is no more than an edge of it
    }
    for (const kind of ['body', 'weak']) for (let level = 1; level < LEVELS; level++) {
      const n = seen[kind][level], worth = (n + (seen[kind][level - 1] + seen[kind][level + 1]) / 2) / SLOPES.length - Math.abs(level / LEVELS - 0.5) - Math.abs(ahead); // a round a little too high or too low meets it as well
      const keep = (as) => { if (n && worth > (found[as]?.worth ?? -Infinity)) found[as] = { worth, up: (level / LEVELS) * figure.height, ahead: (ahead * radius) / e.stance.sx }; };
      keep(kind);
      if (level >= HIGH * LEVELS) keep('high');
    }
    yield;
  }
  const solid = found.body?.worth >= SIDES || !found.weak; // of some there is hardly anything but what is weak
  return { body: solid ? found.body : found.weak, weak: found.weak ?? found.body, high: found.high ?? found.body };
}

/** Step generator: where the most of the narrow belt of a giant shows between its legs, by the side one looks from: SIDES of {ahead, right, up} on that side of its trunk, from the front round to its right. */
function* fromEachSide(type) {
  const { weak: { shut } } = ENEMIES[type], { height } = figureOf(type), { belt: [long, broad] } = VISUALS.giants[type], e = modelOf(type), { sx, sy } = e.stance, away = ENEMIES[type].radius * OFF, out = [];
  for (let side = 0; side < SIDES; side++) {
    const a = (side / SIDES) * TAU, c = Math.cos(a), s = Math.sin(a), near = Math.hypot(long * c, broad * s), across = Math.hypot(long * s, broad * c), hits = [];
    const spot = (i, j) => { const off = lerp(...BELT.off, i / (BELT.wide - 1)) * across; return { ahead: c * near - s * off, right: s * near + c * off, up: lerp(...shut, lerp(...BELT.up, j / (BELT.high - 1))) * height }; };
    for (let i = 0; i < BELT.wide; i++) for (let j = 0; j < BELT.high; j++) {
      const { ahead, right, up } = spot(i, j);
      hits.push(BELT.slopes.filter((slope) => meetShape(e, -c * away - ahead * sx, -s * away - right * sx, -c, -s, up * sy - slope * away, slope, 2 * away)?.part === 'weak').length);
    }
    let most = -Infinity, best = null;
    for (let i = 0; i < BELT.wide; i++) for (let j = 0; j < BELT.high; j++) {
      let n = -Math.abs(i / (BELT.wide - 1) - 0.5) * 4; // rather in the middle than beside it
      for (let k = Math.max(0, i - 2); k <= Math.min(BELT.wide - 1, i + 2); k++) for (let l = Math.max(0, j - 2); l <= Math.min(BELT.high - 1, j + 2); l++) n += hits[k * BELT.high + l] / (1 + Math.abs(k - i) + Math.abs(l - j));
      if (n > most) [most, best] = [n, spot(i, j)];
    }
    out.push(best);
    yield;
  }
  return out;
}

function* findAims(type) {
  const found = yield* fromAnywhere(type);
  if (ENEMIES[type].weak?.shut) found.sides = yield* fromEachSide(type);
  aims.set(type, found);
}

/** Where to aim at the `spot` ('weak', 'body' or 'high') of e, for one at (x, y) if that is known: {ahead, up, right?} in model units. */
export function aimAt(e, spot, x, y) {
  if (!aims.has(e.type)) runNow(findAims(e.type));
  const { [spot]: whole, sides } = aims.get(e.type);
  if (spot !== 'weak' || !sides || x === undefined) return whole;
  return sides[(Math.round(((Math.atan2(y - e.y, x - e.x) - e.facing) / TAU) * SIDES) % SIDES + SIDES) % SIDES];
}

/** Step generator: every shape a battle can need and where to aim at it, so that nothing has to wait for one in the middle of it. */
export function* buildShapes() {
  yield* buildFigures();
  for (const type in ENEMIES) if (isShaped(ENEMIES[type]) && !aims.has(type)) yield* findAims(type);
}
