// Where the machines of the last night stand: they do not go with the player but hold the line (RINGS), spread along all of it, each at a place behind the wall or the barricade from which it can
// fire over that (FINALE.stands). They fight around it as they see fit (mode 'stand', sim/squad/brain.js), give ground a little where something is on top of them, and come back; nobody leaves the line.
// world.stands {tick: steps so far, plan {spots [{x, y, t (rad off the north), row, sees [type], sector, kept (for a tank), by: who has it}], goals, ways: by sector where the way to it ends, and that way (nav.js toward)}, n {type: how many have come}, tanks: for how many a place is kept, group}.
import { ALLIES, FINALE, NAV, RINGS } from '../../config/index.js';
import { NORTH, dist2 } from '../../core/math.js';
import { clearShot } from '../squad/perceive.js';
import { addGroup } from '../squad/state.js';
import { overlapsObstacle } from '../terrain.js';

const S = FINALE.stands, KINDS = Object.keys(S.rows), GOLDEN = (Math.sqrt(5) - 1) / 2;

const middleOf = ({ arena: { w, h } }) => [RINGS.middle[0] * w, RINGS.middle[1] * h];
const at = ([mx, my], t, r) => [mx + Math.cos(NORTH + t) * r, my + Math.sin(NORTH + t) * r];

/** Those of KINDS that fit in at (x, y) and see far out from there, a tank the giants, the others what runs on the ground. */
function seenFrom(world, middle, x, y, t, r) {
  return KINDS.filter((type) => {
    const { radius, muzzleZ, hunts } = ALLIES[type], { out, up } = S.looks[hunts ? 'far' : 'near'];
    return !overlapsObstacle(world.map, x, y, radius + S.room) && clearShot(world.map, x, y, muzzleZ, ...at(middle, t, r + out), up, !!hunts);
  });
}

/** The tanks need more room than anybody and come last, so `n` places are kept for them, evenly along the ring but not in the crowd where the wall is gone. */
function keepForTanks(spots, n, hole) {
  const fit = spots.filter((s) => s.sees.includes('tank') && Math.abs(s.t) > hole.within).sort((a, b) => a.t - b.t), kept = [];
  for (let k = 0; k < n; k++) {
    const want = (k + 0.5) / n, free = fit.filter((s) => kept.every((o) => dist2(o.x, o.y, s.x, s.y) > S.tanks ** 2));
    const best = free.reduce((b, s) => (b && Math.abs(fit.indexOf(b) / fit.length - want) <= Math.abs(fit.indexOf(s) / fit.length - want) ? b : s), null);
    if (best) kept.push(best);
  }
  for (const s of kept) s.kept = true;
}

/** All places of the line. Its openings stay free, and the ground before the great guns that stand in the yard, and that around every gun. */
function planOf(world) {
  const { span, front, hole, ways: open } = S, middle = middleOf(world), spots = [];
  const guns = world.sentries.filter((s) => !s.dead), inLane = (t, r) => open.some((a) => Math.abs(t - a) * r < S.lane);
  const before = (x, y) => guns.some((s) => {
    const dx = x - s.x, dy = y - s.y, ahead = dx * Math.cos(s.aim) + dy * Math.sin(s.aim), beside = Math.abs(dy * Math.cos(s.aim) - dx * Math.sin(s.aim));
    return Math.hypot(dx, dy) < s.radius + S.room * 2 || (s.kind === 'siege' && ahead > 0 && ahead < S.muzzle.ahead && beside < S.muzzle.beside);
  });
  for (let row = 0; row < S.deep; row++) {
    const n = Math.floor((2 * span * front) / S.apart);
    for (let k = 0; k <= n; k++) {
      const t = -span + (k + (row % 2) / 2) * (S.apart / front), r = (Math.abs(t) < hole.within ? hole.front : front) - row * S.rank, [x, y] = at(middle, t, r);
      if (inLane(t, r) || before(x, y)) continue;
      const sees = seenFrom(world, middle, x, y, t, r);
      if (sees.length) spots.push({ x, y, t, row, sees, sector: Math.floor((t + span) / S.sector), kept: false, by: null });
    }
  }
  keepForTanks(spots, world.stands.tanks, hole);
  const goals = {}, ways = {};
  const isOpen = ({ x, y }) => !overlapsObstacle(world.map, x, y, NAV.inflate + NAV.cell * Math.SQRT1_2); // a goal in a cell that is none counts as reached from beyond the wall as well
  for (const s of [...spots.filter((o) => o.kept && isOpen(o)), ...spots.filter(isOpen), ...spots]) goals[s.sector] ??= s;
  for (const sector in goals) ways[sector] = world.nav.toward(goals[sector]);
  return { spots, goals, ways };
}

