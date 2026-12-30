import type { Point } from '../../core/math.ts';
import type { Ally, Pair, Sentry, World } from '../types.ts';
import type { Breakthrough, Gate, Wave } from './types.ts';
// The breakthrough (config/missions/breach.ts): the swarm holds three walls, the player breaks through one after another to the large base behind them.
// Over a gate of theirs (world.barriers) and its furnaces stands a shield (sim/shields.ts) that keeps out the player's side and all its fire until it is shot down; it alone, the other gates
// have their own. Then the way in is free as far as the next wall (world.frontier, sim/sites.ts), and with its last furnace that gate opens. The first of a wall to open breaks the line; the others
// hold until their own furnaces are out. A roof that strikes burst on (world.roof, sim/roof.ts) begins well before
// the first wall, over the shields of its gates, and some way behind each of the others; with each gate a panel of it falls, soon after.
// Every gate that opens becomes a camp of the player's: guns, a crew, supplies and a tank or two by carrier. Two more come down beside the player at the start and go with them.
// The field before each wall has bases of its own, and what comes grows with every wall (the mission's `stages`); squads for the
// player's side drop at the camps of the foremost line that is held (camps.ts), more of them at once with the gates (BREACH.squads), and push on toward world.breach.aims by themselves (sim/squad/push.ts).
// world.breach: {lines [{name, y, gates, bases}], index (the line that stands; past the last: the base lies open), lull (s without anything
// new after one fell, nothing wears the next shields yet; then they can be shot down and an assault answers), base (the large one, of world.bases),
// assaultT, bigT, dropT, tankT (s to the next assault and group of big machines, to the next of the first squads and until the carriers with the player's own tanks set out), tanks (how many of the night's have set out), spare (those in reserve, counted like the squads: relief.ts), opening (how many of the first squads are still to come), due [{gate, first}] (open gates that have no camp yet), camps, lookT (s to the next look at them; camps.ts), bigs (how many big groups came), colossusT (s to the next colossi; it stands still while a massif is about), colossi (how many turns of them were taken), ebbT (s for which a swarm that has spent itself still holds back, at most: press.ts), fieldT (s of fighting before the same wall or base), doneT (s since the large base fell), aims (what the push goes for)}.
// Events: lineBreak {index, name, next, x, y, left (gates of it still shut), last}, gateOpen {name, x, y} (a further gate of a broken wall), allyDrop {x, y, n} (the first squads), allyTank {x, y}, campUp {ids (of its barricades)}, barrierTouch {x, y}, scream {x, y}, screamAnswer {x, y}, and those of furnaces and bases.
import { isSpent } from './horde.ts';
import { BREACH, GIANT, RESERVES, campAt } from '../../config/index.ts';
import { nextShare, scaled } from '../../core/battle/heads.ts';
import { quicken } from '../calls.ts';
import { sendCarrier } from '../carriers.ts';
import { callOff } from '../crowd.ts';
import { onTheWay, squadNow, strengthOf } from '../squad/room.ts';
import { gainReinforcement } from '../perks.ts';
import { createRelief, sendSquad, updateRelief, refill } from './relief.ts';
import { isClear, raiseRoof, underSky } from '../roof.ts';
import { openRoof, updateRoof } from '../rooffall.ts';
import { earn } from '../salvage.ts';
import { dropShield, raiseShield } from '../shields.ts';
import { hasWay } from '../sites.ts';
import { giveStation } from '../supply.ts';
import { raiseCamp, stowCamps } from '../terrain.ts';
import { bringBosses } from './bosses.ts';
import { addCamp, landingPlace, watchCamps } from './camps.ts';
import { burning, furnacesOf, tendFurnaces } from './furnaces.ts';
import { digIn, postGuards } from './garrison.ts';
import { giantsAbout, rouseGiant } from './giant.ts';
import { manPosts, mountGuns } from './posts.ts';
import { press, sendColossi, surge } from './press.ts';

