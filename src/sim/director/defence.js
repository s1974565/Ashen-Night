// The defence of the dam (config/defence.js): gates that hold the swarm up, the turrets and machines that hold each line, and the
// way back from one line to the next. A stand is what has to be held at one time: the gates of a line, or at the very end the core.
// world.defence: {stands, index (the one held now), phase 'hold' | 'fallback', t (s since it began), total (s the run is meant to take), shutting (0..1, how far the next door has come down, or null), waits (it hangs half way: somebody is still on the way in), late (s it has done so for machines alone), out (the player has jumped out over a shut door and heard of it)}.
// Events: gateWarn (care.js), lineFall {line, name, next, x, y, t}, lineReady {line, name}, doorFalls {name, x, y, t}, doorWaits {name, x, y}, doorShut {name, x, y}, shutOut {x, y} (the player has jumped out); the last one lost ends the night; squadSent {x, y}: the squad that comes down at the next line on nights with `fresh` ones (MISSIONS).
import { DEFENCE } from '../../config/index.js';
import { alongGate, behindGate, besideGate } from '../../core/gate.js';
import { quicken } from '../calls.js';
import { callOff } from '../crowd.js';
import { moveMechs } from '../mechcall.js';
import { loseNight } from '../outcome.js';
import { gainReinforcement } from '../perks.js';
import { dropFeet } from '../player.js';
import { endSentry } from '../sentries.js';
import { addSite, shutOut } from '../sites.js';
import { deckOf, heightAt } from '../terrain.js';
import { takeCare, tend } from './care.js';
import { manPosts, mountGuns } from './posts.js';
import { sendSquad } from './relief.js';

const D = DEFENCE;

const alive = (s) => s.hp > 0, at = ([x, y]) => ({ x, y });
export const standOf = (world) => world.defence.stands[world.defence.index];
/** Everybody is on the way to the next line. */
export const isFallingBack = (world) => world.defence?.phase === 'fallback';
/** Nothing new sets off as long as that is meant to take; whoever lets the door wait longer has the swarm on their heels. */
export const isLull = (world) => isFallingBack(world) && world.defence.t < world.defence.total;
/** s that are left for it, as the clocks on the doors and the HUD show them. */
export const runLeft = ({ defence: d }) => Math.max(0, d.total - d.t);
/** How many lines were never lost; the last stand is the core. */
export const linesHeld = ({ defence: { stands, index } }) => stands.length - 1 - index;
/** Score for each line that never fell, and for the dawn. */
export const defenceBonus = (world) => (world.dawn ? D.score.dawn + D.score.line * linesHeld(world) : 0);

/** A site that has to be held. */
const heldSite = (world, spec) => takeCare(addSite(world, spec), world.mission.recipe.special.stronghold);

/** A line of doors: all but the first stand open until their turn. */
function lineStand(world, { name, hp, gates, turrets, crew }, i) {
  const { rally: [beside, behind] } = D.barrage;
  const sites = gates.map(({ name: gate, x, y, half, rot }) => Object.assign(
    heldSite(world, { kind: 'gate', name: gate, x, y, hp, half, rot, radius: D.gate.thick, sealed: i > 0, line: i }), { door: true, open: i > 0, leak: 0 }));
  for (const s of sites) deckOf(world.map, s).whole = !s.open; // ground only while the door is down
  const [first] = sites;
  return { name, sites, heads: gates.map((g) => g.head), crew, sentries: sites.flatMap((s) => mountGuns(world, s, turrets)), rally: besideGate(first, first.half + beside, behind) };
}

function coreStand(world, { kind, name, x, y, hp, radius, rally, turrets, crew }, heads) {
  const site = heldSite(world, { kind, name, x, y, hp, radius, sealed: true });
  return { name, sites: [site], heads, crew, sentries: mountGuns(world, site, turrets), rally: [x, y + rally] };
}

export function setupDefence(world) {
  const { lines, core } = world.mission.recipe.special.stronghold, stands = lines.map((line, i) => lineStand(world, line, i)); // the night's own rows
  stands.push(coreStand(world, core, stands.at(-1).heads));
  world.defence = { stands, index: 0, phase: 'hold', t: 0, total: 0, shutting: null, waits: false, late: 0, out: false };
  [world.heads, world.rally] = [stands[0].heads, stands[0].rally];
}

/** Put the crew of the line that is held at its posts; while its doors are still open whoever belongs on a bridge stands by on the hills behind it. */
export function manStand(world) {
  const stand = standOf(world), { deck: [, back], waits, hill } = D.barrage, open = stand.sites.some((s) => s.open);
  const standBy = ([kind, u, v]) => (v > back || Math.abs(u) > stand.sites[0].half ? [kind, u, v] : [kind, (u < 0 ? -1 : 1) * (stand.sites[0].half + waits.beside + (Math.abs(u) % (hill.wide - waits.clear))), v + waits.behind]);
  const veterans = world.allies.filter((a) => !a.dead && a.mode === 'hold'); // squads that were set down here go along
  manPosts(world, { ...stand, veterans, ...(open && { crew: stand.crew.map(standBy) }) });
}

