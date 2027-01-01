// The push of a breakthrough: machines nobody called march on the swarm by themselves, in companies. A company is a squad group (state.ts)
// with a middle that travels down the flow field to its goal, one of world.breach.aims, and holds in front of it; its machines stand in a
// line of battle around that middle (ranks.ts) and go on with it, firing. A new drop joins the company that is
// still at the rally point; two that meet before the same goal become one.
import { ALLY_AI, ENEMIES } from '../../config/index.ts';
import { dist, dist2, lerp, norm } from '../../core/math.ts';
import { fallOver } from '../roof.ts';
import { hasWay, shutGates } from '../sites.ts';
import { overlapsObstacle } from '../terrain.ts';
import { giantNear } from './giants.ts';
import { freeSlot, takePlace } from './ranks.ts';
import { addGroup, isCalm, squadState } from './state.ts';
import type { Ally, Group, Squad, World, Company, CompanyGoal, CompanyState, Pair } from '../types.ts';
import type { Point } from '../../core/math.ts';

const PUSH = ALLY_AI.push, RETREAT = ALLY_AI.give;

type CompanyGroup = Group & { company: Company };
const companies = (squad: Squad) => [...squad.groups].filter(([, group]) => group.company) as [number, CompanyGroup][];

/** The company a machine that comes down at (x, y) belongs to; returns its group id. */
export function companyAt(world: World, pointX: number, pointY: number) {
  const squad = squadState(world), near = companies(squad).find(([, group]) => group.company.n < PUSH.most && dist(group.cx, group.cy, pointX, pointY) < PUSH.join);
  if (near) return near[0];
  const id = addGroup(world, pointX, pointY);
  // goal: of world.breach.aims; way: the flow field there (nav.toward), going: it reaches this far; hx, hy: where it faces; n: its machines; back: see giveGround
  squad.groups.get(id)!.company = { goal: null, way: null, going: false, hx: 0, hy: -1, n: 0, back: { left: 0, gave: 0, lookT: 0, calmT: 0, stoodT: 0, n: 0, countT: 0, lost: 0 } };
  return id;
}

/** The machine takes a place in the company it was given. */
export function joinCompany(world: World, ally: Ally) {
  ally.ai.slot = freeSlot(world.allies, ally.ai.group, ally.ai.role, ally);
  squadState(world).groups.get(ally.ai.group)!.company!.n++;
}

function standOff(goal: CompanyGoal) {
  if ('core' in goal) return (goal.shield?.r ?? ENEMIES[goal.core.type].radius) + PUSH.near;
  return goal.kind === 'gate' ? PUSH.gate : PUSH.near;
}

const arrived: Pair = [0, 0];

/** The shared route ends at the firing line. From there each machine steers to its own post. */
function wayTo(world: World, squad: Squad, goal: CompanyGoal) {
  squad.ways ??= new Map();
  const known = squad.ways.get(goal);
  if (known) return known;
  const route = world.nav.toward(goal, shutGates(world).filter((candidate) => candidate !== goal));
  const way = {
    ...route,
    dir: (x: number, y: number) => dist2(x, y, goal.x, goal.y) <= standOff(goal) ** 2 ? arrived : route.dir(x, y),
  };
  squad.ways.set(goal, way);
  return way;
}

