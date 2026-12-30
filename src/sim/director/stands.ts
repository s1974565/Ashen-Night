import type { Point } from '../../core/math.ts';
import type { Ally, Pair, World } from '../types.ts';
import type { Formation, Spot, Stands } from './types.ts';
// Where the machines of the last night stand: they do not go with the player but hold the line (RINGS), spread along all of it, each at a place behind the wall or the barricade from which it can
// fire over that (FINALE.stands). They fight around it as they see fit (mode 'stand', sim/squad/brain.ts), give ground a little where something is on top of them, and come back; nobody leaves the line.
// world.stands {tick: steps so far, plan {spots [{x, y, t (rad off the north), row, sees [type], sector, kept (for a tank), by: who has it}], goals, ways: by sector where the way to it ends, and that way (nav.ts toward)}, n {type: how many have come}, tanks: for how many a place is kept, group}.
import { ALLIES, FINALE, NAV, RINGS } from '../../config/index.ts';
import { NORTH, dist2 } from '../../core/math.ts';
import { clearShot } from '../squad/perceive.ts';
import { addGroup } from '../squad/state.ts';
import { overlapsObstacle } from '../terrain.ts';

const STANDS = FINALE.stands, KINDS = Object.keys(STANDS.rows), GOLDEN = (Math.sqrt(5) - 1) / 2;

const middleOf = ({ arena: { w: width, h: height } }: World): Pair => [RINGS.middle[0] * width, RINGS.middle[1] * height];
const at = ([mx, my]: Pair, angle: number, ringRadius: number): Pair => [mx + Math.cos(NORTH + angle) * ringRadius, my + Math.sin(NORTH + angle) * ringRadius];

/** Those of KINDS that fit in at (x, y) and see far out from there, a tank the giants, the others what runs on the ground. */
function seenFrom(world: World, middle: Pair, positionX: number, positionY: number, angle: number, ringRadius: number) {
  return KINDS.filter((type) => {
    const { radius, muzzleZ, hunts } = ALLIES[type], { out, up } = STANDS.looks[hunts ? 'far' : 'near'];
    return !overlapsObstacle(world.map, positionX, positionY, radius + STANDS.room) && clearShot(world.map, positionX, positionY, muzzleZ, ...at(middle, angle, ringRadius + out), up, !!hunts);
  });
}

/** The tanks need more room than anybody and come last, so `n` places are kept for them, evenly along the ring but not in the crowd where the wall is gone. */
function keepForTanks(spots: Spot[], count: number, hole: { within: number }) {
  const fit = spots.filter((spot) => spot.sees.includes('tank') && Math.abs(spot.t) > hole.within).sort((spot, otherSpot) => spot.t - otherSpot.t), kept: Spot[] = [];
  for (let slot = 0; slot < count; slot++) {
    const want = (slot + 0.5) / count, free = fit.filter((spot) => kept.every((otherSpot) => dist2(otherSpot.x, otherSpot.y, spot.x, spot.y) > STANDS.tanks ** 2));
    const best = free.reduce<Spot | null>(
      (spot, otherSpot) => (spot && Math.abs(fit.indexOf(spot) / fit.length - want) <= Math.abs(fit.indexOf(otherSpot) / fit.length - want) ? spot : otherSpot),
      null
    );
    if (best) kept.push(best);
  }
  for (const spot of kept) spot.kept = true;
}

/** All places of the line. Its openings stay free, and the ground before the great guns that stand in the yard, and that around every gun. */
function planOf(world: World) {
  const { span, front, hole, ways: open } = STANDS, middle = middleOf(world), spots: Spot[] = [];
  const guns = world.sentries.filter((spot) => !spot.dead), inLane = (angle: number, radius: number) => open.some((otherAngle) => Math.abs(angle - otherAngle) * radius < STANDS.lane);
  const before = (positionX: number, positionY: number) => guns.some((spot) => {
    const dx = positionX - spot.x, dy = positionY - spot.y, ahead = dx * Math.cos(spot.aim) + dy * Math.sin(spot.aim), beside = Math.abs(dy * Math.cos(spot.aim) - dx * Math.sin(spot.aim));
    return Math.hypot(dx, dy) < spot.radius + STANDS.room * 2 || (spot.kind === 'siege' && ahead > 0 && ahead < STANDS.muzzle.ahead && beside < STANDS.muzzle.beside);
  });
  for (let row = 0; row < STANDS.deep; row++) {
    const count = Math.floor((2 * span * front) / STANDS.apart);
    for (let slot = 0; slot <= count; slot++) {
      const angle = -span + (slot + (row % 2) / 2) * (STANDS.apart / front), otherRow = (Math.abs(angle) < hole.within ? hole.front : front) - row * STANDS.rank, [positionX, positionY] = at(middle, angle, otherRow);
      if (inLane(angle, otherRow) || before(positionX, positionY)) continue;
      const sees = seenFrom(world, middle, positionX, positionY, angle, otherRow);
      if (sees.length) spots.push({ x: positionX, y: positionY, t: angle, row, sees, sector: Math.floor((angle + span) / STANDS.sector), kept: false, by: null });
    }
  }
  keepForTanks(spots, world.stands!.tanks, hole);
  const goals: Formation['goals'] = {}, ways: Formation['ways'] = {};
  const isOpen = ({ x: positionX, y: positionY }: Point) => !overlapsObstacle(
    world.map, positionX, positionY, NAV.inflate + NAV.cell * Math.SQRT1_2
  ); // a goal in a cell that is none counts as reached from beyond the wall as well
  for (const spot of [...spots.filter((spot) => spot.kept && isOpen(spot)), ...spots.filter(isOpen), ...spots]) goals[spot.sector] ??= spot;
  for (const sector in goals) ways[+sector] = world.nav.toward(goals[+sector]);
  return { spots, goals, ways };
}

