// Where a strike is refused: on the places of a night on which none may fall (WARD), and where most of it would not get there (sim/places.js).
// The places: cores where people are at work or on their way out, behind an outer line that others hold. As long as that line stands, a strike that
// lies on them with more than a tenth of its ground, or covers a good part of one, is not flown, and a round of any other that would land in one comes down beside it. Once the swarm is through the line in numbers (`outerBroken`)
// the cores open, but for those that say they last. Over people anywhere else the caller is asked back first: a second throw confirms it, and sirens send them running.
//
// world.ward: {cores [{x, y, r | hw, hh, rot, live(world)?: whether anything is left there to be kept out of, lasts?: closed even after the line is broken, wary?: shut to all the ground that a strike hurts in full, not only to where its rounds are aimed, why: what it is, for the words of a refusal ('works' | 'plant' | 'station' | 'platform' | 'convoy' | 'homes')}], inside(x, y): behind the outer line?,
// limit (WARD.broken, or a night's own), event (outerBroken; stationBroken at the station), inNow (how many are behind the line), broken, brokenAt {x, y, t} | null, since (s that enough of them have been inside), within {x, y} | null (where those few are that have got in), look}, null on nights without. world.call.ask: {id, t, n (people)} while the question stands.
// Events: strikeDenied {id, x, y, share, why}, strikeAsk {id, x, y, n}, strikeOff {id}, strikeSirens {id, x, y, n}, strikeHitPeople {n}, strikeMissedPeople {}, outerBroken {x, y}.
import { ENEMIES, STRIKES, WARD as W } from '../config/index.js';
import { alongGate, behindGate, besideGate } from '../core/gate.js';
import { shapeDist } from '../core/geom.js';
import { GOLDEN, TAU } from '../core/math.js';
import { isDeadly, overGround, reaches } from './marks.js';
import { alarmPeople, peopleAt } from './people.js';
import { residentsWhere, warnResidents } from './residents.js';
import { barrier, lostShare, outOfReach } from './places.js';
import { squadsFull } from './squad/room.js';

/** Set up the rule for a night: cores, inside(x, y); where it differs, when the line counts as broken (as WARD.broken) and the event that says so. */
export const setupWard = (world, { cores, inside, limit = W.broken, event = 'outerBroken' }) => (world.ward = { cores, inside, limit: { ...W.broken, ...limit }, event, inNow: 0, broken: false, brokenAt: null, since: 0, look: 0, within: null, struck: 0, told: 0, over: null });

/** Is that core closed right now? */
const closed = (world, core) => (core.lasts || !world.ward.broken) && (core.live?.(world) ?? true);
const closedCores = (world) => world.ward?.cores.filter((c) => closed(world, c)) ?? [];

/** Does (x, y) lie in core c? */
const lies = (c, x, y) => shapeDist(c.x, c.y, Math.cos(c.rot ?? 0), Math.sin(c.rot ?? 0), c.hw, c.hh, c.r, x, y) < 0;

/** The share of a strike's ground that lies on closed cores. */
function shareOnCores(world, def, at, dirX, dirY, cores = closedCores(world)) {
  if (!cores.length) return 0;
  let n = 0;
  overGround(def, at, dirX, dirY, W.samples, (x, y) => { if (cores.some((c) => lies(c, x, y))) n++; });
  return n / W.samples;
}

/** The share of core c that a strike thrown at `at` lies on; of one that is `wary`, the share that it would hurt in full. */
function covered(c, def, at, dirX, dirY) {
  const more = (def.splash ?? 0) * ((c.wary ? def.fall?.full ?? 0 : 0) - 0.5);
  let n = 0;
  for (let i = 0; i < W.samples; i++) {
    const u = (i + 0.5) / W.samples, v = (i * GOLDEN) % 1, a = v * TAU, r = Math.sqrt(u) * c.r;
    const [x, y] = c.r ? [c.x + Math.cos(a) * r, c.y + Math.sin(a) * r] : besideGate(c, (u * 2 - 1) * c.hw, (v * 2 - 1) * c.hh);
    if (reaches(def, at, dirX, dirY, x, y, more)) n++;
  }
  return n / W.samples;
}

const NONE = { barred: false, share: 0, people: 0, why: null, lost: 0 };

/** What the core is that most of a barred strike lies on. */
function reasonOf(world, def, at, dirX, dirY, cores) {
  const lying = cores.map((c) => shareOnCores(world, def, at, dirX, dirY, [c]));
  return cores[lying.indexOf(Math.max(...lying))].why ?? 'works';
}

/** What speaks against strike `id` thrown there: {barred (it is not flown), share (of its ground on the cores), people (how many it would come down on: they are asked for), why (what lies there, if barred, 'roof' or 'land' where most of it would not get through that, 'full' where as many squads stand as may, 'tied' where it would from another place that the ship cannot go to now), lost (the share of it that a roof stops)}. */
export function judge(world, id, at, dirX, dirY) {
  if (STRIKES[id].kind === 'squad' && squadsFull(world)) return { ...NONE, barred: true, why: 'full' };
  const { share: lost, later } = lostShare(world, id, at, dirX, dirY);
  if (outOfReach(lost)) return { barred: true, share: lost, people: 0, why: outOfReach(later) ? barrier(world) : 'tied', lost };
  if (!world.ward || !isDeadly(id)) return lost ? { ...NONE, lost } : NONE;
  const def = world.arsenal[id], cores = closedCores(world), share = shareOnCores(world, def, at, dirX, dirY, cores);
  if (share > W.share || cores.some((c) => (share > 0 || c.wary) && covered(c, def, at, dirX, dirY) > W.cover)) return { barred: true, share, people: 0, why: reasonOf(world, def, at, dirX, dirY, cores), lost };
  const under = (x, y) => reaches(def, at, dirX, dirY, x, y, W.ask.clear) && !cores.some((c) => lies(c, x, y)), people = peopleAt(world, under) + residentsWhere(world, under);
  return { barred: false, share, people, why: null, lost };
}