/** Each company's machines are counted; empty ones go, those without a goal get the nearest, and two before the same one that fit together join. */
function muster(world: World, squad: Squad, list: Ally[]) {
  const aims = world.breach!.aims!, all = companies(squad);
  for (const [, group] of all) group.company.n = 0;
  for (const ally of list) if (ally.mode === 'push') squad.groups.get(ally.ai.group)!.company!.n++;
  for (const goal of squad.ways?.keys() ?? []) if (!aims.includes(goal)) squad.ways!.delete(goal);
  for (const [id, group] of all) {
    const company = group.company;
    if (!company.n) { squad.groups.delete(id); continue; }
    if (!aims.includes(company.goal!)) {
      const others = (goal: Point) => all.filter(([, other]) => other !== group && other.company.n && other.company.goal === goal).length;
      const far = (goal: Point) => dist(group.cx, group.cy, goal.x, goal.y) * (1 + PUSH.crowd * others(goal));
      company.goal = aims.reduce<Company['goal']>((best, goal) => (best && far(best) <= far(goal) ? best : goal), null);
      company.way = company.goal && wayTo(world, squad, company.goal);
      company.going = false;
    }
    const host = all.find(([otherId, other]) => otherId !== id && squad.groups.has(otherId) && company.goal && other.company.goal === company.goal
      && other.company.n >= company.n && other.company.n + company.n <= PUSH.most && dist(other.cx, other.cy, group.cx, group.cy) < PUSH.join);
    if (!host) continue;
    for (const ally of list) if (ally.mode === 'push' && ally.ai.group === id) { ally.ai.group = host[0]; joinCompany(world, ally); }
    squad.groups.delete(id);
  }
}

/** How far before its goal a company stops: behind those of the same goal that are nearer to it. */
function haltOf(squad: Squad, group: CompanyGroup) {
  const goal = group.company.goal!, distance = dist(group.cx, group.cy, goal.x, goal.y);
  let ahead = 0;
  for (const other of squad.groups.values()) if (other !== group && other.company?.goal === goal && dist(other.cx, other.cy, goal.x, goal.y) < distance) ahead++;
  return standOff(goal) + ahead * PUSH.behind;
}

/** Can the middle of a company fall back to (x, y)? */
function isOpenBehind(world: World, pointX: number, pointY: number) {
  const taken = world.breach!.lines.findLast(hasWay), start = world.breach!.camps[0]?.y ?? Infinity;
  return pointY < (taken ? taken.y - RETREAT.wall : start) && !fallOver(world, pointX, pointY) && !overlapsObstacle(world.map, pointX, pointY, RETREAT.step / 2);
}

/**
 * A company that is pushed falls back a little at a time (ALLY_AI.give). back: {left (of this step), gave (since it last went on), lookT (s until it looks again), calmT, stoodT (s at rest, s at the end of what it gives), n, countT (its machines
 * as the count began, s of it left), lost (share within the last count)}. Returns whether it is at that, and does not go on.
 */
function giveGround(world: World, group: CompanyGroup, { crew, pressed }: CompanyState, dt: number) {
  const company = group.company, retreat = company.back;
  if ((retreat.countT -= dt) <= 0) {
    retreat.lost = retreat.n ? Math.max(0, 1 - crew / retreat.n) : 0;
    retreat.n = crew;
    retreat.countT = RETREAT.within;
  }
  if (retreat.left > 0) {
    const step = Math.min(retreat.left, RETREAT.pace * dt), pointX = group.cx - company.hx * step, pointY = group.cy - company.hy * step;
    if (isOpenBehind(world, pointX, pointY)) { group.cx = pointX; group.cy = pointY; retreat.left -= step; } else retreat.left = 0;
    retreat.lookT = RETREAT.look;
    return true;
  }
  if ((retreat.lookT -= dt) > 0) return true;
  if (pressed >= RETREAT.on || retreat.lost >= RETREAT.lost || giantNear(group.cx, group.cy, RETREAT.giant)) {
    retreat.calmT = 0;
    retreat.lost = 0;
    if (retreat.gave < RETREAT.most) { retreat.left = RETREAT.step; retreat.gave += RETREAT.step; return true; }
    if ((retreat.stoodT += dt) < RETREAT.stand) return true;
  } else if (retreat.gave && (retreat.calmT += dt) < RETREAT.calm) return true;
  if (retreat.gave) Object.assign(retreat, { gave: 0, stoodT: 0, calmT: 0 });
  return false;
}

