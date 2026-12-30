import type { Pair, StrikeDef, Ward, World, WardCore, WardOptions } from './types.ts';
import type { Point } from '../core/math.ts';
// Where a strike is refused: on the places of a night on which none may fall (WARD), and where most of it would not get there (sim/places.ts).
// The places: cores where people are at work or on their way out, behind an outer line that others hold. As long as that line stands, a strike that
// lies on them with more than a tenth of its ground, or covers a good part of one, is not flown, and a round of any other that would land in one comes down beside it. Once the swarm is through the line in numbers (`outerBroken`)
// the cores open, but for those that say they last. Over people anywhere else the caller is asked back first: a second throw confirms it, and sirens send them running.
//
// world.ward: {cores [{x, y, r | hw, hh, rot, live(world)?: whether anything is left there to be kept out of, lasts?: closed even after the line is broken, wary?: shut to all the ground that a strike hurts in full, not only to where its rounds are aimed, why: what it is, for the words of a refusal ('works' | 'plant' | 'station' | 'platform' | 'convoy' | 'homes')}], inside(x, y): behind the outer line?,
// limit (WARD.broken, or a night's own), event (outerBroken; stationBroken at the station), inNow (how many are behind the line), broken, brokenAt {x, y, t} | null, since (s that enough of them have been inside), within {x, y} | null (where those few are that have got in), look}, null on nights without. world.call.ask: {id, t, n (people)} while the question stands.
// Events: strikeDenied {id, x, y, share, why}, strikeAsk {id, x, y, n}, strikeOff {id}, strikeSirens {id, x, y, n}, strikeHitPeople {n}, strikeMissedPeople {}, outerBroken {x, y}.
import { ENEMIES, STRIKES, WARD as W } from '../config/index.ts';
import { alongGate, behindGate, besideGate } from '../core/world/gate.ts';
import { shapeDist } from '../core/geom.ts';
import { GOLDEN, TAU } from '../core/math.ts';
import { isDeadly, overGround, reaches } from './marks.ts';
import { alarmPeople, peopleAt } from './people.ts';
import { residentsWhere, warnResidents } from './residents.ts';
import { barrier, lostShare, outOfReach } from './places.ts';
import { squadsFull } from './squad/room.ts';

/** Set up the rule for a night: cores, inside(x, y); where it differs, when the line counts as broken (as WARD.broken) and the event that says so. */
export const setupWard = (world: World, { cores, inside, limit = W.broken, event = 'outerBroken' }: WardOptions) => (world.ward = {
  cores, inside, limit: { ...W.broken, ...limit }, event, inNow: 0, broken: false, brokenAt: null, since: 0,
  look: 0, within: null, struck: 0, told: 0, over: null
});

/** Is that core closed right now? */
const closed = (world: World, core: WardCore) => (core.lasts || !world.ward!.broken) && (core.live?.(world) ?? true);
const closedCores = (world: World) => world.ward?.cores.filter((core) => closed(world, core)) ?? [];

/** Does (x, y) lie in core c? */
const lies = (core: WardCore, worldX: number, worldY: number) => shapeDist(core.x, core.y, Math.cos(core.rot ?? 0), Math.sin(core.rot ?? 0), core.hw!, core.hh!, core.r!, worldX, worldY) < 0;

/** The share of a strike's ground that lies on closed cores. */
function shareOnCores(world: World, def: StrikeDef, at: Point, dirX: number, dirY: number, cores = closedCores(world)) {
  if (!cores.length) return 0;
  let count = 0;
  overGround(def, at, dirX, dirY, W.samples, (worldX, worldY) => { if (cores.some((core) => lies(core, worldX, worldY))) count++; });
  return count / W.samples;
}