/** The place where a round for (x, y) comes down: beside a closed core, if it would land in one. more: so much farther out the edge of each lies, for a beam that wide. */
export function spare(world, x, y, more = 0) {
  for (const shut of world.ward ? closedCores(world) : []) {
    const c = more ? { x: shut.x, y: shut.y, rot: shut.rot, ...(shut.r ? { r: shut.r + more } : { hw: shut.hw + more, hh: shut.hh + more }) } : shut;
    if (!lies(c, x, y)) continue;
    if (c.r) {
      const d = Math.hypot(x - c.x, y - c.y) || 1, far = (c.r + W.edge) / d;
      return d === 1 ? [c.x + c.r + W.edge, c.y] : [c.x + (x - c.x) * far, c.y + (y - c.y) * far];
    }
    const u = alongGate(c, x, y), v = behindGate(c, x, y), across = c.hh - Math.abs(v) <= c.hw - Math.abs(u);
    return besideGate(c, across ? u : Math.sign(u || 1) * (c.hw + W.edge), across ? Math.sign(v || 1) * (c.hh + W.edge) : v);
  }
  return [x, y];
}

/** All rounds of a salvo, [x, y, ...] each, kept out of the closed cores. */
export function spareAll(world, points) {
  if (world.ward) for (const p of points) [p[0], p[1]] = spare(world, p[0], p[1]);
  return points;
}

/** The armed strike is thrown at `at`: may it go? It is cancelled at no cost over a core, and asked back for once over people. */
export function mayThrow(world, id, at, dirX, dirY) {
  const { call, events } = world, { barred, share, people, why } = judge(world, id, at, dirX, dirY), { x, y } = at;
  if (barred) {
    call.ask = null;
    events.emit('strikeDenied', { id, x, y, share, why });
    return false;
  }
  if (!people) {
    call.ask = null;
    return true;
  }
  const { ask } = call;
  if (ask?.id !== id || world.time - ask.t > W.ask.time) {
    call.ask = { id, t: world.time, n: people };
    events.emit('strikeAsk', { id, x, y, n: people });
    return false;
  }
  if (world.time - ask.t < W.ask.least) return false;
  call.ask = null;
  world.ward.over = { id, struck: world.ward.struck, t: 0 };
  events.emit('strikeSirens', { id, x, y, n: people });
  const def = world.arsenal[id], half = def.jet ? (def.length ?? 0) / 2 : 0, mx = x + dirX * half, my = y + dirY * half;
  const heard = half ? half + W.ask.heard.lane : (def.spread ?? def.radius ?? 0) + W.ask.heard.spot, until = world.time + W.ask.run;
  alarmPeople(world, mx, my, heard, until);
  warnResidents(world, mx, my, heard, until);
  return true;
}

/** The question lapses, or the caller thinks better of it. */
export function dropAsk(world, said = false) {
  const { ask } = world.call;
  if (!ask) return;
  world.call.ask = null;
  if (said) world.events.emit('strikeOff', { id: ask.id });
}

const underWay = (world, id) => world.beacons.some((b) => b.id === id) || world.strikes.some((s) => s.id === id) || world.fields.some((f) => f.id === id);

/** What became of those it came down on. */
function report(world, w, dt) {
  if (w.struck > w.told && (w.wait = (w.wait ?? W.report) - dt) <= 0) {
    world.events.emit('strikeHitPeople', { n: w.struck - w.told });
    w.told = w.struck;
    w.wait = W.report;
  }
  if (!w.over || underWay(world, w.over.id)) return;
  if (w.struck === w.over.struck) world.events.emit('strikeMissedPeople', {});
  w.over = null;
}

/** How many of the swarm stand behind the outer line, a large one counting for more: {n, x, y (their middle)}. */
function intruders(world) {
  const { large } = world.ward.limit;
  let n = 0, x = 0, y = 0;
  for (const e of world.enemies) {
    const { flying, static: rooted, mass, radius } = ENEMIES[e.type];
    if (e.dead || flying || rooted || e.emerge > 0 || !world.ward.inside(e.x, e.y)) continue;
    const k = mass >= 5 || radius >= 34 ? large : 1;
    n += k;
    x += e.x * k;
    y += e.y * k;
  }
  return { n, x: x / Math.max(1, n), y: y / Math.max(1, n) };
}

export function updateWard(world, dt) {
  const w = world.ward;
  if (!w) return;
  if (world.call.ask && world.time - world.call.ask.t > W.ask.time) dropAsk(world);
  report(world, w, dt);
  if (w.broken || (w.look -= dt) > 0) return;
  w.look = W.broken.every;
  const { n, x, y } = intruders(world);
  w.inNow = n;
  w.within = n ? { x, y } : null; // the first of them, before there are enough
  w.since = n >= w.limit.count ? w.since + W.broken.every : 0;
  if (w.since < w.limit.time) return;
  w.broken = true;
  w.brokenAt = { x, y, t: world.time };
  world.events.emit(w.event, { x, y });
}

