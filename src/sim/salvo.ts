import type { StrikeDef, Aimed, SalvoDef, JetDef, PackedDef, Pair } from './types.ts';
import type { Point } from '../core/math.ts';
import type { Rng } from '../core/rng.ts';
// Where and when every impact of a salvo strike comes down, and the ways of the planes that drop it: the plan that the simulation, the pictures, the sound
// and the cards share. In terms of config/combat/strikes.ts: `passes`, or the waves of a `formation`, go over the place one after another, and every plane of each drops `count` rounds.
import { GOLDEN, TAU } from '../core/math.ts';

const ALONE = { waves: [[0]], gap: 0, lag: 0 };

const formationOf = (def: StrikeDef) => def.formation ?? ALONE;
const passCount = (def: StrikeDef) => def.formation?.waves.length ?? def.passes?.n ?? 1;
const passPeriod = (def: SalvoDef) => def.formation?.follow ?? def.count * def.interval + (def.passes?.gap ?? 0);
/** The planes of a pass, from the middle outward: how many gaps to the right of the middle each flies. */
function planesOf(def: StrikeDef, pass: number) {
  const { waves } = formationOf(def);
  return waves[pass % waves.length];
}
const perPass = (def: SalvoDef, pass: number) => def.count * planesOf(def, pass).length;
const steps = (def: SalvoDef) => Math.max(1, def.count - 1); // between the first round of a plane and its last

/** How many s behind the first rank a plane flies that is so many gaps from the middle. */
const lagOf = (def: StrikeDef, offset: number) => Math.floor(Math.abs(offset)) * formationOf(def).lag;

// These fields distinguish the three delivery patterns in STRIKES, including upgraded definitions.
export const isSalvo = (def: StrikeDef): def is SalvoDef => !!def.count;
export const isJet = (def: StrikeDef): def is JetDef => !!def.jet;
export const isPacked = (def: StrikeDef): def is PackedDef => !!def.split;

/** Impacts of a salvo over all its passes; 0 for other strikes. */
export function salvoCount(def: StrikeDef) {
  let total = 0;
  if (isSalvo(def)) for (let pass = 0; pass < passCount(def); pass++) total += perPass(def, pass);
  return total;
}

/** Locate a round within its pass and plane, including the offset from the centre of the formation. */
function roundOf(def: SalvoDef, roundIndex: number) {
  let pass = 0, inPass = roundIndex;
  const lastPass = passCount(def) - 1;
  for (; pass < lastPass; pass++) {
    const rounds = perPass(def, pass);
    if (inPass < rounds) break;
    inPass -= rounds;
  }
  const planes = planesOf(def, pass);
  return { pass, inPass, inPlane: Math.floor(inPass / planes.length), offset: planes[inPass % planes.length] };
}

/** How many gaps to the right of the middle the plane flies that drops round n. */
export const offsetOf = (def: SalvoDef, roundIndex: number) => roundOf(def, roundIndex).offset;

/** Carriers of a pass whose rounds come packed (`split`). */
const carriersOf = (def: PackedDef) => Math.max(1, Math.round(def.count / def.split.n));
/** The first round of carrier k of a pass. */
const firstOf = (def: PackedDef, carrierIndex: number) => Math.ceil((carrierIndex * def.count) / carriersOf(def));
/** The carrier that round m of a pass is in. */
const carrierOf = (def: PackedDef, inPass: number) => Math.floor((inPass * carriersOf(def)) / def.count);

/** When round m of a pass lands that comes packed, in seconds after its first: close together, one carrier evenly after the other. */
function inPack(def: PackedDef, inPass: number) {
  const carrierIndex = carrierOf(def, inPass), every = (def.count * def.interval) / carriersOf(def);
  return carrierIndex * every + (inPass - firstOf(def, carrierIndex)) * Math.min(def.split.gap, every / (def.split.n + 1));
}

/** Seconds from the first impact of a salvo to its nth. */
export function landsAt(def: SalvoDef, roundIndex: number) {
  const { pass, inPass, inPlane, offset } = roundOf(def, roundIndex);
  return pass * passPeriod(def) + (isPacked(def) ? inPack(def, inPass) : inPlane * def.interval + lagOf(def, offset));
}

/** Of a round that comes packed: the number of the first in its carrier. */
export function packedWith(def: PackedDef, roundIndex: number) {
  const inPass = roundIndex % def.count;
  return roundIndex - inPass + firstOf(def, carrierOf(def, inPass));
}

/** Seconds from the first impact of a salvo until the carrier of round n opens. */
export const opensAt = (def: PackedDef, roundIndex: number) => landsAt(def, packedWith(def, roundIndex)) - def.split.fall;

/** Seconds from the first impact of a salvo to its last. */
export const salvoSpan = (def: SalvoDef) => landsAt(def, salvoCount(def) - 1);

/** When each pass of a salvo begins, in seconds after the first. */
export const passStarts = (def: SalvoDef) => Array.from({ length: passCount(def) }, (_, pass) => pass * passPeriod(def));

function maxOffset(waves: number[][]) {
  let farthest = 0;
  for (const wave of waves) for (const offset of wave) farthest = Math.max(farthest, Math.abs(offset));
  return farthest;
}