/** The share of core c that a strike thrown at `at` lies on; of one that is `wary`, the share that it would hurt in full. */
function covered(core: WardCore, def: StrikeDef, at: Point, dirX: number, dirY: number) {
  const more = (def.splash ?? 0) * ((core.wary ? def.fall?.full ?? 0 : 0) - 0.5);
  let count = 0;
  for (let index = 0; index < W.samples; index++) {
    const along = (index + 0.5) / W.samples, across = (index * GOLDEN) % 1, angle = across * TAU, radius = Math.sqrt(along) * core.r!;
    const [worldX, worldY] = core.r ? [core.x + Math.cos(angle) * radius, core.y + Math.sin(angle) * radius] : besideGate(core, (along * 2 - 1) * core.hw!, (across * 2 - 1) * core.hh!);
    if (reaches(def, at, dirX, dirY, worldX, worldY, more)) count++;
  }
  return count / W.samples;
}

const NONE = { barred: false, share: 0, people: 0, why: null, lost: 0 };

/** What the core is that most of a barred strike lies on. */
function reasonOf(world: World, def: StrikeDef, at: Point, dirX: number, dirY: number, cores: WardCore[]) {
  const lying = cores.map((core) => shareOnCores(world, def, at, dirX, dirY, [core]));
  return cores[lying.indexOf(Math.max(...lying))].why ?? 'works';
}

/** What speaks against strike `id` thrown there: {barred (it is not flown), share (of its ground on the cores), people (how many it would come down on: they are asked for), why (what lies there, if barred, 'roof' or 'land' where most of it would not get through that, 'full' where as many squads stand as may, 'tied' where it would from another place that the ship cannot go to now), lost (the share of it that a roof stops)}. */
export function judge(world: World, id: string, at: Point, dirX: number, dirY: number) {
  if (STRIKES[id].kind === 'squad' && squadsFull(world)) return { ...NONE, barred: true, why: 'full' };
  const { share: lost, later } = lostShare(world, id, at, dirX, dirY);
  if (outOfReach(lost)) return { barred: true, share: lost, people: 0, why: outOfReach(later) ? barrier(world) : 'tied', lost };
  if (!world.ward || !isDeadly(id)) return lost ? { ...NONE, lost } : NONE;
  const def = world.arsenal[id], cores = closedCores(world), share = shareOnCores(world, def, at, dirX, dirY, cores);
  if (share > W.share || cores.some((core) => (share > 0 || core.wary) && covered(core, def, at, dirX, dirY) > W.cover)) return {
    barred: true, share, people: 0, why: reasonOf(world, def, at, dirX, dirY, cores), lost
  };
  const under = (worldX: number, worldY: number) => reaches(def, at, dirX, dirY, worldX, worldY, W.ask.clear) && !cores.some((core) => lies(core, worldX, worldY)), people = peopleAt(world, under) + residentsWhere(world, under);
  return { barred: false, share, people, why: null, lost };
}

/** The place where a round for (x, y) comes down: beside a closed core, if it would land in one. more: so much farther out the edge of each lies, for a beam that wide. */
export function spare(world: World, worldX: number, worldY: number, more = 0): Pair {
  for (const shut of world.ward ? closedCores(world) : []) {
    const core: WardCore = more ? { x: shut.x, y: shut.y, rot: shut.rot, ...(shut.r ? { r: shut.r + more } : { hw: shut.hw! + more, hh: shut.hh! + more }) } : shut;
    if (!lies(core, worldX, worldY)) continue;
    if (core.r) {
      const distance = Math.hypot(worldX - core.x, worldY - core.y) || 1, far = (core.r + W.edge) / distance;
      return distance === 1 ? [core.x + core.r + W.edge, core.y] : [core.x + (worldX - core.x) * far, core.y + (worldY - core.y) * far];
    }
    const along = alongGate(core, worldX, worldY), otherAcross = behindGate(core, worldX, worldY), across = core.hh! - Math.abs(otherAcross) <= core.hw! - Math.abs(along);
    return besideGate(core, across ? along : Math.sign(along || 1) * (core.hw! + W.edge), across ? Math.sign(otherAcross || 1) * (core.hh! + W.edge) : otherAcross);
  }
  return [worldX, worldY];
}

/** All rounds of a salvo, [x, y, ...] each, kept out of the closed cores. */
export function spareAll(world: World, points: number[][]) {
  if (world.ward) for (const point of points) [point[0], point[1]] = spare(world, point[0], point[1]);
  return points;
}