/** The middle of a company goes on, the slower the more of it has something to shoot at, unless its machines are left behind. */
function march(world: World, squad: Squad, group: CompanyGroup, state: CompanyState, dt: number) {
  const company = group.company, { lag, busy } = state;
  if (giveGround(world, group, state, dt) || !company.goal) return;
  company.going ||= company.way!.ready(group.cx, group.cy);
  if (!company.going) return;
  const direction = company.way!.dir(group.cx, group.cy), turn = Math.min(1, PUSH.turn * dt), [hx, hy] = norm(lerp(company.hx, direction[0], turn), lerp(company.hy, direction[1], turn));
  if (hx || hy) { company.hx = hx; company.hy = hy; }
  if (lag > PUSH.lag || dist(group.cx, group.cy, company.goal.x, company.goal.y) <= haltOf(squad, group) || giantNear(group.cx, group.cy, ALLY_AI.giants.halt)) return;
  const step = lerp(PUSH.calm, PUSH.fight, busy) * dt;
  group.cx += direction[0] * step;
  group.cy += direction[1] * step;
}

const BEYOND = 120; // how far behind an open gate the way through it ends

/** The way for the machine through a wall between it and `y` that some gates of are open and others may be shut (they do not stop its eyes): through the nearest open one. Null: nothing in between. */
export function wayThrough(world: World, ally: Ally, pointY: number) {
  let wall = null;
  for (const line of world.breach?.lines ?? []) {
    if ((ally.y - line.y) * (pointY - line.y) < 0 && hasWay(line) && line.gates.some((candidate) => candidate.shield) && (!wall || Math.abs(ally.y - line.y) < Math.abs(ally.y - wall.y))) wall = line;
  }
  if (!wall) return null;
  const gate = wall.gates.reduce<typeof wall.gates[number] | null>(
    (best, candidate) => (!candidate.shield && (!best || Math.abs(candidate.x - ally.x) < Math.abs(best.x - ally.x)) ? candidate : best),
    null
  )!;
  const ways = (squadState(world).through ??= new Map()), key = `${gate.x}:${wall.y}:${Math.sign(pointY - wall.y)}`;
  if (!ways.has(key)) ways.set(key, world.nav.toward({ x: gate.x, y: wall.y + Math.sign(pointY - wall.y) * BEYOND }, shutGates(world)));
  return ways.get(key)!;
}

/** One step of every company; list: the living allies. */
export function updatePush(world: World, squad: Squad, list: Ally[], dt: number) {
  if (!world.breach) return;
  squad.musterT = (squad.musterT ?? 0) - dt;
  if (squad.musterT <= 0) {
    squad.musterT = PUSH.every;
    muster(world, squad, list);
  }
  const crews = new Map(companies(squad).map(([id]) => [id, [] as Ally[]]));
  for (const ally of list) if (ally.mode === 'push') crews.get(ally.ai.group)!.push(ally);
  for (const [id, crew] of crews) {
    if (!crew.length) continue;
    const group = squad.groups.get(id) as CompanyGroup, company = group.company;
    march(world, squad, group, stateOf(crew, company), dt);
    const mid = { x: group.cx, y: group.cy, hx: company.hx, hy: company.hy };
    for (const ally of crew) {
      ally.ai.way = company.way;
      takePlace(world, ally, mid, ALLY_AI.ranks.push, isCalm(group), dt);
    }
  }
}

/** How far the machines of a company are behind their places on average, along the way it faces, the share that has something to shoot at and that of those with several on top of them, and how many they are. */
function stateOf(crew: Ally[], { hx, hy }: Company) {
  let lag = 0, busy = 0, pressed = 0;
  for (const { x: pointX, y: pointY, ai } of crew) {
    lag += (ai.postX - pointX) * hx + (ai.postY - pointY) * hy;
    busy += Number(!!ai.target);
    pressed += Number(ai.close >= RETREAT.close);
  }
  return { lag: lag / crew.length, busy: busy / crew.length, pressed: pressed / crew.length, crew: crew.length };
}