const SOUTH = Math.PI / 2;

const currentWall = ({ lines, index }: Breakthrough) => lines[index];
const basesAt = (breach: Breakthrough) => currentWall(breach)?.bases ?? [breach.base];

/** The line that stands in the way, or undefined once all are broken. */
export const wallOf = ({ breach }: World) => breach ? currentWall(breach) : undefined;
/** Nothing new sets off right after a line has fallen. */
export const isRegrouping = (world: World) => (world.breach?.lull ?? 0) > 0;

/** What comes while the wall stands. The final stage is the large base behind the walls. */
export function stageOf({ mission }: World, { index }: Breakthrough): Wave {
  const stage = mission.stages?.[index];
  if (!stage) throw new Error(`Missing breakthrough stage ${index}`);
  return stage;
}

/** The swarm has spent itself and draws breath (press.ts): no stream either. */
export const isEbbing = (world: World) => (world.breach?.ebbT ?? 0) > 0;
export const fieldBases = ({ breach }: World) => breach ? basesAt(breach) : [];
export const breachDone = ({ breach }: World) => breach?.base.state === 'done';

/** Score for each line, for the base and how soon it fell, and for the dawn. */
export function breachBonus(world: World, breach: Breakthrough) {
  const { line, base, dawn, par, perSecond } = BREACH.score;
  const swift = world.metAt === null ? 0 : Math.max(0, Math.round((par - world.metAt) * perSecond));
  return line * breach.index + (breachDone(world) ? base + swift : 0) + (world.dawn ? dawn : 0);
}

/** A gate of the swarm's: looks like a site (sim/sites.ts) and is none, its hp are those of its furnaces; under a shield, as a base is. `dead` once it lies open. */
function raiseGate(world: World, { name, x: positionX, force }: typeof BREACH.lines[number]["gates"][number], { y: positionY, line, shield }: { y: number, line: number, shield: number }) {
  const gate: Gate = {
    id: world.nextId++, state: 'active', size: 'gate',
    def: { shield: { ...BREACH.shield, hp: shield } }, shield: null,
    kind: 'gate', hostile: true, name, x: positionX, y: positionY,
    half: BREACH.gate.half, rot: 0, radius: BREACH.gate.thick,
    line, dead: false, sealed: line > 0, flash: 0,
    furnaces: [], lit: 0, hp: 0, maxHp: 0,
  };
  gate.furnaces = furnacesOf(digIn(world, gate, force, { face: SOUTH }));
  for (const enemy of gate.furnaces) enemy.hp = enemy.maxHp = BREACH.furnace * world.diff.enemyHp;
  gate.lit = gate.furnaces.length;
  gate.hp = gate.maxHp = gate.furnaces.reduce((sum, enemy) => sum + enemy.maxHp, 0);
  raiseShield(world, gate).locked = gate.sealed;
  world.barriers.push(gate);
  return gate;
}

/** After the bases (BREACH_RECIPE lists them in this order): the large one is what all of this is about. Each keeps its raids to itself until its field is reached. */
export function setupBreach(world: World) {
  const [base, ...outposts] = world.bases;
  const lines = BREACH.lines.map(({ name, y: positionY, gates, shield, bases }, line) => ({
    name, y: positionY, gates: gates.map((group) => raiseGate(world, group, { y: positionY, line, shield })), bases: outposts.splice(0, bases.length),
  }));
  const { tanks } = BREACH.squads;
  const breakthrough: Breakthrough = {
    lines, index: 0, lull: 0, base, touchT: 0,
    assaultT: BREACH.press[0], bigT: BREACH.press[1], dropT: BREACH.squads.first,
    opening: squadsAt(0), tankT: BREACH.tankAtStart.after, tanks: 0,
    spare: createRelief(scaled(tanks.charges, world.swarm), tanks.refill),
    bigs: 0, due: [], camps: [], lookT: 0, colossusT: BREACH.colossi.begin,
    colossi: 0, escorted: false, last: null, ebbT: 0, fieldT: 0, doneT: 0,
  };
  world.breach = breakthrough;
  for (const base of world.bases) {
    base.raids = base.raidT = Infinity; // without end, once their field is reached
  }
  for (const enemy of base.furnaces) enemy.screened = true;
  if (base.shield) base.shield.locked = true;
  const charges: Record<string, number> = BREACH.squads.charges;
  world.relief = createRelief(charges[world.difficulty], BREACH.squads.refill);
  breakthrough.aims = aims(breakthrough);
  stowCamps(world.map);
  raiseRoof(world);
  faceWall(world, breakthrough);
  openField(world, breakthrough);
  unseal(breakthrough);
}

