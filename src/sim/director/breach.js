// The breakthrough (config/breach.js): the swarm holds three walls, the player breaks through one after another to the large base behind them.
// A gate of theirs (world.barriers) is shut by a screen its furnaces feed; with its last furnace
// that gate opens, and it alone. The first of a wall to open breaks the line; the others hold until their own furnaces are out.
// Shots, strikes and the swarm itself pass a screen, nobody else does (world.frontier, sim/sites.js).
// Every gate that opens becomes a camp of the player's: guns, a crew, supplies and a tank by carrier.
// The field before each wall has bases of its own, and what comes grows with every wall (the mission's `stages`); fresh machines for the
// player's side drop at the rally point all the while and push on toward world.breach.aims by themselves (sim/squad/push.js).
// world.breach: {lines [{name, y, gates, bases}], index (the line that stands; past the last: the base lies open), lull (s without anything
// new after one fell, the next furnaces still covered; then they lie open and an assault answers), base (the large one, of world.bases),
// assaultT, bigT, dropT (s to the next assault, group of big machines and drop), bigs (how many of these came), aims (what the push goes for)}.
// Events: lineBreak {index, name, next, x, y, left (gates of it still shut), last}, gateOpen {name, x, y} (a further gate of a broken wall), allyDrop {x, y, n}, allyTank {x, y}, campUp {ids (of its barricades)}, barrierTouch {x, y}, and those of furnaces and bases.
import { BREACH, ENEMIES, STRIKES, campAt } from '../../config/index.js';
import { launchStrike, quicken } from '../calls.js';
import { sendCarrier } from '../carriers.js';
import { pushing } from '../squad/push.js';
import { gainReinforcement } from '../perks.js';
import { earn } from '../salvage.js';
import { stillShut } from '../sites.js';
import { addStation } from '../supply.js';
import { raiseCamp, stowCamps } from '../terrain.js';
import { spawnGroup } from './ambush.js';
import { startAssault } from './assault.js';
import { bosses } from './bosses.js';
import { burning, furnacesOf, tendFurnaces } from './furnaces.js';
import { digIn, postGuards } from './garrison.js';
import { rouseGiant } from './giant.js';
import { manPosts, mountGuns } from './posts.js';

const B = BREACH, SOUTH = Math.PI / 2;

/** The line that stands in the way, or undefined once all are broken. */
export const wallOf = (world) => world.breach.lines[world.breach.index];
/** Nothing new sets off right after a line has fallen. */
export const isRegrouping = (world) => world.breach?.lull > 0;
export const linesBroken = (world) => world.breach.index;
/** What comes while the wall that stands does: {rate, mix, size (the stream), assault, big}. */
export const stageOf = (world) => world.mission.stages[world.breach.index];
/** The bases of the field the fight is in: before the wall that stands, or the large one behind the last. */
export const fieldBases = (world) => wallOf(world)?.bases ?? [world.breach.base];
export const breachDone = (world) => world.breach.base.state === 'done';

/** Score for each line, for the base and how soon it fell, and for the dawn. */
export function breachBonus(world) {
  const { line, base, dawn, par, perSecond } = B.score;
  const swift = world.metAt === null ? 0 : Math.max(0, Math.round((par - world.metAt) * perSecond));
  return line * linesBroken(world) + (breachDone(world) ? base + swift : 0) + (world.dawn ? dawn : 0);
}

const toughen = (e, by) => { e.hp = e.maxHp *= by; };

/** A gate of the swarm's: looks like a site (sim/sites.js) and is none, its hp are those of its furnaces. `dead` once it lies open. */
function raiseGate(world, { name, x, force }, { y, line, tough }) {
  const gate = {
    kind: 'gate', hostile: true, name, x, y, half: B.gate.half, radius: B.gate.thick, line, dead: false, sealed: line > 0, flash: 0,
    furnaces: [], lit: 0, hp: 0, maxHp: 0,
  };
  gate.furnaces = furnacesOf(digIn(world, gate, force, { face: SOUTH }));
  gate.furnaces.forEach((f) => toughen(f, tough));
  gate.lit = gate.furnaces.length;
  gate.hp = gate.maxHp = gate.furnaces.reduce((sum, f) => sum + f.maxHp, 0);
  for (const f of gate.furnaces) f.screened = gate.sealed;
  world.barriers.push(gate);
  return gate;
}

