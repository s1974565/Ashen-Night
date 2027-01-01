import type { Pair, World } from '../types.ts';
import type { Care, Defence, Stand, Structure } from './types.ts';
// The defence of the dam (config/missions/defence.ts): gates that hold the swarm up, the turrets and machines that hold each line, and the
// way back from one line to the next. A stand is what has to be held at one time: the gates of a line, or at the very end the core.
// world.defence: {stands, index (the one held now), phase 'hold' | 'fallback', t (s since it began), total (s the run is meant to take), shutting (0..1, how far the next door has come down, or null), waits (it hangs half way: somebody is still on the way in), late (s it has done so for machines alone), out (the player has jumped out over a shut door and heard of it)}.
// Events: gateWarn (care.ts), lineFall {line, name, next, x, y, t}, lineReady {line, name}, doorFalls {name, x, y, t}, doorWaits {name, x, y}, doorShut {name, x, y}, shutOut {x, y} (the player has jumped out); the last one lost ends the night; squadSent {x, y}: the squad that comes down at the next line on nights with `fresh` ones (MISSIONS).
import type { DAM_RECIPE } from '../../config/index.ts';
import { DEFENCE } from '../../config/index.ts';
import { alongGate, behindGate, besideGate } from '../../core/world/gate.ts';
import { quicken } from '../calls.ts';
import { callOff } from '../crowd.ts';
import { moveMechs } from '../mechcall.ts';
import { loseNight } from '../outcome.ts';
import { gainReinforcement } from '../perks.ts';
import { dropFeet } from '../player.ts';
import { endSentry } from '../sentries.ts';
import { addSite, shutOut } from '../sites.ts';
import { deckOf, heightAt } from '../terrain.ts';
import { takeCare, tend } from './care.ts';
import { manPosts, mountGuns } from './posts.ts';
import { sendSquad } from './relief.ts';

type Stronghold = typeof DEFENCE | typeof DAM_RECIPE.special.stronghold;
type Armament = { turrets?: Parameters<typeof mountGuns>[2] };

const alive = (structure: Structure) => structure.hp > 0, at = ([positionX, positionY]: Pair) => ({ x: positionX, y: positionY });
function defenceOf({ defence }: World) {
  if (!defence) throw new Error('No active defensive line');
  return defence;
}

export function standOf(world: World) {
  const { stands, index } = defenceOf(world);
  return stands[index];
}
/** Everybody is on the way to the next line. */
export const isFallingBack = (world: World) => world.defence?.phase === 'fallback';
/** Nothing new sets off as long as that is meant to take; whoever lets the door wait longer has the swarm on their heels. */
export const isLull = ({ defence }: World) => defence?.phase === 'fallback' && defence.t < defence.total;
/** s that are left for it, as the clocks on the doors and the HUD show them. */
export function runLeft(world: World) {
  const { total, t: elapsed } = defenceOf(world);
  return Math.max(0, total - elapsed);
}
/** How many lines were never lost; the last stand is the core. */
export function linesHeld(world: World) {
  const { stands, index } = defenceOf(world);
  return stands.length - 1 - index;
}
/** Score for each line that never fell, and for the dawn. */
export const defenceBonus = (world: World) => (world.dawn ? DEFENCE.score.dawn + DEFENCE.score.line * linesHeld(world) : 0);

/** A gate has a bridge only while its door is down. */
function setDeck(world: World, site: Structure, whole: boolean) {
  const deck = deckOf(world.map, site);
  if (!deck) throw new Error(`Missing bridge for ${site.name}`);
  deck.whole = whole;
}

