import type { Point } from '../../core/math.ts';
import type { Pair, Sentry, World } from '../types.ts';
import type { Breakthrough, Gate, Wave } from './types.ts';
// The first gate to open breaks a line. Each cleared gate becomes a rally point once the roof above it falls.
// The last field is won when the fortress and both flanking nests have fallen.
import { isSpent } from './horde.ts';
import { BREACH, DEFENCE, RESERVES, campAt } from '../../config/index.ts';
import { nextShare, scaled, taken } from '../../core/battle/heads.ts';
import { spawnAlly } from '../allies.ts';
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
import { addCamp, landingPlace, watchCamps } from './camps.ts';
import { burning, furnacesOf, tendFurnaces } from './furnaces.ts';
import { digIn, postGuards } from './garrison.ts';
import { rouseGiant } from './giant.ts';
import { mountGuns } from './posts.ts';
import { press, sendColossi } from './press.ts';

const SOUTH = Math.PI / 2;
const approaches = BREACH.baseHeads.map(([x, y]) => ({ kind: 'approach' as const, x, y }));

const currentWall = ({ lines, index }: Breakthrough) => lines[index];
const basesAt = (breach: Breakthrough, index = breach.index) => breach.lines[index]?.bases ?? breach.finalBases;

/** The line that stands in the way, or undefined once all are broken. */
export const wallOf = ({ breach }: World) => breach ? currentWall(breach) : undefined;
/** Nothing new sets off right after a line has fallen. */
export const isRegrouping = (world: World) => (world.breach?.lull ?? 0) > 0;

/** What comes while the wall stands. The last field holds the central base and its flanks. */
export function stageOf({ mission }: World, { index }: Breakthrough): Wave {
  const stage = mission.stages?.[index];
  if (!stage) throw new Error(`Missing breakthrough stage ${index}`);
  return stage;
}

export const fieldBases = ({ breach }: World) => breach ? basesAt(breach) : [];
export const breachDone = ({ breach }: World) => !!breach && breach.finalBases.every((base) => base.state === 'done');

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
  gate.lit = gate.furnaces.length;
  gate.hp = gate.maxHp = gate.furnaces.reduce((sum, enemy) => sum + enemy.maxHp, 0);
  raiseShield(world, gate).locked = gate.sealed;
  world.barriers.push(gate);
  return gate;
}

/** After the bases (BREACH_RECIPE lists them in this order): the large one is what all of this is about. */
export function setupBreach(world: World) {
  const [base, ...outposts] = world.bases;
  const lines = BREACH.lines.map(({ name, y: positionY, gates, shield, bases }, line) => ({
    name, y: positionY, gates: gates.map((group) => raiseGate(world, group, { y: positionY, line, shield })), bases: outposts.splice(0, bases.length),
  }));
  const { tanks, charges, refill: refillTime } = BREACH.squads;
  const breakthrough: Breakthrough = {
    lines, index: 0, lull: 0, base, finalBases: [base, ...outposts],
    assaultT: BREACH.press[0], bigT: BREACH.press[1], dropT: BREACH.squads.first,
    opening: squadsAt(0), tankT: BREACH.tankAtStart.after, tankGrants: 0,
    spare: createRelief(scaled(tanks.charges, world.swarm), tanks.refill),
    bigs: 0, due: [], camps: [], lookT: 0, colossusT: BREACH.colossi.begin,
    colossi: 0, late: false, last: null, fieldT: 0, doneT: 0,
  };
  world.breach = breakthrough;
  for (const enemy of base.furnaces) enemy.screened = true;
  if (base.shield) base.shield.locked = true;
  world.relief = createRelief(charges, refillTime);
  breakthrough.aims = aims(breakthrough);
  stowCamps(world.map);
  raiseRoof(world);
  faceWall(world, breakthrough);
  openField(world, breakthrough);
  unseal(breakthrough);
}

/** Allied units can advance up to the first line with all shields intact. */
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