/** The armed strike is thrown at `at`: may it go? It is cancelled at no cost over a core, and asked back for once over people. */
export function mayThrow(world: World, id: string, at: Point, dirX: number, dirY: number) {
  const { call, events } = world, { barred, share, people, why } = judge(world, id, at, dirX, dirY), { x: worldX, y: worldY } = at;
  if (barred) {
    call.ask = null;
    events.emit('strikeDenied', { id, x: worldX, y: worldY, share, why: why! });
    return false;
  }
  if (!people) {
    call.ask = null;
    return true;
  }
  const { ask } = call;
  if (ask?.id !== id || world.time - ask.t > W.ask.time) {
    call.ask = { id, t: world.time, n: people };
    events.emit('strikeAsk', { id, x: worldX, y: worldY, n: people });
    return false;
  }
  if (world.time - ask.t < W.ask.least) return false;
  call.ask = null;
  world.ward!.over = { id, struck: world.ward!.struck, t: 0 };
  events.emit('strikeSirens', { id, x: worldX, y: worldY, n: people });
  const def = world.arsenal[id], half = def.jet ? (def.length ?? 0) / 2 : 0, mx = worldX + dirX * half, my = worldY + dirY * half;
  const heard = half ? half + W.ask.heard.lane : (def.spread ?? def.radius ?? 0) + W.ask.heard.spot, until = world.time + W.ask.run;
  alarmPeople(world, mx, my, heard, until);
  warnResidents(world, mx, my, heard, until);
  return true;
}

/** The question lapses, or the caller thinks better of it. */
export function dropAsk(world: World, said = false) {
  const { ask } = world.call;
  if (!ask) return;
  world.call.ask = null;
  if (said) world.events.emit('strikeOff', { id: ask.id });
}

const underWay = (world: World, id: string) => world.beacons.some((beacon) => beacon.id === id) || world.strikes.some((strike) => strike.id === id) || world.fields.some((field) => field.id === id);

/** What became of those it came down on. */
function report(world: World, ward: Ward, dt: number) {
  if (ward.struck > ward.told && (ward.wait = (ward.wait ?? W.report) - dt) <= 0) {
    world.events.emit('strikeHitPeople', { n: ward.struck - ward.told });
    ward.told = ward.struck;
    ward.wait = W.report;
  }
  if (!ward.over || underWay(world, ward.over.id)) return;
  if (ward.struck === ward.over.struck) world.events.emit('strikeMissedPeople', {});
  ward.over = null;
}

/** How many of the swarm stand behind the outer line, a large one counting for more: {n, x, y (their middle)}. */
function intruders(world: World) {
  const { large } = world.ward!.limit;
  let count = 0, worldX = 0, worldY = 0;
  for (const enemy of world.enemies) {
    const { flying, static: rooted, mass, radius } = ENEMIES[enemy.type];
    if (enemy.dead || flying || rooted || enemy.emerge > 0 || !world.ward!.inside(enemy.x, enemy.y)) continue;
    const factor = mass >= 5 || radius >= 34 ? large : 1;
    count += factor;
    worldX += enemy.x * factor;
    worldY += enemy.y * factor;
  }
  return { n: count, x: worldX / Math.max(1, count), y: worldY / Math.max(1, count) };
}

export function updateWard(world: World, dt: number) {
  const ward = world.ward;
  if (!ward) return;
  if (world.call.ask && world.time - world.call.ask.t > W.ask.time) dropAsk(world);
  report(world, ward, dt);
  if (ward.broken || (ward.look -= dt) > 0) return;
  ward.look = W.broken.every;
  const { n: count, x: worldX, y: worldY } = intruders(world);
  ward.inNow = count;
  ward.within = count ? { x: worldX, y: worldY } : null; // the first of them, before there are enough
  ward.since = count >= ward.limit.count ? ward.since + W.broken.every : 0;
  if (ward.since < ward.limit.time) return;
  ward.broken = true;
  ward.brokenAt = { x: worldX, y: worldY, t: world.time };
  world.events.emit(ward.event, { x: worldX, y: worldY });
}