/** A line of doors: all but the first stand open until their turn. */
function lineStand(world: World, care: Care, { name, hp, gates, turrets, crew }: Stronghold['lines'][number] & Armament, index: number): Stand {
  const { rally: [beside, behind] } = DEFENCE.barrage;
  const sites = gates.map(({ name: gate, x: positionX, y: positionY, half, rot }) => Object.assign(
    takeCare(addSite(world, {
      kind: 'gate', name: gate, x: positionX, y: positionY, hp, half, rot,
      radius: DEFENCE.gate.thick, sealed: index > 0, line: index,
    }), care),
    { door: true, open: index > 0, leak: 0 },
  ));
  for (const spot of sites) setDeck(world, spot, !spot.open);
  const [first] = sites;
  return {
    name, sites, heads: gates.map((gun) => gun.head), crew,
    sentries: sites.flatMap((spot) => mountGuns(world, spot, turrets)),
    rally: besideGate(first, first.half + beside, behind)
  };
}

function coreStand(world: World, care: Care, { kind, name, x: positionX, y: positionY, hp, radius, rally, turrets, crew }: Stronghold['core'] & Armament, heads: Pair[]): Stand {
  const site = takeCare(addSite(world, { kind, name, x: positionX, y: positionY, hp, radius, sealed: true }), care);
  return { name, sites: [site], heads, crew, sentries: mountGuns(world, site, turrets), rally: [positionX, positionY + rally] };
}

export function setupDefence(world: World) {
  const special = world.mission.recipe?.special;
  if (!special || !('stronghold' in special) || !('core' in special.stronghold)) {
    throw new Error('Missing defensive stronghold');
  }
  const { stronghold } = special;
  const stands = stronghold.lines.map((line, index) => lineStand(world, stronghold, line, index));
  stands.push(coreStand(world, stronghold, stronghold.core, stands[stands.length - 1].heads));
  world.defence = { stands, index: 0, phase: 'hold', t: 0, total: 0, shutting: null, waits: false, late: 0, out: false };
  [world.heads, world.rally] = [stands[0].heads, stands[0].rally];
}

/** Put the crew of the line that is held at its posts; while its doors are still open whoever belongs on a bridge stands by on the hills behind it. */
export function manStand(world: World) {
  const stand = standOf(world), { deck: [, back], waits, hill } = DEFENCE.barrage, open = stand.sites.some((structure) => structure.open);
  const standBy = (post: Stand['crew'][number]): Stand['crew'][number] => {
    const [kind, offsetX, offsetY] = post;
    const { half } = stand.sites[0];
    if (offsetY > back || Math.abs(offsetX) > half) return [kind, offsetX, offsetY];
    const beside = half + waits.beside + (Math.abs(offsetX) % (hill.wide - waits.clear));
    return [kind, (offsetX < 0 ? -1 : 1) * beside, offsetY + waits.behind];
  };
  const veterans = world.allies.filter((ally) => !ally.dead && ally.mode === 'hold'); // squads that were set down here go along
  manPosts(world, { ...stand, veterans, ...(open && { crew: stand.crew.map(standBy) }) });
}

/** The line cannot be held: its bridge goes down with the door and all on it, its guns are left behind, and everybody runs for the next one. */
function fallBack(world: World, defence: Defence, stand: Stand) {
  const FALL_BACK = DEFENCE.fallBack, next = defence.stands[defence.index + 1], { player, map } = world, stood = heightAt(map, player.x, player.y);
  for (const structure of stand.sites) {
    structure.hp = 0;
    setDeck(world, structure, false);
  }
  dropFeet(player, stood - heightAt(map, player.x, player.y));
  for (const sentry of stand.sentries) endSentry(sentry, 'left');
  Object.assign(defence, {
    index: defence.index + 1, phase: 'fallback', t: 0,
    total: FALL_BACK.time[Math.min(defence.index, FALL_BACK.time.length - 1)], shutting: null, waits: false,
    late: 0
  });
  if (!world.horde) { // that one waits until the next stand is in the fight
    world.assault = null;
    callOff(world);
  }
  if (world.packs) world.packs.pool = -1; // the next pack is quick to come
  world.rally = next.rally;
  moveMechs(world, next.rally);
  manStand(world);
  sendBack(world, next);
  if (world.mission.fresh) world.events.emit('squadSent', at(sendSquad(world, world.mission.fresh)));
  gainReinforcement(world, FALL_BACK.reinforce);
  quicken(world, FALL_BACK.cooldownCut);
  const [positionX, positionY] = next.rally;
  world.events.emit('lineFall', { line: defence.index, name: stand.name, next: next.name, x: positionX, y: positionY, t: defence.total });
}

