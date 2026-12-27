// Where and when every impact of a salvo strike comes down, and the ways of the planes that drop it: the plan that the simulation, the pictures, the sound
// and the cards share. In terms of config/strikes.js: `passes` go over the place one after another, on each a plane for every one of its `rows` drops `count` rounds.
import { TAU } from '../core/math.js';

const ONCE = { n: 1, gap: 0 }, ONE = { n: 1, gap: 0, lag: 0 };
const GOLDEN = 0.618034; // steps of this share of a width or a turn never fall on the same place and leave no wide gap

const passesOf = (def) => def.passes ?? ONCE;
const rowsOf = (def) => def.rows ?? ONE;
const perPass = (def) => def.count * rowsOf(def).n;
const passPeriod = (def) => def.count * def.interval + passesOf(def).gap;
const steps = (def) => Math.max(1, def.count - 1); // between the first round of a plane and its last

/** Plane k of a pass, counted from the middle outward to either side: how many ranks out it flies, and how far to the right of the middle (units). */
const rankOf = (rows, k) => (k + (rows.n % 2)) >> 1;
const sideOf = (rows, k) => (k % 2 ? 1 : -1) * (rankOf(rows, k) + (rows.n % 2 ? 0 : 0.5)) * rows.gap;

/** Impacts of a salvo over all its passes; 0 for other strikes. */
export const salvoCount = (def) => (def.count ? perPass(def) * passesOf(def).n : 0);

/** Carriers of a pass whose rounds come packed (`split`). */
const carriersOf = (def) => Math.max(1, Math.round(def.count / def.split.n));
/** The first round of carrier k of a pass. */
const firstOf = (def, k) => Math.ceil((k * def.count) / carriersOf(def));
/** The carrier that round m of a pass is in. */
const carrierOf = (def, m) => Math.floor((m * carriersOf(def)) / def.count);

/** When round m of a pass lands, in seconds after its first: packed ones close together, one carrier evenly after the other. */
function inPass(def, m) {
  const rows = rowsOf(def);
  if (!def.split) return Math.floor(m / rows.n) * def.interval + rankOf(rows, m % rows.n) * rows.lag;
  const k = carrierOf(def, m), every = (def.count * def.interval) / carriersOf(def);
  return k * every + (m - firstOf(def, k)) * Math.min(def.split.gap, every / (def.split.n + 1));
}

/** Seconds from the first impact of a salvo to its nth. */
export function landsAt(def, n) {
  const per = perPass(def);
  return Math.floor(n / per) * passPeriod(def) + inPass(def, n % per);
}

/** Of a round that comes packed: the number of the first in its carrier. */
export function packedWith(def, n) {
  const m = n % def.count;
  return n - m + firstOf(def, carrierOf(def, m));
}

/** Seconds from the first impact of a salvo until the carrier of round n opens. */
export const opensAt = (def, n) => landsAt(def, packedWith(def, n)) - def.split.fall;

/** Seconds from the first impact of a salvo to its last. */
export const salvoSpan = (def) => landsAt(def, salvoCount(def) - 1);

/** When each pass of a salvo begins, in seconds after the first. */
export const passStarts = (def) => Array.from({ length: passesOf(def).n }, (_, i) => i * passPeriod(def));

/** How far to either side of its middle the lane of a strike with planes hurts. */
export function laneHalf(def) {
  const { n, gap } = rowsOf(def);
  return ((n - 1) * gap + (def.width ?? 0)) / 2 + def.splash;
}

/** Speed over the ground of the planes that drop a salvo along their lane. */
export const passSpeed = (def) => def.length / steps(def) / def.interval;

/** The way of the planes' middle over a beacon, the same on every pass: { x0, y0, x1, y1, dur, lead (s before its first impact) }. */
export function jetRun({ x, y, dirX, dirY }, def) {
  const speed = passSpeed(def), { lead, past } = def.jet, on = def.length + past;
  return { x0: x - dirX * lead, y0: y - dirY * lead, x1: x + dirX * on, y1: y + dirY * on, dur: (lead + on) / speed, lead: lead / speed };
}