/** The player's side gets as far as the first wall whose gates are all under their shields. */
function setFrontier(world: World, breakthrough: Breakthrough) {
  const wall = breakthrough.lines.find((wall) => !hasWay(wall));
  world.frontier = wall ? wall.y + BREACH.gate.thick : null;
}

/** Where the swarm comes from and how far the player's side can go, by the wall that stands. */
function faceWall(world: World, breakthrough: Breakthrough) {
  const wall = currentWall(breakthrough);
  world.heads = wall ? wall.gates.map((gate) => [gate.x, wall.y - BREACH.headStart]) : BREACH.baseHeads;
  setFrontier(world, breakthrough);
}

/** The bases of this field put out their guards and send raids from now on. */
function openField(world: World, breakthrough: Breakthrough) {
  for (const base of basesAt(breakthrough)) {
    if (base.state === 'done') continue;
    postGuards(world, base);
    base.raidT = world.rng.range(...BREACH.raidAfter);
  }
}

/** What comes next can be shot at: the shields of the wall that stands, or the base's furnaces once all are down. */
function unseal(breakthrough: Breakthrough) {
  const wall = currentWall(breakthrough);
  for (const gate of wall?.gates ?? []) {
    gate.sealed = false;
    if (gate.shield) gate.shield.locked = false;
  }
  if (!wall) for (const enemy of breakthrough.base.furnaces) enemy.screened = false;
}

/** Where machines come down at the camp around {x, y}: behind it, or as near as there is open sky. */
const rallyOf = (world: World, { x: positionX, y: positionY }: Point) => underSky(world, positionX, positionY + BREACH.rally);

/** Nothing more is brought up to these guns: from now on what they fire is gone. */
function countRounds(guns: Sentry[]) {
  for (const sentry of guns) {
    sentry.def = { ...sentry.def, refills: true };
    if (sentry.def.rate === undefined) throw new Error('Camp gun has no firing rate');
    sentry.ammo = sentry.maxAmmo = Math.round(sentry.def.rate * BREACH.lastRounds);
  }
}

/** The place around {x, y} is the player's: barricades come up, guns and a crew hold it. kit: of BREACH.camps; veterans: who of the crews so far moves up to it. */
function pitchCamp(world: World, { x: positionX, y: positionY }: Point, { turrets, crew }: typeof BREACH.camps[number], veterans?: Ally[]) {
  const up = raiseCamp(world.map, campAt(positionX, positionY));
  const guns = mountGuns(world, { x: positionX, y: positionY }, turrets, BREACH.guns);
  if (breachDone(world)) countRounds(guns);
  manPosts(world, { sites: [{ x: positionX, y: positionY }], crew, rally: rallyOf(world, { x: positionX, y: positionY }), veterans });
  world.events.emit('campUp', { x: positionX, y: positionY, ids: up.map((obstacle) => obstacle.id) });
}

/** The camp the push sets out from, once the world has its allies. */
export function pitchFirstCamp(world: World) {
  pitchCamp(world, BREACH.start, BREACH.camps[0]);
  addCamp(world, BREACH.start, -1, rallyOf(world, BREACH.start));
}

