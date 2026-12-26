// The three-line defence (config/defence.js): gates that hold the swarm up, the turrets and machines that hold each line, and the
// way back from one line to the next. A stand is what has to be held at one time: the gates of a line, or at the very end the core.
// world.defence: {stands, index (the one held now), phase 'hold' | 'fallback', t (s since it began), total (s a fallback takes)}.
// Events: gateWarn {name, share, x, y}, lineFall {line, name, next, x, y, t}, lineReady {line, name}; the last one lost ends the night.
import { DEFENCE } from '../../config/index.js';
import { launchStrike, quicken } from '../calls.js';
import { gainReinforcement } from '../perks.js';
import { endSentry } from '../sentries.js';
import { addSite } from '../sites.js';
import { manPosts, mountGuns } from './posts.js';

const D = DEFENCE;

const alive = (s) => s.hp > 0;
export const standOf = (world) => world.defence.stands[world.defence.index];
/** Nothing new sets off while everybody falls back. */
export const isLull = (world) => world.defence?.phase === 'fallback';
/** How many of the walls still stand. */
export const linesHeld = (world) => Math.max(0, D.lines.length - world.defence.index);
/** Score for each line that never fell, and for the dawn. */
export const defenceBonus = (world) => (world.dawn ? D.score.dawn + D.score.line * linesHeld(world) : 0);

/** What a site may lose within one second. */
const lossLimit = (s) => s.maxHp * D.guard;

/** A site that has to be held: `guard` is what it may lose right now (damageStructure). */
function heldSite(world, spec) {
  const s = addSite(world, { ...spec, walled: true });
  s.guard = lossLimit(s);
  return s;
}

function lineStand(world, { name, y, hp, gates, turrets, crew }, i) {
  const sites = gates.map((g) => heldSite(world, { kind: 'gate', name: g.name, x: g.x, y, hp, half: D.gate.half, radius: D.gate.thick, sealed: i > 0 }));
  const heads = gates.map((g) => [g.x, y - D.headStart]);
  return { name, sites, heads, crew, sentries: sites.flatMap((s) => mountGuns(world, s, turrets)), rally: [world.arena.w / 2, y + D.rally] };
}

function coreStand(world, { kind, name, x, y, hp, radius, turrets, crew }, heads) {
  const site = heldSite(world, { kind, name, x, y, hp, radius, sealed: true });
  return { name, sites: [site], heads, crew, sentries: mountGuns(world, site, turrets), rally: [x, y + D.rally / 2] };
}

export function setupDefence(world) {
  const stands = D.lines.map((line, i) => lineStand(world, line, i));
  stands.push(coreStand(world, D.core, stands.at(-1).heads));
  world.defence = { stands, index: 0, phase: 'hold', t: 0, total: 0 };
  [world.heads, world.rally] = [stands[0].heads, stands[0].rally];
}

/** Put the crew of the line that is held at its posts. */
export const manStand = (world) => manPosts(world, standOf(world));

/** Every mech on its way to the player, or waiting for one, is wanted at the next stand: a reinforcement, or the one the pilot called. */
function moveMechs(world, [x, y]) {
  if (world.respawn) Object.assign(world.respawn, { x, y });
  for (const k of world.pickups) if (k.kind === 'mech') Object.assign(k, { x, y });
  for (const b of world.beacons) if (b.id === 'mechdrop') Object.assign(b, { x, y, tx: x, ty: y });
}

/** The line cannot be held: its guns are left behind, the ship shells the lost ground, and everybody has a while to reach the next stand. */
function fallBack(world, stand) {
  const d = world.defence, F = D.fallBack, next = d.stands[d.index + 1];
  for (const s of stand.sites) {
    s.hp = 0;
    launchStrike(world, F.cover.strike, s.x, s.y - F.cover.ahead, 1, 0);
  }
  for (const s of stand.sentries) endSentry(s, 'left');
  Object.assign(d, { index: d.index + 1, phase: 'fallback', t: 0, total: F.time[Math.min(d.index, F.time.length - 1)] });
  if (!world.horde) { // that one waits until the next stand is in the fight
    world.assault = null;
    world.musters.length = 0;
  }
  world.packs.pool = -1; // the next pack is quick to come
  world.rally = next.rally;
  moveMechs(world, next.rally);
  manStand(world);
  gainReinforcement(world, F.reinforce);
  quicken(world, F.cooldownCut);
  const [x, y] = next.rally;
  world.events.emit('lineFall', { line: d.index, name: stand.name, next: next.name, x, y, t: d.total });
}

/** Everybody has had time to reach it: the next stand is in the fight. */
function makeStand(world) {
  const d = world.defence, stand = standOf(world);
  Object.assign(d, { phase: 'hold', t: 0, total: 0 });
  for (const s of stand.sites) s.sealed = false;
  world.heads = stand.heads;
  world.events.emit('lineReady', { line: d.index + 1, name: stand.name });
}

/** What a gate may lose is dealt out over time; left alone it mends itself; the player hears of one that is going. */
function tendGate(world, s, dt) {
  const most = lossLimit(s);
  s.guard = Math.min(most, s.guard + most * dt);
  s.calm += dt;
  if (s.calm > D.repair.after) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * D.repair.rate * dt);
  const share = s.hp / s.maxHp, warned = D.warnAt.filter((w) => share <= w).length;
  if (warned > s.warned) world.events.emit('gateWarn', { name: s.name, share, x: s.x, y: s.y });
  s.warned = warned;
}

export function updateDefence(world, dt) {
  const d = world.defence, stand = standOf(world);
  d.t += dt;
  if (d.phase === 'fallback') {
    if (d.t >= d.total) makeStand(world);
    return;
  }
  if (stand.sites.every(alive)) for (const s of stand.sites) tendGate(world, s, dt);
  else if (d.index < d.stands.length - 1) fallBack(world, stand);
  else world.status = 'lost';
}
