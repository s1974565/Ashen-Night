// The breakthrough (config/breach.js): the swarm holds three walls, the player breaks through one after another to the large base behind them.
// A gate of theirs (world.barriers) is shut by a screen its furnaces feed; with the last furnace of one gate the whole line gives way.
// Shots, strikes and the swarm itself pass a screen, nobody else does (world.frontier, sim/sites.js).
// world.breach: {lines [{name, y, gates, counter}], index (the line that stands; past the last: the base lies open), lull (s without anything
// new after one fell, the next furnaces still covered; then they lie open and the assault `counter` answers), base (of world.bases)}.
// Events: lineBreak {index, name, next, x, y, last}, barrierTouch {x, y}, and those of furnaces and bases.
import { BREACH, STRIKES } from '../../config/index.js';
import { quicken } from '../calls.js';
import { gainReinforcement } from '../perks.js';
import { earn } from '../salvage.js';
import { addStation } from '../supply.js';
import { startAssault } from './assault.js';
import { burning, furnacesOf, tendFurnaces } from './furnaces.js';
import { digIn } from './garrison.js';
import { manPosts, mountGuns } from './posts.js';

const B = BREACH, SOUTH = Math.PI / 2;

/** The line that stands in the way, or undefined once all are broken. */
export const wallOf = (world) => world.breach.lines[world.breach.index];
/** Nothing new sets off right after a line has fallen. */
export const isRegrouping = (world) => world.breach?.lull > 0;
export const linesBroken = (world) => world.breach.index;
export const breachDone = (world) => world.breach.base.state === 'done';

/** Score for each line, for the base and how soon it fell, and for the dawn. */
export function breachBonus(world) {
  const { line, base, dawn, par, perSecond } = B.score;
  const swift = world.metAt === null ? 0 : Math.max(0, Math.round((par - world.metAt) * perSecond));
  return line * linesBroken(world) + (breachDone(world) ? base + swift : 0) + (world.dawn ? dawn : 0);
}

/** A gate of the swarm's: looks like a site (sim/sites.js) and is none, its hp are those of its furnaces. `dead` once it lies open. */
function raiseGate(world, { name, x, force }, { y, line }) {
  const gate = {
    kind: 'gate', hostile: true, name, x, y, half: B.gate.half, radius: B.gate.thick, line, dead: false, sealed: line > 0, flash: 0,
    furnaces: [], lit: 0, hp: 0, maxHp: 0,
  };
  gate.furnaces = furnacesOf(digIn(world, gate, force, { face: SOUTH }));
  gate.lit = gate.furnaces.length;
  gate.hp = gate.maxHp = gate.furnaces.reduce((sum, f) => sum + f.maxHp, 0);
  for (const f of gate.furnaces) f.screened = gate.sealed;
  world.barriers.push(gate);
  return gate;
}

/** After the bases: the large one is what all of this is about, and keeps its raids to itself until it lies open. */
export function setupBreach(world) {
  const lines = B.lines.map(({ name, y, gates, counter }, line) => ({ name, y, counter, gates: gates.map((g) => raiseGate(world, g, { y, line })) }));
  world.breach = { lines, index: 0, lull: 0, base: world.bases[0], counter: 0, touchT: 0 };
  world.breach.base.raidT = Infinity;
  for (const f of world.breach.base.furnaces) f.screened = true;
  faceWall(world);
  unseal(world);
}

/** Where the swarm comes from and how far the player's side can go, by the wall that stands. */
function faceWall(world) {
  const wall = wallOf(world);
  world.heads = wall ? wall.gates.map((g) => [g.x, wall.y - B.headStart]) : B.baseHeads;
  world.frontier = wall ? wall.y + B.gate.thick : null;
}

/** The next furnaces can be shot at: those of the wall that stands, or the base's once all are down. */
function unseal(world) {
  const wall = wallOf(world);
  for (const g of wall?.gates ?? [world.breach.base]) {
    g.sealed = false;
    for (const f of g.furnaces) f.screened = false;
  }
}

/** A gate broken through is the player's: a camp to fall back on. */
function pitchCamp(world, gate) {
  const { rally, turrets, crew, station } = B.camp;
  world.rally = [gate.x, gate.y + rally];
  mountGuns(world, gate, turrets);
  manPosts(world, { sites: [gate], crew, rally: world.rally });
  addStation(world, { ...STRIKES.resupply, ...station }, ...world.rally);
}

/** `gate` lies open and its whole line gives way: what guarded it dies (garrison.js), and whatever was on its way is thrown into confusion. */
function breakLine(world, gate) {
  const b = world.breach, wall = wallOf(world), R = B.reward;
  for (const g of wall.gates) Object.assign(g, { dead: true, hp: 0 });
  b.index++;
  b.lull = B.lull;
  if (!world.horde) { // the last wave before dawn comes, whatever falls
    world.assault = null;
    world.musters.length = 0;
  }
  faceWall(world);
  pitchCamp(world, gate);
  if (!wallOf(world)) b.base.raidT = B.baseRaid;
  gainReinforcement(world, R.reinforce);
  quicken(world, R.cooldownCut);
  earn(world, 'bases', R.salvage);
  b.counter = wall.counter;
  world.events.emit('lineBreak', { index: b.index, name: wall.name, next: wallOf(world)?.name ?? b.base.name, x: gate.x, y: gate.y, last: !wallOf(world) });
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
  if (b.touchT || world.frontier === null || p.y > world.frontier + p.radius + 1) return;
  b.touchT = B.touch;
  world.events.emit('barrierTouch', { x: p.x, y: world.frontier });
}

export function updateBreach(world, dt) {
  const b = world.breach, wall = wallOf(world);
  for (const g of world.barriers) g.flash = Math.max(0, g.flash - dt);
  feelScreen(world, dt);
  if (b.lull > 0) {
    b.lull = Math.max(0, b.lull - dt);
    if (!b.lull) {
      unseal(world);
      if (!world.horde) startAssault(world, b.counter);
    }
  }
  if (!wall) return;
  for (const g of wall.gates) tendGate(world, g);
  const open = wall.gates.find((g) => !burning(g));
  if (open) breakLine(world, open);
}