/** Guards join on their own line. Nests start raiding one line ahead and stay active. */
function openField(world: World, breakthrough: Breakthrough) {
  for (const base of basesAt(breakthrough)) {
    if (base.state === 'done') continue;
    base.canRaid = true;
    postGuards(world, base);
  }
  if (currentWall(breakthrough)) {
    for (const base of basesAt(breakthrough, breakthrough.index + 1)) base.canRaid = base.state !== 'done';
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

function pitchCamp(world: World, site: Point, { turrets, crew }: typeof BREACH.camps[number]) {
  const { x, y } = site;
  const up = raiseCamp(world.map, campAt(x, y));
  const guns = mountGuns(world, site, turrets, BREACH.guns);
  if (breachDone(world)) countRounds(guns);
  const force = taken<readonly [string, number, number]>(crew, world.swarm, ([type]) => type, ([type, dx, dy]) => [type, dx, dy + DEFENCE.rank]);
  for (const [type, dx, dy] of force) spawnAlly(world, type, x + dx, y + dy, { mode: 'push', face: -SOUTH });
  world.events.emit('campUp', { x, y, ids: up.map((obstacle) => obstacle.id) });
}

/** The camp the push sets out from, once the world has its allies. */
export function pitchFirstCamp(world: World) {
  pitchCamp(world, BREACH.start, BREACH.camps[0]);
  addCamp(world, BREACH.start, -1, rallyOf(world, BREACH.start));
}

/** Squads clear each field, breach its gates, then defend the approaches to the last field. */
function aims(breakthrough: Breakthrough) {
  const near = basesAt(breakthrough).filter((base) => base.state !== 'done');
  return near.length ? near : currentWall(breakthrough)?.gates ?? approaches;
}

/** `gate` lies open: what guarded it dies (garrison.ts), and the player's side sets up a camp there as soon as nothing more comes down on it (settle). The first of the wall that stands breaks the line. */
function openGate(world: World, breakthrough: Breakthrough, gate: Gate) {
  const first = gate.line === breakthrough.index;
  Object.assign(gate, { dead: true, hp: 0 });
  if (gate.shield) dropShield(world, gate);
  openRoof(world, gate.line, breakthrough.lines[gate.line].gates.indexOf(gate), gate.x);
  if (first) breakLine(world, breakthrough, gate);
  else world.events.emit('gateOpen', { name: gate.name, x: gate.x, y: gate.y });
  breakthrough.due.push(gate);
}

const grantTanks = (world: World, breach: Breakthrough) => nextShare(breach.tankGrants++, 1, world.swarm);

function settle(world: World, breakthrough: Breakthrough) {
  breakthrough.due = breakthrough.due.filter((gate) => {
    if (!isClear(world, gate.x, gate.y)) return true;
    const rally = rallyOf(world, gate);
    pitchCamp(world, gate, BREACH.camps[gate.line + 1]);
    giveStation(world, BREACH.station, ...rally);
    const { lost } = addCamp(world, gate, gate.line, rally);
    sendTanks(world, lost ? landingPlace(world) : rally, grantTanks(world, breakthrough));
    return false;
  });
}

/** The way through the wall is free at `gate`: the fight moves on, and whatever was on its way is thrown into confusion. */
function breakLine(world: World, breakthrough: Breakthrough, gate: Gate) {
  const wall = breakthrough.lines[gate.line], REWARD = BREACH.reward;
  breakthrough.index++;
  breakthrough.lull = BREACH.lull;
  breakthrough.fieldT = 0;
  if (!world.horde) { // the last wave before dawn comes, whatever falls
    world.assault = null;
    callOff(world, { keepNests: true });
  }
  faceWall(world, breakthrough);
  openField(world, breakthrough);
  rouseGiant(world, breakthrough.index);
  if (!currentWall(breakthrough) && breakthrough.base.shield) breakthrough.base.shield.locked = false;
  gainReinforcement(world, REWARD.reinforce);
  quicken(world, REWARD.cooldownCut);
  earn(world, 'bases', REWARD.salvage);
  breakthrough.assaultN = 0;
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

/** How many tanks of the player's side stand or are on their way. */
const tanks = ({ allies, toBring, carriers }: World) => [
  ...allies.filter((ally) => !ally.dead), ...toBring.list,
  ...carriers.filter((carrier) => carrier.job === 'bring' && !carrier.down)
].filter(({ type }) => type === BREACH.tank).length;

function sendTanks(world: World, [x, y]: Pair, count: number) {
  if (count <= 0) return;
  for (let i = 0; i < count; i++) sendCarrier(world, BREACH.tank, x, y, -SOUTH, 'push');
  world.events.emit('allyTank', { x, y });
}

function sendSpare(world: World, { spare, tankGrants }: Breakthrough, place: Pair) {
  const { keep, atOnce } = BREACH.squads.tanks;
  const target = keep.findLast((count) => tankGrants >= count);
  if (!target || !spare.charges) return;
  const short = scaled(target, world.swarm) - tanks(world);
  if (short <= 0) return;
  const count = Math.min(short, atOnce, spare.charges);
  spare.charges -= count;
  sendTanks(world, place, count);
}

/** The squads that the night begins with, one after the other; no reserve pays for them. */
function sendFirst(world: World, breakthrough: Breakthrough) {
  const count = breakthrough.opening * strengthOf(squadNow(world, BREACH.squads.squad).force), [positionX, positionY] = sendSquad(world, BREACH.squads.squad);
  if (breakthrough.opening === squadsAt(0)) world.events.emit('allyDrop', { x: positionX, y: positionY, n: count });
  breakthrough.dropT = --breakthrough.opening ? RESERVES.gap : 0;
}

/** How many squads are on the push at most while so many gates are open. */
const squadsAt = (open: number) => BREACH.squads.atOnce.findLast(([threshold]) => open >= threshold)![1];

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
    const count = grantTanks(world, breakthrough);
    for (let i = 0; i < count; i++) {
      const offset = (i % 2 ? -1 : 1) * BREACH.tankAtStart.beside;
      sendCarrier(world, BREACH.tank, player.x + offset, player.y, -SOUTH, 'follow');
    }
  }
  if (breakthrough.dropT > 0 && (breakthrough.dropT -= deltaTime) <= 0) sendFirst(world, breakthrough);
  refill(breakthrough.spare, deltaTime);
  const place = breakthrough.opening ? null : updateRelief(world, deltaTime, BREACH.squads.squad, missing(world, breakthrough), landingPlace);
  if (place) sendSpare(world, breakthrough, place);
}

/** The last nest has fallen. The mine cries out and others answer. */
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
  watchCamps(world, deltaTime);
  reinforce(world, breakthrough, deltaTime);
  if (breakthrough.lull > 0) {
    breakthrough.lull = Math.max(0, breakthrough.lull - deltaTime);
    if (!breakthrough.lull) unseal(breakthrough);
  } else if (!world.horde && !breachDone(world)) {
    breakthrough.fieldT += deltaTime;
    press(world, breakthrough, stageOf(world, breakthrough), deltaTime, strengthLeft(breakthrough.fieldT));
  }
  if (world.horde) withHorde(world, breakthrough, deltaTime);
  else if (!breachDone(world)) {
    if (!breakthrough.late && world.giant?.state === 'gone') {
      Object.assign(breakthrough, { late: true, colossusT: BREACH.colossi.late.begin, colossi: 0 });
    }
    sendColossi(world, breakthrough, breakthrough.late ? BREACH.colossi.late : BREACH.colossi, deltaTime);
  }
  for (const gate of world.barriers) {
    if (gate.dead || gate.sealed) continue;
    tendGate(world, gate);
    if (!burning(gate)) openGate(world, breakthrough, gate);
  }
  settle(world, breakthrough);
}