export function setupStands(world) {
  world.stands = { tick: 0, plan: null, n: {}, tanks: world.returning.tanks, group: addGroup(world, ...middleOf(world)) }; // its middle is behind them all, so each looks outward
}

/** Where along the line somebody of `type` goes, rad off the north: spread evenly over it as they come. */
function sideFor(st, a) {
  st.n[a.type] = (st.n[a.type] ?? 0) + 1;
  return (((st.n[a.type] * GOLDEN) % 1) * 2 - 1) * S.span;
}

/** The free place that suits it: near that side, in a rank for its kind, with `room` beside whoever stands there already or will. */
function pick({ spots }, a, side, room = S.room) {
  const ranks = S.rows[a.type], tank = ALLIES[a.type].heavyweight, held = ({ by }) => by && !by.dead;
  const others = spots.filter((s) => held(s) || (s.kept && !tank)).map((s) => ({ s, r: held(s) ? s.by.radius : ALLIES.tank.radius }));
  let best = null, least = Infinity;
  for (const s of spots) {
    if (held(s) || !s.sees.includes(a.type)) continue;
    const cost = Math.abs(s.t - side) * S.front + ranks.indexOf(s.row) * S.rank * 2 - (tank && s.kept ? S.reserved : 0);
    if (cost < least && others.every((o) => dist2(o.s.x, o.s.y, s.x, s.y) > (a.radius + o.r + room) ** 2)) [best, least] = [s, cost];
  }
  return best;
}

function takeStand(world, a) {
  const { stands: st } = world, { plan } = st, side = sideFor(st, a), s = pick(plan, a, side) ?? pick(plan, a, side, -a.radius) ?? plan.spots.reduce((near, o) => (Math.abs(o.t - side) < Math.abs(near.t - side) ? o : near));
  s.by = a;
  a.mode = 'stand';
  Object.assign(a.ai, { stand: s, group: st.group, postX: s.x, postY: s.y, way: plan.ways[s.sector], nears: false, stuckN: 0 });
}

/** Can it walk straight to its place from here, or is it where the way there ends? Up to then it keeps to that way: from up on a wall one sees where one cannot walk. */
function isNear(world, { x, y, radius, ai: { stand: s } }, { goals }) {
  const d = Math.hypot(s.x - x, s.y - y), n = Math.ceil(d / S.step), goal = goals[s.sector];
  if (dist2(x, y, goal.x, goal.y) < S.near ** 2) return true;
  for (let k = 1; k < n; k++) if (overlapsObstacle(world.map, x + ((s.x - x) * k) / n, y + ((s.y - y) * k) / n, radius)) return false;
  return true;
}

/** The places are worked out in one step, and then the ways to them grow a little every step until they reach the village, from which everybody comes. */
function plotAhead(world, st) {
  if (!st.plan) return void (st.plan = planOf(world));
  const { arena: { w, h } } = world, { square: [u, v] } = FINALE.returned;
  for (const way of Object.values(st.plan.ways)) if (!way.ready(u * w, v * h)) return;
}

/** Everybody but the crews at the guns, who have posts of their own (posts.js), and those the fleet drops beside the player has a place on the line. */
export function updateStands(world) {
  const st = world.stands;
  st.tick++;
  plotAhead(world, st);
  for (const a of world.allies) {
    if (a.dead || a.crew || a.guard || a.ai.booked) continue;
    if (!a.ai.stand) takeStand(world, a);
    if (!a.ai.nears && (a.id + st.tick) % S.every === 0) a.ai.nears = isNear(world, a, st.plan);
  }
}
