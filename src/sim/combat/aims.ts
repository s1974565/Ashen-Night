import type { Pair, EnemyType, Stance, Enemy } from '../types.ts';
// Where to aim at the large machines that are met by their shape (shapes.ts): looked for once a type, with shots at one that stands there with its mouth shut.
import { ENEMIES, VISUALS } from '../../config/index.ts';
import { TAU, lerp } from '../../core/math.ts';
import { runNow } from '../../core/tasks.ts';
import { buildFigures, figureOf, isShaped } from '../../models/figure.ts';
import { meetShape } from './shapes.ts';

const aims = new Map<string, Aims>(), SIDES = 16, OFF = 8; // looked at from so many sides, OFF × its radius away
const LEVELS = 24, ALONG = [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45], SLOPES = [0, 0.6, -0.3]; // on so many levels of the height, so far ahead of the middle (× its radius) and on so many slopes
const HIGH = 0.7; // from this share of its height on is its upper part
type Aim = { ahead: number; right?: number; up: number; worth?: number };
type Aims = { body: Aim; high: Aim; weak: Aim; sides?: Aim[] };
const BELT = {
  off: [-0.6, 0.6], up: [0.1, 0.9], wide: 13, high: 7, slopes: [0.1, 0.35, 0.6]
} as const; // on the near side of a giant's belt: so far beside its middle (× its half length or width), between these shares of the height it has with the mouth shut; so many places, from below

/** One of this type at the origin that stands still and looks ahead. */
function modelOf(type: EnemyType) {
  const { radius, height } = ENEMIES[type], sx = radius * VISUALS.enemies[type].scale, sy = height / figureOf(type).height;
  return { type, id: 0, facing: 0, slabs: 0, stance: { act: 'attack', atk: 0, open: 0, sag: 0, phase: 0, amp: 0, age: 0, pitch: 0, roll: 0, sx, sy, over: 0 } as Stance };
}

/** Step generator: where to aim at a machine of this type whoever looks: `body`, where there is the most of its shape to be met from all sides, and `weak`, the same of what is weak on it (each stands for the other where there is none, or too little of it), `high`: the same as body in its upper part, for a shot over what hides the rest: {up, ahead} (from the middle of its foot, model units). */
function* fromAnywhere(type: EnemyType) {
  const { radius, height } = ENEMIES[type], figure = figureOf(type), away = radius * OFF, model = modelOf(type), found: Record<string, Aim | null> = { body: null, weak: null, high: null };
  for (const ahead of ALONG) {
    const seen = { body: new Array(LEVELS + 1).fill(0), weak: new Array(LEVELS + 1).fill(0) };
    for (let level = 1; level < LEVELS; level++) for (let acrossIndex = 0; acrossIndex < SIDES; acrossIndex++) for (const slope of SLOPES) {
      const angle = ((acrossIndex + 0.5) / SIDES) * TAU, cosine = Math.cos(angle), sine = Math.sin(angle), met = meetShape(
        model, -cosine * away - ahead * radius, -sine * away, -cosine, -sine,
        (level / LEVELS) * height - slope * away, slope, away
      );
      if (met) seen[met.part === 'weak' ? 'weak' : 'body'][level]++; // beyond that there is no more than an edge of it
    }
    for (const kind of ['body', 'weak'] as const) for (let level = 1; level < LEVELS; level++) {
      const count = seen[kind][level], worth = (count + (seen[kind][level - 1] + seen[kind][level + 1]) / 2) / SLOPES.length - Math.abs(level / LEVELS - 0.5) - Math.abs(ahead); // a round a little too high or too low meets it as well
      const keep = (as: string) => { if (count && worth > (found[as]?.worth ?? -Infinity)) found[as] = { worth, up: (level / LEVELS) * figure.height, ahead: (ahead * radius) / model.stance.sx }; };
      keep(kind);
      if (level >= HIGH * LEVELS) keep('high');
    }
    yield;
  }
  const solid = found.body?.worth! >= SIDES || !found.weak; // of some there is hardly anything but what is weak
  return { body: solid ? found.body : found.weak, weak: found.weak ?? found.body, high: found.high ?? found.body };
}