/** After the bases (BREACH_RECIPE lists them in this order): the large one is what all of this is about. Each keeps its raids to itself until its field is reached. */
export function setupBreach(world) {
  const [base, ...outposts] = world.bases;
  const lines = B.lines.map(({ name, y, gates, tough, bases }, line) => ({
    name, y, gates: gates.map((g) => raiseGate(world, g, { y, line, tough })), bases: outposts.splice(0, bases.length),
  }));
  world.breach = { lines, index: 0, lull: 0, base, touchT: 0, assaultT: B.press[0], bigT: B.press[1], dropT: B.drop.first, bigs: 0 };
  for (const b of world.bases) {
    const { tough, raid, reward } = B.sizes[b.size];
    b.def = { ...b.def, raid: { ...b.def.raid, ...raid }, reward: { ...b.def.reward, ...reward } };
    b.raids = b.raidT = Infinity;
    for (const e of [b.core, ...b.furnaces]) toughen(e, tough);
  }
  for (const f of base.furnaces) f.screened = true;
  if (base.shield) base.shield.locked = true;
  world.breach.aims = aims(world);
  stowCamps(world.map);
  faceWall(world);
  openField(world);
  unseal(world);
}

/** Where the swarm comes from and how far the player's side can go, by the wall that stands. */
function faceWall(world) {
  const wall = wallOf(world);
  world.heads = wall ? wall.gates.map((g) => [g.x, wall.y - B.headStart]) : B.baseHeads;
  world.frontier = wall ? wall.y + B.gate.thick : null;
}

/** The bases of this field put out their guards and send raids from now on. */
function openField(world) {
  for (const base of fieldBases(world)) {
    if (base.state === 'done') continue;
    postGuards(world, base);
    base.raidT = world.rng.range(...B.raidAfter);
  }
}

/** The next furnaces can be shot at: those of the wall that stands, or the base's once all are down. */
function unseal(world) {
  const wall = wallOf(world);
  for (const g of wall?.gates ?? [world.breach.base]) {
    g.sealed = false;
    for (const f of g.furnaces) f.screened = false;
  }
}

/** Where machines come down at the camp around {x, y}. */
const rallyOf = ({ x, y }) => [x, y + B.rally];

/** The place around {x, y} is the player's: barricades come up, guns and a crew hold it. kit: of BREACH.camps; veterans: who of the crews so far moves up to it. */
function pitchCamp(world, { x, y }, { turrets, crew }, veterans) {
  const up = raiseCamp(world.map, campAt(x, y));
  mountGuns(world, { x, y }, turrets);
  manPosts(world, { sites: [{ x, y }], crew, rally: rallyOf({ x, y }), veterans });
  world.events.emit('campUp', { x, y, ids: up.map((o) => o.id) });
}

/** The camp the push sets out from, once the world has its allies. */
export function pitchFirstCamp(world) {
  world.rally = rallyOf(B.start);
  pitchCamp(world, B.start, B.camps[0]);
}

/** What the machines on the push go for next: the bases of the field, then the gates of the wall, then the large base. */
function aims(world) {
  const near = fieldBases(world).filter((b) => b.state !== 'done');
  return near.length ? near : wallOf(world)?.gates ?? [];
}

/**
 * `gate` lies open: what guarded it dies (garrison.js), and the player's side sets up a camp of its line there, with supplies and a tank. The
 * first of the wall that stands breaks the line, and the crews move up to it; at a further one a crew of its own comes.
 */
function openGate(world, gate) {
  const first = gate.line === world.breach.index;
  Object.assign(gate, { dead: true, hp: 0 });
  if (first) breakLine(world, gate);
  else world.events.emit('gateOpen', { name: gate.name, x: gate.x, y: gate.y });
  pitchCamp(world, gate, B.camps[gate.line + 1], first ? undefined : []);
  addStation(world, { ...STRIKES.resupply, ...B.station }, ...rallyOf(gate));
  sendTank(world, rallyOf(gate));
}