/** What the machines on the push go for next: the bases of the field, then the gates of the wall, then the large base. */
function aims(breakthrough: Breakthrough) {
  const near = basesAt(breakthrough).filter((base) => base.state !== 'done');
  return near.length ? near : currentWall(breakthrough)?.gates ?? [];
}

/** `gate` lies open: what guarded it dies (garrison.ts), and the player's side sets up a camp there as soon as nothing more comes down on it (settle). The first of the wall that stands breaks the line. */
function openGate(world: World, breakthrough: Breakthrough, gate: Gate) {
  const first = gate.line === breakthrough.index;
  Object.assign(gate, { dead: true, hp: 0 });
  if (gate.shield) dropShield(world, gate);
  openRoof(world, gate.line, breakthrough.lines[gate.line].gates.indexOf(gate), gate.x);
  if (first) breakLine(world, breakthrough, gate);
  else world.events.emit('gateOpen', { name: gate.name, x: gate.x, y: gate.y });
  breakthrough.due.push({ gate, first });
}

/** The camps of open gates whose sky is clear: each of its line, with supplies and a tank or two, which come down further back while the swarm fills it. The crews move up to the first gate of a wall; at a further one a crew of its own comes. */
function settle(world: World, breakthrough: Breakthrough) {
  breakthrough.due = breakthrough.due.filter(({ gate, first }) => {
    if (!isClear(world, gate.x, gate.y)) return true;
    const rally = rallyOf(world, gate), kit = BREACH.camps[gate.line + 1];
    pitchCamp(world, gate, kit, first ? undefined : []);
    giveStation(world, BREACH.station, ...rally);
    const { lost } = addCamp(world, gate, gate.line, rally), place = lost ? landingPlace(world) : rally;
    const count = ('tanks' in kit ? kit.tanks : undefined) ?? 1;
    let sent = false;
    for (let slot = 0; slot < count; slot++) {
      if (sendTank(world, breakthrough, ...place, 'push')) sent = true;
    }
    if (sent) world.events.emit('allyTank', { x: place[0], y: place[1] });
    return false;
  });
}

/** The way through the wall is free at `gate`: the fight moves on, and whatever was on its way is thrown into confusion. */
function breakLine(world: World, breakthrough: Breakthrough, gate: Gate) {
  const wall = breakthrough.lines[gate.line], REWARD = BREACH.reward;
  for (const base of wall.bases) base.raidT = Infinity; // the fight has moved on
  breakthrough.index++;
  breakthrough.lull = BREACH.lull;
  breakthrough.fieldT = 0;
  if (!world.horde) { // the last wave before dawn comes, whatever falls
    world.assault = null;
    callOff(world);
  }
  faceWall(world, breakthrough);
  openField(world, breakthrough);
  rouseGiant(world, breakthrough.index);
  if (!currentWall(breakthrough) && breakthrough.base.shield) breakthrough.base.shield.locked = false;
  gainReinforcement(world, REWARD.reinforce);
  quicken(world, REWARD.cooldownCut);
  earn(world, 'bases', REWARD.salvage);
  breakthrough.assaultT = breakthrough.bigT = 0; // what answers it, as soon as the lull is over
  world.events.emit('lineBreak', { index: breakthrough.index, name: wall.name, next: currentWall(breakthrough)?.name ?? breakthrough.base.name, x: gate.x, y: gate.y,
    left: wall.gates.filter((gate) => !gate.dead).length, last: !currentWall(breakthrough) });
}

function tendGate(world: World, gate: Gate) {
  const hp = gate.furnaces.reduce((sum, enemy) => sum + (enemy.dead ? 0 : enemy.hp), 0);
  if (hp < gate.hp) gate.flash = 0.12;
  gate.hp = hp;
  tendFurnaces(world, gate);
}

/** Sparks where the player leans on a wall that lets nobody over it. */
function feelScreen(world: World, breakthrough: Breakthrough, deltaTime: number) {
  const player = world.player;
  breakthrough.touchT = Math.max(0, breakthrough.touchT - deltaTime);
  if (breakthrough.touchT) return;
  if (world.frontier === null || player.y > world.frontier + player.radius + 1) return;
  breakthrough.touchT = BREACH.touch;
  world.events.emit('barrierTouch', { x: player.x, y: world.frontier });
}