/** Step generator: where the most of the narrow belt of a giant shows between its legs, by the side one looks from: SIDES of {ahead, right, up} on that side of its trunk, from the front round to its right. */
function* fromEachSide(type: EnemyType, shut: Pair) {
  const { height } = figureOf(type), { belt: [long, broad] } = VISUALS.giants[type], model = modelOf(type), { sx, sy } = model.stance, away = ENEMIES[type].radius * OFF, out = [];
  for (let side = 0; side < SIDES; side++) {
    const angle = (side / SIDES) * TAU, cosine = Math.cos(angle), sine = Math.sin(angle), near = Math.hypot(long * cosine, broad * sine), across = Math.hypot(long * sine, broad * cosine), hits = [];
    const spot = (acrossIndex: number, heightIndex: number) => { const off = lerp(...BELT.off, acrossIndex / (BELT.wide - 1)) * across; return {
      ahead: cosine * near - sine * off, right: sine * near + cosine * off,
      up: lerp(...shut, lerp(...BELT.up, heightIndex / (BELT.high - 1))) * height
    }; };
    for (let acrossIndex = 0; acrossIndex < BELT.wide; acrossIndex++) for (let heightIndex = 0; heightIndex < BELT.high; heightIndex++) {
      const { ahead, right, up } = spot(acrossIndex, heightIndex);
      hits.push(BELT.slopes.filter((slope) => meetShape(
        model, -cosine * away - ahead * sx, -sine * away - right * sx, -cosine, -sine, up * sy - slope * away,
        slope, 2 * away
      )?.part === 'weak').length);
    }
    let most = -Infinity, best = null;
    for (let acrossIndex = 0; acrossIndex < BELT.wide; acrossIndex++) for (let heightIndex = 0; heightIndex < BELT.high; heightIndex++) {
      let count = -Math.abs(acrossIndex / (BELT.wide - 1) - 0.5) * 4; // rather in the middle than beside it
      for (let column = Math.max(0, acrossIndex - 2); column <= Math.min(BELT.wide - 1, acrossIndex + 2); column++) for (let row = Math.max(0, heightIndex - 2); row <= Math.min(BELT.high - 1, heightIndex + 2); row++) count += hits[column * BELT.high + row] / (1 + Math.abs(column - acrossIndex) + Math.abs(row - heightIndex));
      if (count > most) [most, best] = [count, spot(acrossIndex, heightIndex)];
    }
    out.push(best!);
    yield;
  }
  return out;
}

function* findAims(type: EnemyType) {
  const found = (yield* fromAnywhere(type)) as Aims;
  const shut = ENEMIES[type].weak?.shut;
  if (shut) found.sides = yield* fromEachSide(type, shut);
  aims.set(type, found);
  return found;
}

/** Where to aim at the `spot` ('weak', 'body' or 'high') of e, for one at (x, y) if that is known: {ahead, up, right?} in model units. */
export function aimAt(enemy: Enemy, spot: 'body' | 'high' | 'weak', worldX?: number, worldY?: number) {
  const { [spot]: whole, sides } = aims.get(enemy.type) ?? runNow(findAims(enemy.type));
  if (spot !== 'weak' || !sides || worldX === undefined || worldY === undefined) return whole;
  return sides[(Math.round(((Math.atan2(worldY - enemy.y, worldX - enemy.x) - enemy.facing) / TAU) * SIDES) % SIDES + SIDES) % SIDES];
}

/** Step generator: every shape a battle can need and where to aim at it, so that nothing has to wait for one in the middle of it. */
export function* buildShapes() {
  yield* buildFigures();
  for (const type in ENEMIES) if (isShaped(ENEMIES[type]) && !aims.has(type)) yield* findAims(type);
}
