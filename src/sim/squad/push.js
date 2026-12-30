// The push of a breakthrough: machines nobody called march on the swarm by themselves, in companies. A company is a squad group (state.js)
// with a middle that travels down the flow field to its goal, one of world.breach.aims, and holds in front of it; its machines stand in a
// line of battle around that middle (ranks.js) and go on with it, firing. A new drop joins the company that is
// still at the rally point; two that meet before the same goal become one.
import { ALLY_AI } from '../../config/index.js';
import { dist, lerp, norm } from '../../core/math.js';
import { fallOver } from '../roof.js';
import { hasWay, shutGates } from '../sites.js';
import { overlapsObstacle } from '../terrain.js';
import { giantNear } from './giants.js';
import { freeSlot, takePlace } from './ranks.js';
import { addGroup, isCalm, squadState } from './state.js';

const P = ALLY_AI.push, V = ALLY_AI.give;

const companies = (sq) => [...sq.groups].filter(([, g]) => g.company);

/** The company a machine that comes down at (x, y) belongs to; returns its group id. */
export function companyAt(world, x, y) {
  const sq = squadState(world), near = companies(sq).find(([, g]) => g.company.n < P.most && dist(g.cx, g.cy, x, y) < P.join);
  if (near) return near[0];
  const id = addGroup(world, x, y);
  // goal: of world.breach.aims; way: the flow field there (nav.toward), going: it reaches this far; hx, hy: where it faces; n: its machines; back: see giveGround
  sq.groups.get(id).company = { goal: null, way: null, going: false, hx: 0, hy: -1, n: 0, back: { left: 0, gave: 0, lookT: 0, calmT: 0, stoodT: 0, n: 0, countT: 0, lost: 0 } };
  return id;
}

/** Machine a takes a place in the company it was given. */
export function joinCompany(world, a) {
  a.ai.slot = freeSlot(world.allies, a.ai.group, a.ai.role, a);
  squadState(world).groups.get(a.ai.group).company.n++;
}

/** The way to `goal`, shared by all who go there. */
function wayTo(world, sq, goal) {
  sq.ways ??= new Map();
  if (!sq.ways.has(goal)) sq.ways.set(goal, world.nav.toward(goal, shutGates(world).filter((g) => g !== goal)));
  return sq.ways.get(goal);
}

/** Each company's machines are counted; empty ones go, those without a goal get the nearest, and two before the same one that fit together join. */
function muster(world, sq, list) {
  const { aims } = world.breach, all = companies(sq);
  for (const [, g] of all) g.company.n = 0;
  for (const a of list) if (a.mode === 'push') sq.groups.get(a.ai.group).company.n++;
  for (const goal of sq.ways?.keys() ?? []) if (!aims.includes(goal)) sq.ways.delete(goal);
  for (const [id, g] of all) {
    const c = g.company;
    if (!c.n) { sq.groups.delete(id); continue; }
    if (!aims.includes(c.goal)) {
      const others = (goal) => all.filter(([, o]) => o !== g && o.company.n && o.company.goal === goal).length;
      const far = (goal) => dist(g.cx, g.cy, goal.x, goal.y) * (1 + P.crowd * others(goal));
      c.goal = aims.reduce((best, goal) => (best && far(best) <= far(goal) ? best : goal), null);
      c.way = c.goal && wayTo(world, sq, c.goal);
      c.going = false;
    }
    const host = all.find(([other, o]) => other !== id && sq.groups.has(other) && c.goal && o.company.goal === c.goal
      && o.company.n >= c.n && o.company.n + c.n <= P.most && dist(o.cx, o.cy, g.cx, g.cy) < P.join);
    if (!host) continue;
    for (const a of list) if (a.mode === 'push' && a.ai.group === id) { a.ai.group = host[0]; joinCompany(world, a); }
    sq.groups.delete(id);
  }
}

/** How far before its goal a company stops: behind those of the same goal that are nearer to it. */
function haltOf(sq, g) {
  const { goal } = g.company, d = dist(g.cx, g.cy, goal.x, goal.y);
  let ahead = 0;
  for (const o of sq.groups.values()) if (o !== g && o.company?.goal === goal && dist(o.cx, o.cy, goal.x, goal.y) < d) ahead++;
  return (goal.kind === 'gate' ? P.gate : P.near) + ahead * P.behind;
}

/** Can the middle of a company fall back to (x, y)? */
function isOpenBehind(world, x, y) {
  const taken = world.breach.lines.findLast(hasWay), start = world.breach.camps[0]?.y ?? Infinity;
  return y < (taken ? taken.y - V.wall : start) && !fallOver(world, x, y) && !overlapsObstacle(world.map, x, y, V.step / 2);
}

/**
 * A company that is pushed falls back a little at a time (ALLY_AI.give). back: {left (of this step), gave (since it last went on), lookT (s until it looks again), calmT, stoodT (s at rest, s at the end of what it gives), n, countT (its machines
 * as the count began, s of it left), lost (share within the last count)}. Returns whether it is at that, and does not go on.
 */