/** How far to either side of its middle the lane of a strike with planes hurts. */
export function laneHalf(def: SalvoDef) {
  const { waves, gap } = formationOf(def);
  return maxOffset(waves) * gap + (def.width ?? 0) / 2 + def.splash;
}

/** Speed over the ground of the planes that drop a salvo along their lane. */
export const passSpeed = (def: JetDef) => def.length / steps(def) / def.interval;

/** Time on the straight run before the first impact, already included in the beacon countdown. */
export const jetLead = (def: JetDef) => def.jet.lead / passSpeed(def);
export const jetApproach = (def: JetDef, flight = 0) => flight + def.delay - jetLead(def);

/** The way of the planes' middle over a beacon, the same on every pass: { x0, y0, x1, y1, dur, lead (s before its first impact) }. */
export function jetRun({ x, y, dirX, dirY }: Aimed, def: JetDef) {
  const speed = passSpeed(def), { lead, past } = def.jet, on = def.length + past;
  return { x0: x - dirX * lead, y0: y - dirY * lead, x1: x + dirX * on, y1: y + dirY * on, dur: (lead + on) / speed, lead: lead / speed };
}

/** The ways of the planes of pass `pass`, one over each row beside `run`, the way of their middle; each with `offset`: how many gaps to the right of it, `after`: s it flies behind the first. */
export function rowRuns(def: StrikeDef, run: ReturnType<typeof jetRun>, pass: number) {
  const { gap } = formationOf(def), dx = run.x1 - run.x0, dy = run.y1 - run.y0, length = Math.hypot(dx, dy) || 1;
  return planesOf(def, pass).map((offset) => {
    const ox = (-dy * offset * gap) / length, oy = (dx * offset * gap) / length;
    return { ...run, x0: run.x0 + ox, y0: run.y0 + oy, x1: run.x1 + ox, y1: run.y1 + oy, offset, after: lagOf(def, offset) };
  });
}

const inLane = ({ x, y, dirX, dirY }: Aimed, along: number, side: number): Pair => [x + dirX * along - dirY * side, y + dirY * along + dirX * side];
/** The place at shares `out` (of the area, from the middle) and `turn` (0..1) of the circle around a beacon. */
const inCircle = ({ x, y }: Point, spread: number, out: number, turn: number): Pair => {
  const radius = Math.sqrt(Math.max(0, out)) * spread, angle = turn * TAU;
  return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
};

/** Places 0..n-1 around the middle, every other one first, so that neighbours do not come one after the other. */
const byTurns = (places: number) => [...Array(places).keys()].sort((left, right) => (left % 2) - (right % 2) || left - right);

/**
 * The rounds of the carriers, each with the spot its carrier opens over. Every pass covers the whole area evenly by itself: its rounds are spread over it first and then
 * shared out, those in the middle to the first carrier, the rest by their bearing to the others, each of which opens over the middle of its own.
 */
function planPacked(rng: Rng, beacon: Aimed, def: PackedDef) {
  const count = def.count, stray = def.stray, carriers = carriersOf(def), sizes = Array.from({ length: carriers }, (_, carrierIndex) => firstOf(def, carrierIndex + 1) - firstOf(def, carrierIndex));
  const turns = byTurns(carriers - 1), bearing = ([x, y]: readonly number[]) => Math.atan2(y - beacon.y, x - beacon.x);
  return Array.from({ length: passCount(def) }, () => {
    const first = rng.next();
    const spots = Array.from({ length: count }, (_, inPlane) => inCircle(beacon, def.spread, (inPlane + 0.5 + (rng.next() - 0.5) * stray) / count, (first + inPlane * GOLDEN) % 1));
    const around = spots.splice(sizes[0]).sort((left, right) => bearing(left) - bearing(right)), loads = [spots];
    for (const place of turns.keys()) {
      const carrierIndex = turns.indexOf(place) + 1; // the carrier over that place around the middle
      loads[carrierIndex] = around.splice(0, sizes[carrierIndex]);
    }
    return loads.flatMap((load) => {
      const middle = [0, 1].map((axis) => load.reduce((sum, spot) => sum + spot[axis], 0) / load.length);
      return load.map((spot) => [...spot, ...middle]);
    });
  }).flat();
}

/** Where every round of a salvo will land, [x, y] each, and of those that come packed also the spot their carrier opens over: [x, y, ox, oy]. Known before the first is fired, so that all can be seen falling. */
export function planSalvo(rng: Rng, beacon: Aimed, def: SalvoDef) {
  if (isPacked(def)) return planPacked(rng, beacon, def);
  const { width = 0, stray } = def, { gap } = formationOf(def);
  let first = 0;
  return Array.from({ length: salvoCount(def) }, (_, roundIndex) => {
    if (!isJet(def) && stray === undefined) return inCircle(beacon, def.spread, rng.next(), rng.next()); // anywhere
    const { inPass, inPlane, offset } = roundOf(def, roundIndex);
    if (!inPass) first = rng.next(); // each pass covers the place in an order of its own
    const out = (inPlane + (rng.next() - 0.5) * (stray ?? 0)) / steps(def), across = (first + inPlane * GOLDEN) % 1;
    return isJet(def)
      ? inLane(beacon, out * def.length, offset * gap + (across - 0.5) * width)
      : inCircle(beacon, def.spread, out, across);
  });
}