const beyondDeck = (radius: number) => DEFENCE.barrage.deck[1] + radius + 4;

/** Followers cross the whole deck footprint. The gate crews peel off to the hills at the sides. */
const isAwaited = (world: World, door: Structure) => world.allies.some((ally) => !ally.dead && ally.mode !== 'push' &&
  behindGate(door, ally.x, ally.y) < (ally.mode === 'follow' ? beyondDeck(ally.radius) : door.radius + ally.radius));

/**
 * The run for the open doors of the next line, until they are down (fallBack in the config says how). Events: doorFalls {name, x, y, t (s until it hangs half way or is down)}, doorWaits {name, x, y}, doorShut {name, x, y}.
 */
function run(world: World, defence: Defence, deltaTime: number) {
  const FALL_BACK = DEFENCE.fallBack, { player } = world, door = defence.stands[defence.index].sites.find((structure) => structure.open);
  if (!door || door.leak === undefined) return defence.t >= defence.total;
  const tell = (
    type: 'doorFalls' | 'doorWaits' | 'doorShut', more?: { t: number }
  ) => world.events.emit(type, { name: door.name, x: door.x, y: door.y, ...more }), inside = player.mode !== 'dropping' && behindGate(door, player.x, player.y) > FALL_BACK.inside;
  if (inside && defence.t >= defence.total) defence.late += deltaTime;
  const all = inside && (!isAwaited(world, door) || defence.late > FALL_BACK.patience);
  if (defence.shutting === null) {
    if (!all && defence.t < defence.total - FALL_BACK.shut) return void takePosts(world, door);
    defence.shutting = 0;
    tell('doorFalls', { t: FALL_BACK.shut });
  }
  const hung = defence.shutting >= FALL_BACK.half;
  if (all) defence.shutting = Math.min(1, defence.shutting + deltaTime * (hung ? (1 - FALL_BACK.half) / FALL_BACK.slam : FALL_BACK.half / FALL_BACK.shut));
  else if (!hung) defence.shutting = Math.min(FALL_BACK.half, defence.shutting + (deltaTime * FALL_BACK.half) / FALL_BACK.shut);
  const waits = !all && defence.shutting >= FALL_BACK.half;
  if (waits && !defence.waits) tell('doorWaits');
  defence.waits = waits;
  door.leak = waits ? Math.min(1, door.leak + deltaTime * FALL_BACK.leak) : 0;
  door.shut = defence.shutting;
  if (defence.shutting < 1) return void takePosts(world, door);
  shut(world, door);
  takePosts(world, door);
  tell('doorShut');
  return true;
}

/** The door is down and its bridge is ground again: whoever is under it steps out behind it; machines cut off outside hold out where they are. */
function shut(world: World, structure: Structure) {
  const clear = (end: { x: number; y: number; radius: number }) => {
    const offsetX = alongGate(structure, end.x, end.y), offsetY = behindGate(structure, end.x, end.y), to = beyondDeck(end.radius);
    if (Math.abs(offsetX) < structure.half + end.radius && offsetY > -end.radius && offsetY < to) [end.x, end.y] = besideGate(structure, offsetX, to);
  };
  clear(world.player);
  for (const ally of world.allies) {
    clear(ally);
    if (ally.dead || ally.mode !== 'hold' || behindGate(structure, ally.x, ally.y) > 0) continue;
    ally.crew = false;
    Object.assign(ally.ai, { postX: ally.x, postY: ally.y });
  }
  for (const enemy of world.enemies) if (enemy.under === structure && behindGate(structure, enemy.x, enemy.y) < 0) enemy.under = null; // too late
  structure.open = false;
  structure.leak = 0;
  setDeck(world, structure, true);
}