/** The line cannot be held: its bridge goes down with the door and all on it, its guns are left behind, and everybody runs for the next one. */
function fallBack(world, stand) {
  const d = world.defence, F = D.fallBack, next = d.stands[d.index + 1], { player: p, map } = world, stood = heightAt(map, p.x, p.y);
  for (const s of stand.sites) {
    s.hp = 0;
    deckOf(map, s).whole = false;
  }
  dropFeet(p, stood - heightAt(map, p.x, p.y));
  for (const s of stand.sentries) endSentry(s, 'left');
  Object.assign(d, { index: d.index + 1, phase: 'fallback', t: 0, total: F.time[Math.min(d.index, F.time.length - 1)], shutting: null, waits: false, late: 0 });
  if (!world.horde) { // that one waits until the next stand is in the fight
    world.assault = null;
    callOff(world);
  }
  world.packs.pool = -1; // the next pack is quick to come
  world.rally = next.rally;
  moveMechs(world, next.rally);
  manStand(world);
  sendBack(world, next);
  if (world.mission.fresh) world.events.emit('squadSent', at(sendSquad(world, world.mission.fresh)));
  gainReinforcement(world, F.reinforce);
  quicken(world, F.cooldownCut);
  const [x, y] = next.rally;
  world.events.emit('lineFall', { line: d.index, name: stand.name, next: next.name, x, y, t: d.total });
}

/** Is somebody of ours still on the way to door `s`? Those the player or their orders keep elsewhere are not. */
const isAwaited = (world, s) => world.allies.some((a) => !a.dead && a.mode !== 'push' && behindGate(s, a.x, a.y) < s.radius + a.radius);

/**
 * The run for the open doors of the next line, until they are down (fallBack in the config says how). Events: doorFalls {name, x, y, t (s until it hangs half way or is down)}, doorWaits {name, x, y}, doorShut {name, x, y}.
 */
function run(world, dt) {
  const d = world.defence, F = D.fallBack, { player: p } = world, [door] = standOf(world).sites.filter((s) => s.open);
  if (!door) return d.t >= d.total;
  const tell = (type, more) => world.events.emit(type, { name: door.name, x: door.x, y: door.y, ...more }), inside = p.mode !== 'dropping' && behindGate(door, p.x, p.y) > F.inside;
  if (inside && d.t >= d.total) d.late += dt;
  const all = inside && (!isAwaited(world, door) || d.late > F.patience);
  if (d.shutting === null) {
    if (!all && d.t < d.total - F.shut) return void takePosts(world, door);
    d.shutting = 0;
    tell('doorFalls', { t: F.shut });
  }
  const hung = d.shutting >= F.half;
  if (all) d.shutting = Math.min(1, d.shutting + dt * (hung ? (1 - F.half) / F.slam : F.half / F.shut));
  else if (!hung) d.shutting = Math.min(F.half, d.shutting + (dt * F.half) / F.shut);
  const waits = !all && d.shutting >= F.half;
  if (waits && !d.waits) tell('doorWaits');
  d.waits = waits;
  door.leak = waits ? Math.min(1, door.leak + dt * F.leak) : 0;
  door.shut = d.shutting;
  if (d.shutting < 1) return void takePosts(world, door);
  shut(world, door);
  takePosts(world, door);
  tell('doorShut');
  return true;
}

/** The door is down and its bridge is ground again: whoever is under it steps out behind it; machines cut off outside hold out where they are. */
function shut(world, s) {
  const [, back] = D.barrage.deck, clear = (b) => {
    const u = alongGate(s, b.x, b.y), v = behindGate(s, b.x, b.y), to = back + b.radius + 4;
    if (Math.abs(u) < s.half + b.radius && v > -b.radius && v < to) [b.x, b.y] = besideGate(s, u, to);
  };
  clear(world.player);
  for (const a of world.allies) {
    clear(a);
    if (a.dead || a.mode !== 'hold' || behindGate(s, a.x, a.y) > 0) continue;
    a.crew = false;
    Object.assign(a.ai, { postX: a.x, postY: a.y });
  }
  for (const e of world.enemies) if (e.under === s && behindGate(s, e.x, e.y) < 0) e.under = null; // too late
  s.open = false;
  s.leak = 0;
  deckOf(world.map, s).whole = true;
}

/** The way behind the doors of the next line, for those who run there: worked out while this one still holds, a little every step. */
function plotWay(world, next) {
  const [door] = next.sites;
  if (!door.door) return;
  next.way ??= world.nav.toward(at(besideGate(door, 0, D.fallBack.inside)));
  for (const s of standOf(world).sites) next.way.ready(...besideGate(s, 0));
}

/** The machines that hold posts run back by the way `next` has, those that are not behind its door yet. */
function sendBack(world, { sites: [door], way }) {
  for (const a of world.allies) if (!a.dead && a.mode === 'hold' && way && behindGate(door, a.x, a.y) < 0) Object.assign(a.ai, { back: true, way, stuckN: 0 });
}

/** Whoever has got there goes on to their post. */
function takePosts(world, door) {
  for (const a of world.allies) if (a.ai.back && (!door.open || behindGate(door, a.x, a.y) > D.fallBack.inside / 2)) Object.assign(a.ai, { back: false, way: null });
}

/** The next stand is in the fight. */
function makeStand(world) {
  const d = world.defence, stand = standOf(world);
  Object.assign(d, { phase: 'hold', t: 0, total: 0, shutting: null, waits: false, out: false });
  for (const s of stand.sites) s.sealed = false;
  manStand(world);
  world.heads = stand.heads;
  world.events.emit('lineReady', { line: d.index + 1, name: stand.name });
}

export function updateDefence(world, dt) {
  const d = world.defence, stand = standOf(world);
  d.t += dt;
  if (d.phase === 'fallback') {
    if (run(world, dt)) makeStand(world);
    return;
  }
  if (!d.out && world.player.mode === 'mech' && !world.player.air && shutOut(world)) {
    d.out = true;
    world.events.emit('shutOut', { x: world.player.x, y: world.player.y });
  }
  if (d.index < d.stands.length - 1) plotWay(world, d.stands[d.index + 1]);
  if (stand.sites.every(alive)) for (const s of stand.sites) tend(world, s, dt);
  else if (d.index < d.stands.length - 1) fallBack(world, stand);
  else if (loseNight(world, 'dam')) world.events.emit('damBreaks', {});
}