function giveGround(world, g, { crew, pressed }, dt) {
  const c = g.company, b = c.back;
  if ((b.countT -= dt) <= 0) {
    b.lost = b.n ? Math.max(0, 1 - crew / b.n) : 0;
    b.n = crew;
    b.countT = V.within;
  }
  if (b.left > 0) {
    const d = Math.min(b.left, V.pace * dt), x = g.cx - c.hx * d, y = g.cy - c.hy * d;
    if (isOpenBehind(world, x, y)) { g.cx = x; g.cy = y; b.left -= d; } else b.left = 0;
    b.lookT = V.look;
    return true;
  }
  if ((b.lookT -= dt) > 0) return true;
  if (pressed >= V.on || b.lost >= V.lost || giantNear(g.cx, g.cy, V.giant)) {
    b.calmT = 0;
    b.lost = 0;
    if (b.gave < V.most) { b.left = V.step; b.gave += V.step; return true; }
    if ((b.stoodT += dt) < V.stand) return true;
  } else if (b.gave && (b.calmT += dt) < V.calm) return true;
  if (b.gave) Object.assign(b, { gave: 0, stoodT: 0, calmT: 0 });
  return false;
}

/** The middle of a company goes on, the slower the more of it has something to shoot at, unless its machines are left behind. */
function march(world, sq, g, state, dt) {
  const c = g.company, { lag, busy } = state;
  if (giveGround(world, g, state, dt) || !c.goal) return;
  c.going ||= c.way.ready(g.cx, g.cy);
  if (!c.going) return;
  const n = c.way.dir(g.cx, g.cy), turn = Math.min(1, P.turn * dt), [hx, hy] = norm(lerp(c.hx, n[0], turn), lerp(c.hy, n[1], turn));
  if (hx || hy) { c.hx = hx; c.hy = hy; }
  if (lag > P.lag || dist(g.cx, g.cy, c.goal.x, c.goal.y) <= haltOf(sq, g) || giantNear(g.cx, g.cy, ALLY_AI.giants.halt)) return;
  const step = lerp(P.calm, P.fight, busy) * dt;
  g.cx += n[0] * step;
  g.cy += n[1] * step;
}

const BEYOND = 120; // how far behind an open gate the way through it ends

/** The way for machine a through a wall between it and `y` that some gates of are open and others may be shut (they do not stop its eyes): through the nearest open one. Null: nothing in between. */
export function wayThrough(world, a, y) {
  let wall = null;
  for (const line of world.breach?.lines ?? []) {
    if ((a.y - line.y) * (y - line.y) < 0 && hasWay(line) && line.gates.some((g) => g.shield) && (!wall || Math.abs(a.y - line.y) < Math.abs(a.y - wall.y))) wall = line;
  }
  if (!wall) return null;
  const gate = wall.gates.reduce((best, g) => (!g.shield && (!best || Math.abs(g.x - a.x) < Math.abs(best.x - a.x)) ? g : best), null);
  const ways = (squadState(world).through ??= new Map()), key = `${gate.x}:${wall.y}:${Math.sign(y - wall.y)}`;
  if (!ways.has(key)) ways.set(key, world.nav.toward({ x: gate.x, y: wall.y + Math.sign(y - wall.y) * BEYOND }, shutGates(world)));
  return ways.get(key);
}

/** One step of every company; list: the living allies. */
export function updatePush(world, sq, list, dt) {
  if (!world.breach) return;
  sq.musterT = (sq.musterT ?? 0) - dt;
  if (sq.musterT <= 0) {
    sq.musterT = P.every;
    muster(world, sq, list);
  }
  const crews = new Map(companies(sq).map(([id]) => [id, []]));
  for (const a of list) if (a.mode === 'push') crews.get(a.ai.group).push(a);
  for (const [id, crew] of crews) {
    if (!crew.length) continue;
    const g = sq.groups.get(id), c = g.company;
    march(world, sq, g, stateOf(crew, c), dt);
    const mid = { x: g.cx, y: g.cy, hx: c.hx, hy: c.hy };
    for (const a of crew) {
      a.ai.way = c.way;
      takePlace(world, a, mid, ALLY_AI.ranks.push, isCalm(g), dt);
    }
  }
}

/** How far the machines of a company are behind their places on average, along the way it faces, the share that has something to shoot at and that of those with several on top of them, and how many they are. */
function stateOf(crew, { hx, hy }) {
  let lag = 0, busy = 0, pressed = 0;
  for (const { x, y, ai } of crew) {
    lag += (ai.postX - x) * hx + (ai.postY - y) * hy;
    busy += !!ai.target;
    pressed += ai.close >= V.close;
  }
  return { lag: lag / crew.length, busy: busy / crew.length, pressed: pressed / crew.length, crew: crew.length };
}