/** How many tanks of the player's side stand or are on their way. */
const tanks = ({ allies, toBring, carriers }: World) => [
  ...allies.filter((ally) => !ally.dead), ...toBring.list,
  ...carriers.filter((carrier) => carrier.job === 'bring' && !carrier.down)
].filter(({ type }) => type === BREACH.tank).length;

/** The tanks that come along with a squad from the reserve while too few stand. */
function sendSpare(world: World, breakthrough: Breakthrough, [positionX, positionY]: Pair) {
  const { spare, index } = breakthrough;
  const { keep, atOnce } = BREACH.squads.tanks;
  const wanted = scaled(limitAt(keep, index), world.swarm);
  const count = Math.min(wanted - tanks(world), atOnce, spare.charges);
  if (count <= 0) return;
  spare.charges -= count;
  for (let index = 0; index < count; index++) sendCarrier(world, BREACH.tank, positionX, positionY, -SOUTH, 'push');
  world.events.emit('allyTank', { x: positionX, y: positionY });
}

/** The next tank of the night sets out, or as many as the player's setting makes of it by now: it may be none, or two. True if any does. */
function sendTank(world: World, breakthrough: Breakthrough, positionX: number, positionY: number, mode: 'push' | 'follow') {
  const count = nextShare(breakthrough.tanks++, 1, world.swarm);
  for (let index = 0; index < count; index++) sendCarrier(world, BREACH.tank, positionX, positionY, -SOUTH, mode);
  return count > 0;
}

/** The squads that the night begins with, one after the other; no reserve pays for them. */
function sendFirst(world: World, breakthrough: Breakthrough) {
  const count = breakthrough.opening * strengthOf(squadNow(world, BREACH.squads.squad).force), [positionX, positionY] = sendSquad(world, BREACH.squads.squad);
  if (breakthrough.opening === squadsAt(0)) world.events.emit('allyDrop', { x: positionX, y: positionY, n: count });
  breakthrough.dropT = --breakthrough.opening ? RESERVES.gap : 0;
}

/** How many squads are on the push at most while so many gates are open. */
const squadsAt = (open: number) => limitAt(BREACH.squads.atOnce, open);

function limitAt(limits: readonly (readonly number[])[], open: number) {
  // Both progressions start at zero.
  let limit = limits[0][1];
  for (const [threshold, count] of limits) if (open >= threshold) limit = count;
  return limit;
}

/** Machines that the squads on the push are short of, not counting those that are on their way. */
function missing(world: World, breakthrough: Breakthrough) {
  const open = breakthrough.lines.reduce((count, wall) => count + wall.gates.filter((gate) => gate.dead).length, 0);
  const there = world.allies.filter((ally) => !ally.dead && ally.mode === 'push' && ally.type !== BREACH.tank).length;
  return squadsAt(open) * strengthOf(squadNow(world, BREACH.squads.squad).force) - there - onTheWay(world, (beacon) => beacon.brings?.mode === 'push');
}

/** The player's own tanks and the first squads set out soon after the player lands; from then on the reserve makes up for who falls. */
function reinforce(world: World, breakthrough: Breakthrough, deltaTime: number) {
  const { player } = world;
  if (breakthrough.tankT > 0 && (breakthrough.tankT -= deltaTime) <= 0) {
    // Only later arrivals announce allyTank.
    for (const beside of BREACH.tankAtStart.beside) sendTank(world, breakthrough, player.x + beside, player.y, 'follow');
  }
  if (breakthrough.dropT > 0 && (breakthrough.dropT -= deltaTime) <= 0) sendFirst(world, breakthrough);
  refill(breakthrough.spare, deltaTime);
  const place = breakthrough.opening ? null : updateRelief(world, deltaTime, BREACH.squads.squad, missing(world, breakthrough), landingPlace);
  if (place) sendSpare(world, breakthrough, place);
}

