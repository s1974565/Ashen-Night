// Where and when every impact of a salvo strike comes down, and the ways of the planes that drop it: the plan that the simulation, the pictures, the sound
// and the cards share. In terms of config/strikes.js: `passes`, or the waves of a `formation`, go over the place one after another, and every plane of each drops `count` rounds.
import { GOLDEN, TAU } from '../core/math.js';

const ALONE = { waves: [[0]], gap: 0, lag: 0 };

const formationOf = (def) => def.formation ?? ALONE;
const passCount = (def) => def.formation?.waves.length ?? def.passes?.n ?? 1;
const passPeriod = (def) => def.formation?.follow ?? def.count * def.interval + (def.passes?.gap ?? 0);
/** The planes of a pass, from the middle outward: how many gaps to the right of the middle each flies. */
const planesOf = (def, pass) => { const { waves } = formationOf(def); return waves[pass % waves.length]; };
const perPass = (def, pass) => def.count * planesOf(def, pass).length;
const steps = (def) => Math.max(1, def.count - 1); // between the first round of a plane and its last

/** How many s behind the first rank a plane flies that is so many gaps from the middle. */
const lagOf = (def, offset) => Math.floor(Math.abs(offset)) * formationOf(def).lag;

/** Impacts of a salvo over all its passes; 0 for other strikes. */
export function salvoCount(def) {
  let n = 0;
  if (def.count) for (let pass = 0; pass < passCount(def); pass++) n += perPass(def, pass);
  return n;
}

/** Round n of a salvo: {pass, m: which of that pass, i: which of its plane, offset: of its plane, in gaps to the right of the middle}. */
function roundOf(def, n) {
  let pass = 0, m = n;
  for (; pass < passCount(def) - 1 && m >= perPass(def, pass); pass++) m -= perPass(def, pass);
  const planes = planesOf(def, pass);
  return { pass, m, i: Math.floor(m / planes.length), offset: planes[m % planes.length] };
}

/** How many gaps to the right of the middle the plane flies that drops round n. */
export const offsetOf = (def, n) => roundOf(def, n).offset;

/** Carriers of a pass whose rounds come packed (`split`). */
const carriersOf = (def) => Math.max(1, Math.round(def.count / def.split.n));
/** The first round of carrier k of a pass. */
const firstOf = (def, k) => Math.ceil((k * def.count) / carriersOf(def));
/** The carrier that round m of a pass is in. */
const carrierOf = (def, m) => Math.floor((m * carriersOf(def)) / def.count);

/** When round m of a pass lands that comes packed, in seconds after its first: close together, one carrier evenly after the other. */
function inPack(def, m) {
  const k = carrierOf(def, m), every = (def.count * def.interval) / carriersOf(def);
  return k * every + (m - firstOf(def, k)) * Math.min(def.split.gap, every / (def.split.n + 1));
}

/** Seconds from the first impact of a salvo to its nth. */
export function landsAt(def, n) {
  const { pass, m, i, offset } = roundOf(def, n);
  return pass * passPeriod(def) + (def.split ? inPack(def, m) : i * def.interval + lagOf(def, offset));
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
export const passStarts = (def) => Array.from({ length: passCount(def) }, (_, i) => i * passPeriod(def));

/** How far to either side of its middle the lane of a strike with planes hurts. */
export function laneHalf(def) {
  const { waves, gap } = formationOf(def);
  return Math.max(...waves.flat().map(Math.abs)) * gap + (def.width ?? 0) / 2 + def.splash;
}

/** Speed over the ground of the planes that drop a salvo along their lane. */
export const passSpeed = (def) => def.length / steps(def) / def.interval;

/** The way of the planes' middle over a beacon, the same on every pass: { x0, y0, x1, y1, dur, lead (s before its first impact) }. */
export function jetRun({ x, y, dirX, dirY }, def) {
  const speed = passSpeed(def), { lead, past } = def.jet, on = def.length + past;
  return { x0: x - dirX * lead, y0: y - dirY * lead, x1: x + dirX * on, y1: y + dirY * on, dur: (lead + on) / speed, lead: lead / speed };
}

/** The ways of the planes of pass `pass`, one over each row beside `run`, the way of their middle; each with `offset`: how many gaps to the right of it, `after`: s it flies behind the first. */
export function rowRuns(def, run, pass) {
  const { gap } = formationOf(def), dx = run.x1 - run.x0, dy = run.y1 - run.y0, length = Math.hypot(dx, dy) || 1;
  return planesOf(def, pass).map((offset) => {
    const ox = (-dy * offset * gap) / length, oy = (dx * offset * gap) / length;
    return { ...run, x0: run.x0 + ox, y0: run.y0 + oy, x1: run.x1 + ox, y1: run.y1 + oy, offset, after: lagOf(def, offset) };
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
  return Array.from({ length: passCount(def) }, () => {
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
  const { jet, length, width = 0, stray } = def, { gap } = formationOf(def);
  let first = 0;
  return Array.from({ length: salvoCount(def) }, (_, n) => {
    if (!jet && stray === undefined) return inCircle(b, def, rng.next(), rng.next()); // anywhere
    const { m, i, offset } = roundOf(def, n);
    if (!m) first = rng.next(); // each pass covers the place in an order of its own
    const out = (i + (rng.next() - 0.5) * (stray ?? 0)) / steps(def), across = (first + i * GOLDEN) % 1;
    return jet ? inLane(b, out * length, offset * gap + (across - 0.5) * width) : inCircle(b, def, out, across);
  });
}