export function setupStands(world: World) {
  world.stands = { tick: 0, plan: null, n: {}, tanks: world.returning!.tanks, group: addGroup(world, ...middleOf(world)) }; // its middle is behind them all, so each looks outward
}

/** Where along the line somebody of `type` goes, rad off the north: spread evenly over it as they come. */
function sideFor(st: Stands, ally: Ally) {
  st.n[ally.type] = (st.n[ally.type] ?? 0) + 1;
  return (((st.n[ally.type] * GOLDEN) % 1) * 2 - 1) * STANDS.span;
}

/** The free place that suits it: near that side, in a rank for its kind, with `room` beside whoever stands there already or will. */
function pick({ spots }: Formation, ally: Ally, side: number, room = STANDS.room) {
  const ranks = STANDS.rows[ally.type as keyof typeof STANDS.rows], tank = ALLIES[ally.type].heavyweight, held = ({ by }: Spot) => by && !by.dead;
  const others = spots.filter((spot) => held(spot) || (spot.kept && !tank)).map((spot) => ({ s: spot, r: held(spot) ? spot.by!.radius : ALLIES.tank.radius }));
  let best = null, least = Infinity;
  for (const spot of spots) {
    if (held(spot) || !spot.sees.includes(ally.type)) continue;
    const cost = Math.abs(spot.t - side) * STANDS.front + ranks.indexOf(spot.row) * STANDS.rank * 2 - (tank && spot.kept ? STANDS.reserved : 0);
    if (cost < least && others.every((object) => dist2(object.s.x, object.s.y, spot.x, spot.y) > (ally.radius + object.r + room) ** 2)) [best, least] = [spot, cost];
  }
  return best;
}

function takeStand(world: World, ally: Ally) {
  const st = world.stands!, plan = st.plan!, side = sideFor(st, ally), spot = pick(plan, ally, side) ?? pick(plan, ally, side, -ally.radius) ?? plan.spots.reduce((near, spot) => (Math.abs(spot.t - side) < Math.abs(near.t - side) ? spot : near));
  spot.by = ally;
  ally.mode = 'stand';
  Object.assign(ally.ai, { stand: spot, group: st.group, postX: spot.x, postY: spot.y, way: plan.ways[spot.sector], nears: false, stuckN: 0 });
}

/** Can it walk straight to its place from here, or is it where the way there ends? Up to then it keeps to that way: from up on a wall one sees where one cannot walk. */
function isNear(world: World, { x: positionX, y: positionY, radius, ai }: Ally, { goals }: Formation) {
  const spot = ai.stand!;
  const distance = Math.hypot(spot.x - positionX, spot.y - positionY), count = Math.ceil(distance / STANDS.step), goal = goals[spot.sector];
  if (dist2(positionX, positionY, goal.x, goal.y) < STANDS.near ** 2) return true;
  for (let slot = 1; slot < count; slot++) if (overlapsObstacle(
    world.map, positionX + ((spot.x - positionX) * slot) / count,
    positionY + ((spot.y - positionY) * slot) / count, radius
  )) return false;
  return true;
}

/** The places are worked out in one step, and then the ways to them grow a little every step until they reach the village, from which everybody comes. */
function plotAhead(world: World, st: Stands) {
  if (!st.plan) return void (st.plan = planOf(world));
  const { arena: { w: width, h: height } } = world, { square: [offsetX, offsetY] } = FINALE.returned;
  for (const way of Object.values(st.plan.ways)) if (!way.ready(offsetX * width, offsetY * height)) return;
}

/** Everybody but the crews at the guns, who have posts of their own (posts.ts), and those the fleet drops beside the player has a place on the line. */
export function updateStands(world: World) {
  const st = world.stands!;
  st.tick++;
  plotAhead(world, st);
  for (const ally of world.allies) {
    if (ally.dead || ally.crew || ally.guard || ally.ai.booked) continue;
    if (!ally.ai.stand) takeStand(world, ally);
    if (!ally.ai.nears && (ally.id + st.tick) % STANDS.every === 0) ally.ai.nears = isNear(world, ally, st.plan!);
  }
}