/** The ways of the planes of a pass, one over each row beside `run`, the way of their middle; each with `side`: how far to the right of it, `after`: s it flies behind the first. */
export function rowRuns(def, run) {
  const rows = rowsOf(def), dx = run.x1 - run.x0, dy = run.y1 - run.y0, length = Math.hypot(dx, dy) || 1;
  return Array.from({ length: rows.n }, (_, k) => {
    const side = sideOf(rows, k), ox = (-dy * side) / length, oy = (dx * side) / length;
    return { ...run, x0: run.x0 + ox, y0: run.y0 + oy, x1: run.x1 + ox, y1: run.y1 + oy, side, after: rankOf(rows, k) * rows.lag };
  });
}

const inLane = ({ x, y, dirX, dirY }, along, side) => [x + dirX * along - dirY * side, y + dirY * along + dirX * side];
/** The place at shares `out` (of the area, from the middle) and `turn` (0..1) of the circle around a beacon. */
const inCircle = ({ x, y }, { spread }, out, turn) => {
  const r = Math.sqrt(Math.max(0, out)) * spread, a = turn * TAU;
  return [x + Math.cos(a) * r, y + Math.sin(a) * r];
};

/** Places 0..n-1 around the middle, every other one first, so that neighbours do not come one after the other. */
const byTurns = (n) => [...Array(n).keys()].sort((a, b) => (a % 2) - (b % 2) || a - b);

/**
 * The rounds of the carriers, each with the spot its carrier opens over. Every pass covers the whole area evenly by itself: its rounds are spread over it first and then
 * shared out, those in the middle to the first carrier, the rest by their bearing to the others, each of which opens over the middle of its own.
 */
function planPacked(rng, b, def) {
  const { count, stray } = def, carriers = carriersOf(def), sizes = Array.from({ length: carriers }, (_, k) => firstOf(def, k + 1) - firstOf(def, k));
  const turns = byTurns(carriers - 1), bearing = ([x, y]) => Math.atan2(y - b.y, x - b.x);
  return Array.from({ length: passesOf(def).n }, () => {
    const first = rng.next();
    const spots = Array.from({ length: count }, (_, i) => inCircle(b, def, (i + 0.5 + (rng.next() - 0.5) * stray) / count, (first + i * GOLDEN) % 1));
    const around = spots.splice(sizes[0]).sort((p, q) => bearing(p) - bearing(q)), loads = [spots];
    for (const place of turns.keys()) {
      const k = turns.indexOf(place) + 1; // the carrier over that place around the middle
      loads[k] = around.splice(0, sizes[k]);
    }
    return loads.flatMap((load) => {
      const middle = [0, 1].map((axis) => load.reduce((sum, spot) => sum + spot[axis], 0) / load.length);
      return load.map((spot) => [...spot, ...middle]);
    });
  }).flat();
}

/** Where every round of a salvo will land, [x, y] each, and of those that come packed also the spot their carrier opens over: [x, y, ox, oy]. Known before the first is fired, so that all can be seen falling. */
export function planSalvo(rng, b, def) {
  if (def.split) return planPacked(rng, b, def);
  const { jet, length, width = 0, stray } = def, rows = rowsOf(def), per = perPass(def);
  let first = 0;
  return Array.from({ length: salvoCount(def) }, (_, n) => {
    if (!jet && stray === undefined) return inCircle(b, def, rng.next(), rng.next()); // anywhere
    const m = n % per, i = Math.floor(m / rows.n);
    if (!m) first = rng.next(); // each pass covers the place in an order of its own
    const out = (i + (rng.next() - 0.5) * (stray ?? 0)) / steps(def), across = (first + i * GOLDEN) % 1;
    return jet ? inLane(b, out * length, sideOf(rows, m % rows.n) + (across - 0.5) * width) : inCircle(b, def, out, across);
  });
}