/** The way through the wall is free at `gate`: the fight moves on, the reinforcements drop there from now on, and whatever was on its way is thrown into confusion. */
function breakLine(world, gate) {
  const b = world.breach, wall = wallOf(world), R = B.reward;
  for (const base of wall.bases) base.raidT = Infinity; // the fight has moved on
  b.index++;
  b.lull = B.lull;
  if (!world.horde) { // the last wave before dawn comes, whatever falls
    world.assault = null;
    world.musters.length = 0;
  }
  faceWall(world);
  openField(world);
  world.rally = rallyOf(gate);
  rouseGiant(world, b.index);
  if (!wallOf(world) && b.base.shield) b.base.shield.locked = false;
  gainReinforcement(world, R.reinforce);
  quicken(world, R.cooldownCut);
  earn(world, 'bases', R.salvage);
  b.assaultT = b.bigT = 0; // what answers it, as soon as the lull is over
  world.events.emit('lineBreak', { index: b.index, name: wall.name, next: wallOf(world)?.name ?? b.base.name, x: gate.x, y: gate.y,
    left: wall.gates.filter((g) => !g.dead).length, last: !wallOf(world) });
}

function tendGate(world, gate) {
  const hp = gate.furnaces.reduce((sum, f) => sum + (f.dead ? 0 : f.hp), 0);
  if (hp < gate.hp) gate.flash = 0.12;
  gate.hp = hp;
  tendFurnaces(world, gate);
}

/** Sparks where the player leans on a screen. */
function feelScreen(world, dt) {
  const b = world.breach, p = world.player;
  b.touchT = Math.max(0, b.touchT - dt);
  if (b.touchT) return;
  const leansOn = (g) => stillShut(world, g) && Math.abs(p.y - g.y) <= g.radius + p.radius + 1 && Math.abs(p.x - g.x) < g.half + p.radius;
  const atWall = world.frontier !== null && p.y <= world.frontier + p.radius + 1, gate = !atWall && world.barriers.find(leansOn);
  if (!atWall && !gate) return;
  b.touchT = B.touch;
  world.events.emit('barrierTouch', { x: p.x, y: atWall ? world.frontier : gate.y + gate.radius });
}

/** The assaults and the big machines of this stage, one group after another; no more than its `bosses` at once, the giant among them. */
function press(world, dt) {
  const b = world.breach, { assault, big, bosses: most } = stageOf(world);
  b.assaultT -= dt;
  if (b.assaultT <= 0) {
    b.assaultT = assault.every;
    startAssault(world, assault.count, assault.mix);
  }
  b.bigT -= dt;
  if (b.bigT > 0) return;
  b.bigT = big.every;
  const [type, count] = big.groups[b.bigs++ % big.groups.length];
  if (!ENEMIES[type].boss || bosses(world).length < most) spawnGroup(world, type, count);
}

/** A carrier with the tank that an open gate brings. */
function sendTank(world, [x, y]) {
  sendCarrier(world, B.tank, x, y, -SOUTH, 'push');
  world.events.emit('allyTank', { x, y });
}

/** Pods with fresh machines for the push, while it has room for them (BREACH.drop). */
function reinforce(world, dt) {
  const b = world.breach, { every, waves } = B.drop, { force, pods, most } = waves[b.index];
  b.dropT -= dt;
  if (b.dropT > 0 || pushing(world) >= most) return;
  b.dropT = every;
  const [x, y] = world.rally;
  launchStrike(world, 'squad', x, y, 0, -1, { force, pods, mode: 'push' });
  world.events.emit('allyDrop', { x, y, n: Object.values(force).reduce((sum, n) => sum + n, 0) });
}

export function updateBreach(world, dt) {
  const b = world.breach;
  for (const g of world.barriers) g.flash = Math.max(0, g.flash - dt);
  b.aims = aims(world);
  feelScreen(world, dt);
  reinforce(world, dt);
  if (b.lull > 0) {
    b.lull = Math.max(0, b.lull - dt);
    if (!b.lull) unseal(world);
  } else if (!world.horde && !breachDone(world)) press(world, dt);
  for (const g of world.barriers) {
    if (g.dead || g.sealed) continue;
    tendGate(world, g);
    if (!burning(g)) openGate(world, g);
  }
}
