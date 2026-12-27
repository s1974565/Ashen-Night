// The push of a breakthrough: machines nobody called march on the swarm by themselves, in companies. A company is a squad group (state.js)
// with a middle that travels down the flow field to its goal, one of world.breach.aims, and holds in front of it; its machines have
// places around that middle, heavies ahead, the line behind them and rockets at the back, and fight from there like any defender
// from its post. A new drop joins the company that is still at the rally point; two that meet before the same goal become one.
import { ALLY_AI } from '../../config/index.js';
import { dist, lerp, norm } from '../../core/math.js';
import { lineOfSight, overlapsObstacle } from '../terrain.js';
import { giantNear } from './giants.js';
import { addGroup, squadState } from './state.js';

const P = ALLY_AI.push;
const FITS = [1, 0.6, 0.25, 0]; // shares of its way out to the side that a machine tries for its place

/** How many machines are on the push. */
export const pushing = (world) => world.allies.reduce((n, a) => n + (a.mode === 'push' && !a.dead), 0);

const companies = (sq) => [...sq.groups].filter(([, g]) => g.company);

/** The company a machine that comes down at (x, y) belongs to; returns its group id. */
export function companyAt(world, x, y) {
  const sq = squadState(world), near = companies(sq).find(([, g]) => g.company.n < P.most && dist(g.cx, g.cy, x, y) < P.join);
  if (near) return near[0];
  const id = addGroup(world, x, y);
  // goal: of world.breach.aims; way: the flow field there (nav.toward), going: it reaches this far; hx, hy: where it faces; n: its machines
  sq.groups.get(id).company = { goal: null, way: null, going: false, hx: 0, hy: -1, n: 0 };
  return id;
}

/** The lowest place that no other machine of its role holds in its company: a loss leaves a gap that the next one fills. */
export function joinCompany(world, a) {
  const { ai } = a, taken = new Set();
  for (const o of world.allies) if (o !== a && !o.dead && o.mode === 'push' && o.ai.group === ai.group && o.ai.role === ai.role) taken.add(o.ai.slot);
  for (ai.slot = 0; taken.has(ai.slot); ai.slot++);
  squadState(world).groups.get(ai.group).company.n++;
}

/** The way to `goal`, shared by all who go there. */
function wayTo(world, sq, goal) {
  sq.ways ??= new Map();
  if (!sq.ways.has(goal)) sq.ways.set(goal, world.nav.toward(goal));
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

/** The middle of a company goes on, unless its machines are still on their way to their places. */
function march(world, sq, g, lag, dt) {
  const c = g.company;
  if (!c.goal) return;
  c.going ||= c.way.ready(g.cx, g.cy);
  if (!c.going) return;
  const n = c.way.dir(g.cx, g.cy), turn = Math.min(1, P.turn * dt), [hx, hy] = norm(lerp(c.hx, n[0], turn), lerp(c.hy, n[1], turn));
  if (hx || hy) { c.hx = hx; c.hy = hy; }
  if (lag > P.lag || dist(g.cx, g.cy, c.goal.x, c.goal.y) <= haltOf(sq, g) || giantNear(g.cx, g.cy, ALLY_AI.giants.halt)) return;
  const step = (g.engaged ? P.fight : P.calm) * dt;
  g.cx += n[0] * step;
  g.cy += n[1] * step;
}

/**
 * The place of machine a in its company becomes its post. Where something stands there, or between there and the middle (they go through a
 * gate), it moves in toward the middle, so the ranks file through a narrow place behind each other.
 */
function post(world, a, g, dt) {
  const { ai } = a, { hx, hy } = g.company, { wide, gap, rank, ahead } = P.places[ai.role];
  const row = Math.floor(ai.slot / wide), col = ai.slot % wide;
  const side = (col % 2 ? 1 : -1) * Math.ceil(col / 2) * gap + (row % 2 ? gap / 2 : 0), dep = ahead - row * rank + ai.offDep; // from the middle outward
  const stand = (k) => {
    const lat = (side + ai.offLat) * k;
    ai.postX = g.cx + hx * dep - hy * lat;
    ai.postY = g.cy + hy * dep + hx * lat;
  };
  if ((ai.fitT -= dt) > 0) { stand(ai.fit); return; }
  ai.fitT = P.fit;
  for (const k of FITS) {
    ai.fit = k;
    stand(k);
    if (!overlapsObstacle(world.map, ai.postX, ai.postY, a.radius) && lineOfSight(world.map, g.cx, g.cy, ai.postX, ai.postY)) return;
  }
}

/** One step of every company; list: the living allies. */
export function updatePush(world, sq, list, dt) {
  if (!world.breach) return;
  sq.musterT = (sq.musterT ?? 0) - dt;
  if (sq.musterT <= 0) {
    sq.musterT = P.every;
    muster(world, sq, list);
  }
  const lag = new Map();
  for (const a of list) if (a.mode === 'push') lag.set(a.ai.group, (lag.get(a.ai.group) ?? 0) + dist(a.x, a.y, a.ai.postX, a.ai.postY));
  for (const [id, g] of companies(sq)) if (g.company.n) march(world, sq, g, (lag.get(id) ?? 0) / g.company.n, dt);
  for (const a of list) {
    if (a.mode !== 'push') continue;
    const g = sq.groups.get(a.ai.group);
    a.ai.way = g.company.way;
    post(world, a, g, dt);
  }
}