/** The way behind the doors of the next line, for those who run there: worked out while this one still holds, a little every step. */
function plotWay(world: World, next: Stand) {
  const [door] = next.sites;
  if (!door.door) return;
  next.way ??= world.nav.toward(at(besideGate(door, 0, DEFENCE.fallBack.inside)));
  for (const structure of standOf(world).sites) next.way.ready(...besideGate(structure, 0));
}

/** The machines that hold posts run back by the way `next` has, those that are not behind its door yet. */
function sendBack(world: World, { sites: [door], way }: Stand) {
  for (const ally of world.allies) if (!ally.dead && ally.mode === 'hold' && way && behindGate(door, ally.x, ally.y) < 0) Object.assign(ally.ai, { back: true, way, stuckN: 0 });
}

/** As the player approaches, followers run ahead and wait in files inside the opening.
 * The gate crews take the ramps on either side, the middle stays clear for the player. */
function takePosts(world: World, door: Structure) {
  const { player } = world, { rank, fallBack: { inside } } = DEFENCE;
  const near = behindGate(door, player.x, player.y) > 0 || Math.hypot(player.x - door.x, player.y - door.y) < DEFENCE.rallied;
  const files = Math.floor(door.half / rank); // on each side of the lane
  let slot = 0;
  for (const ally of world.allies) {
    if (ally.dead) continue;
    const { ai } = ally;
    if (door.open && near && ally.mode === 'follow' && !ai.back) {
      Object.assign(ai, { back: true, way: standOf(world).way, think: 0, stuckN: 0 });
    }
    if (!ai.back) continue;
    const through = behindGate(door, ally.x, ally.y) > inside / 2;
    if (door.open && ally.mode === 'follow') {
      const pair = Math.floor(slot / 2), file = (slot % 2 ? 1 : -1) * (1 + pair % files);
      [ai.postX, ai.postY] = besideGate(door, file * door.half / (files + 1), inside + (1 + Math.floor(pair / files)) * rank);
      slot++;
      if (through) {
        ai.way = null;
        ai.useNav = false;
      }
    } else if (!door.open || through) {
      Object.assign(ai, { back: false, way: null });
    }
  }
}

function endRetreat(defence: Defence) {
  Object.assign(defence, { phase: 'hold', t: 0, total: 0, shutting: null, waits: false, late: 0, out: false });
}

export function cancelRetreat(world: World) {
  if (world.defence?.phase !== 'fallback') return;
  endRetreat(world.defence);
  for (const door of standOf(world).sites) if (door.open) {
    door.shut = 0;
    door.leak = 0;
  }
  for (const { ai } of world.allies) if (ai.back) Object.assign(ai, { back: false, way: null, think: 0 });
}

/** The next stand is in the fight. */
function makeStand(world: World) {
  const defence = defenceOf(world);
  const stand = defence.stands[defence.index];
  endRetreat(defence);
  for (const structure of stand.sites) structure.sealed = false;
  manStand(world);
  world.heads = stand.heads;
  world.events.emit('lineReady', { line: defence.index + 1, name: stand.name });
}

export function updateDefence(world: World, deltaTime: number) {
  const defence = defenceOf(world);
  const stand = defence.stands[defence.index];
  defence.t += deltaTime;
  if (defence.phase === 'fallback') {
    if (run(world, defence, deltaTime)) makeStand(world);
    return;
  }
  if (!defence.out && world.player.mode === 'mech' && !world.player.air && shutOut(world)) {
    defence.out = true;
    world.events.emit('shutOut', { x: world.player.x, y: world.player.y });
  }
  if (defence.index < defence.stands.length - 1) plotWay(world, defence.stands[defence.index + 1]);
  if (stand.sites.every(alive)) for (const structure of stand.sites) tend(world, structure, deltaTime);
  else if (defence.index < defence.stands.length - 1) fallBack(world, defence, stand);
  else if (loseNight(world, 'dam')) world.events.emit('damBreaks', {});
}
