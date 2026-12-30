// What stands in the way of a strike: the swarm's roof over the pit (sim/roof.js) and the land (sim/landway.js). Everything that comes from the ship or off a plane is followed along its way; what
// meets the roof ends on its back, what meets the land ends there. From which of its places the ship gets at a target best: sim/places.js.
import { FLIGHT, SHIP } from '../config/index.js';
import { lerp } from '../core/math.js';
import { STRAY, roofBack, roofMost } from '../core/roof.js';
import { onWay } from '../core/ship.js';
import { bombAt, planeTop } from './planes.js';
import { fallsOn } from './hull.js';
import { bendOver, intoLand } from './landway.js';
import { roofTop, underRoof } from './roof.js';
import { overGround } from './marks.js';
import { passSpeed } from './salvo.js';
import { heightAt } from './terrain.js';

const { looks: LOOKS, last: LAST, samples: SAMPLES } = SHIP.reach;

/** How what a kind of strike sends down travels: 'shell' by default; 'beam': straight; 'craft': on its own wings. Each of these has a single way. */
const WAY = { rail: 'beam', lance: 'beam', emp: 'canister', sentry: 'pod', resupply: 'pod', squad: 'pod', mechdrop: 'pod', wing: 'craft' };
export const wayOf = (def) => WAY[def.kind] ?? 'shell';
/** Does it set something down for the player's side? */
export const inPods = (def) => wayOf(def) === 'pod';
/** It brings something to the player's side, by pod or on its own wings: no other place of the ship is asked for it. */
export const brings = (def) => inPods(def) || def.kind === 'wing';
/** It finds its own way to the player, or somewhere to come down near them (underSky): never refused, whatever is in the way. */
export const finds = (def) => def.kind === 'wing' || def.kind === 'mechdrop';

const BENDS = new Set(['pod', 'canister']), MEETS = new Set(['shell', 'beam']); // which come down over the land around their place, and which end on it

const P = {}; // scratch: a point on a way
function onItsWay(kind, from, x, y, z, u, bend) {
  if (SHIP.falls[kind]) return onWay(kind, from, x, y, z, u, P, bend);
  P.x = lerp(from.x, x, u); P.y = lerp(from.y, y, u); P.z = lerp(from.z, z, u);
  return P;
}

const inRoof = (world, { x, y, z }) => z < world.roof.south + STRAY && y < roofMost(z) && y < roofBack(x, z) && underRoof(world, x, z);

/** The share of a way to a place under open sky, its end `z`, at which it goes into the roof, or null. at(u) gives its point; only from `first` on it is low enough. */
function entry(world, first, z, at) {
  for (let i = 1, before = first; i <= LOOKS; i++) {
    const u = lerp(first, 1, i / LOOKS), p = at(u);
    if (p.z >= world.roof.south + STRAY && z >= p.z) return null; // no way turns back north
    if (inRoof(world, p)) {
      let lo = before, hi = u;
      for (let k = 0; k < 6; k++) { const mid = (lo + hi) / 2; if (inRoof(world, at(mid))) hi = mid; else lo = mid; }
      return hi;
    }
    before = u;
  }
  return null;
}

const END = { x: 0, y: 0, lift: 0, stopped: null };
const ends = (x, y, lift, stopped) => Object.assign(END, { x, y, lift, stopped });

/** On the back of the roof over (x, y). */
const onTop = (world, x, y) => ends(x, y, roofTop(world, x, y), 'roof');
/** On the roof where a way meets it: its last point is in P. */
const onRoof = (world) => onTop(world, P.x, P.z);

/**
 * Where a thing of the kind of way `kind` ends that the ship at `from` {x, y, z} sends to (x, y): the shared {x, y, lift (over the ground there), stopped (by what: 'roof', 'land' or null)}.
 */
export function endOf(world, from, kind, x, y) {
  if (underRoof(world, x, y)) return onTop(world, x, y);
  const lift = fallsOn(world, x, y), z = heightAt(world.map, x, y) + lift, bend = BENDS.has(kind) ? bendOver(world.map, kind, from, x, y) : undefined, at = (s) => onItsWay(kind, from, x, z, y, s, bend);
  const roof = world.roof && entry(world, LAST, y, at), land = MEETS.has(kind) ? intoLand(world.map, z, Math.hypot(from.x - x, from.z - y), at) : null;
  if (roof === null && land === null) return ends(x, y, lift, null);
  if (land !== null && land <= (roof ?? 1)) {
    at(land);
    return ends(P.x, P.z, 0, 'land');
  }
  at(roof);
  return onRoof(world);
}

/** The same for a bomb that a plane on a run along (dirX, dirY) at the absolute height `top` lets go for (x, y). */
export function bombEnd(world, def, dirX, dirY, top, x, y) {
  if (world.roof === null) return ends(x, y, fallsOn(world, x, y), null);
  if (underRoof(world, x, y)) return onTop(world, x, y);
  const lift = fallsOn(world, x, y), z = heightAt(world.map, x, y) + lift, speed = passSpeed(def), at = (u) => bombAt(x, z, y, dirX, dirY, speed, top, (1 - u) * FLIGHT.bomb.fall, P);
  const u = entry(world, 0, y, at);
  if (u === null) return ends(x, y, lift, null);
  at(u);
  return onRoof(world);
}

/** Where a round of a salvo {def, dirX, dirY, top (how high its planes fly)} for (x, y) ends: as endOf. What opens over its place, and the guns of a plane, come straight down. */
export function roundEnd(world, { def, dirX, dirY, top }, x, y) {
  if (def.kind === 'airstrike') return bombEnd(world, def, dirX, dirY, top, x, y);
  if (!def.jet && !def.split) return endOf(world, world.ship, 'shell', x, y);
  return underRoof(world, x, y) ? onTop(world, x, y) : ends(x, y, fallsOn(world, x, y), null);
}

/** Is the way of a beam from the ship, or from another place, to (x, y) barred? */
export const barredTo = (world, x, y, from = world.ship) => endOf(world, from, 'beam', x, y).stopped !== null;

/** The share of a strike thrown at `at` along (dirX, dirY) that is stopped if the ship hangs at `from`. A single shot counts whole. */
export function stoppedShare(world, from, def, at, dirX, dirY) {
  if (world.roof === null && (def.jet || def.split)) return 0; // these come straight down
  const kind = wayOf(def);
  if (kind !== 'shell') return endOf(world, from, kind, at.x, at.y).stopped ? 1 : 0;
  const top = def.kind === 'airstrike' ? planeTop(world, def, at, dirX, dirY) : 0;
  let n = 0;
  overGround(def, at, dirX, dirY, SAMPLES, (x, y) => {
    if (def.jet ? (top ? bombEnd(world, def, dirX, dirY, top, x, y).stopped : underRoof(world, x, y)) : endOf(world, from, kind, x, y).stopped) n++;
  });
  return n / SAMPLES;
}