/** The large base has fallen: what lay under it cries out, and from beyond the horizon others answer. */
function outcry(world: World, breakthrough: Breakthrough, deltaTime: number) {
  const { after, answer, hold } = BREACH.scream, before = breakthrough.doneT;
  if (!breachDone(world)) return;
  if (!before) {
    world.held += hold;
    const guns: Sentry['def'][] = Object.values(BREACH.guns);
    countRounds(world.sentries.filter(({ def }) => guns.includes(def)));
  }
  breakthrough.doneT += deltaTime;
  const { x: positionX, y: positionY } = breakthrough.base, passed = (time: number) => before < time && breakthrough.doneT >= time;
  if (passed(after)) world.events.emit('scream', { x: positionX, y: positionY - breakthrough.base.r });
  if (passed(answer)) world.events.emit('screamAnswer', { x: positionX, y: positionY });
}

/** What the swarm has left of its strength after t s before the same wall or base (BREACH.wane). */
function strengthLeft(time: number) {
  const { after, every, step, most } = BREACH.wane;
  return time < after ? 1 : 1 - Math.min(most, step * (1 + Math.floor((time - after) / every)));
}

/** As the massifs come so do so many colossi beside them, once, unless one still walks. */
function escort(world: World, breakthrough: Breakthrough) {
  if (breakthrough.escorted || !world.bigEnemies.some((enemy) => enemy.type === GIANT.enemy && !enemy.dead)) return;
  breakthrough.escorted = true;
  if (!world.bigEnemies.some((enemy) => enemy.type === 'colossus' && !enemy.dead)) bringBosses(world, 'colossus', BREACH.colossi.escort);
}

/** The last assault brings colossi of its own, until all of it is out. */
function withHorde(world: World, breakthrough: Breakthrough, deltaTime: number) {
  if (!breakthrough.last) breakthrough.last = { colossusT: BREACH.colossi.last.begin, colossi: 0 };
  if (!isSpent(world)) sendColossi(world, breakthrough.last, BREACH.colossi.last, deltaTime);
}

export function updateBreach(world: World, breakthrough: Breakthrough, deltaTime: number) {
  updateRoof(world, deltaTime);
  for (const gate of world.barriers) gate.flash = Math.max(0, gate.flash - deltaTime);
  setFrontier(world, breakthrough);
  outcry(world, breakthrough, deltaTime);
  breakthrough.aims = aims(breakthrough);
  feelScreen(world, breakthrough, deltaTime);
  watchCamps(world, deltaTime);
  reinforce(world, breakthrough, deltaTime);
  if (breakthrough.lull > 0) {
    breakthrough.lull = Math.max(0, breakthrough.lull - deltaTime);
    if (!breakthrough.lull) unseal(breakthrough);
  } else if (!world.horde) {
    const left = strengthLeft(breakthrough.fieldT += deltaTime);
    const stage = stageOf(world, breakthrough);
    if (surge(world, breakthrough, stage, deltaTime, left) && !breachDone(world)) {
      press(world, breakthrough, stage, deltaTime, left);
    }
  }
  if (giantsAbout(world)) {
    Object.assign(breakthrough, { colossusT: BREACH.colossi.late.begin, colossi: 0 }); // none while a massif is about, and then the clock starts anew
    escort(world, breakthrough);
  } else if (world.horde) withHorde(world, breakthrough, deltaTime);
  else if (!breachDone(world)) sendColossi(world, breakthrough, breakthrough.escorted ? BREACH.colossi.late : BREACH.colossi, deltaTime);
  for (const gate of world.barriers) {
    if (gate.dead || gate.sealed) continue;
    tendGate(world, gate);
    if (!burning(gate)) openGate(world, breakthrough, gate);
  }
  settle(world, breakthrough);
}
