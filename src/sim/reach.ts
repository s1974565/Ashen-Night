import type { Position, StrikeDef, JetDef, Strike, World } from './types.ts';
import type { Point } from '../core/math.ts';
// What stands in the way of a strike: the swarm's roof over the pit (sim/roof.ts) and the land (sim/landway.ts). Everything that comes from the ship or off a plane is followed along its way; what
// meets the roof ends on its back, what meets the land ends there. From which of its places the ship gets at a target best: sim/places.ts.
import { FLIGHT, SHIP } from '../config/index.ts';
import { lerp } from '../core/math.ts';
import { STRAY, roofBack, roofMost } from '../core/world/roof.ts';
import { onWay } from '../core/flight/ship.ts';
import { bombAt, planeTop } from './planes.ts';
import { fallsOn } from './hull.ts';
import { bendOver, intoLand } from './landway.ts';
import { roofTop, underRoof } from './roof.ts';
import { overGround } from './marks.ts';
import { isJet, passSpeed } from './salvo.ts';
import { heightAt } from './terrain.ts';

const { looks: LOOKS, last: LAST, samples: SAMPLES } = SHIP.reach;

/** How what a kind of strike sends down travels: 'shell' by default; 'beam': straight; 'craft': on its own wings. Each of these has a single way. */
const WAY: Record<string, 'beam' | 'canister' | 'pod' | 'craft' | 'shell'> = {
  rail: 'beam', lance: 'beam', emp: 'canister', sentry: 'pod', resupply: 'pod', squad: 'pod', mechdrop: 'pod',
  wing: 'craft'
};
export const wayOf = (def: Pick<StrikeDef, 'kind'>) => WAY[def.kind] ?? 'shell';
/** Does it set something down for the player's side? */
export const inPods = (def: Pick<StrikeDef, 'kind'>) => wayOf(def) === 'pod';
/** It brings something to the player's side, by pod or on its own wings: no other place of the ship is asked for it. */
export const brings = (def: Pick<StrikeDef, 'kind'>) => inPods(def) || def.kind === 'wing';
/** It finds its own way to the player, or somewhere to come down near them (underSky): never refused, whatever is in the way. */
export const finds = (def: StrikeDef) => def.kind === 'wing' || def.kind === 'mechdrop';

const BENDS = new Set(['pod', 'canister']), MEETS = new Set(['shell', 'beam']); // which come down over the land around their place, and which end on it

const PATH_POINT = { x: 0, y: 0, z: 0 }; // scratch: a point on a way
function onItsWay(kind: string, from: Position, worldX: number, worldY: number, height: number, progress: number, bend?: number) {
  if (kind === 'shell' || kind === 'canister' || kind === 'pod') return onWay(kind, from, worldX, worldY, height, progress, PATH_POINT, bend);
  PATH_POINT.x = lerp(from.x, worldX, progress); PATH_POINT.y = lerp(from.y, worldY, progress); PATH_POINT.z = lerp(from.z, height, progress);
  return PATH_POINT;
}

const inRoof = (world: World, { x: worldX, y: worldY, z: height }: Position) => height < world.roof!.south + STRAY && worldY < roofMost(height) && worldY < roofBack(worldX, height) && underRoof(world, worldX, height);

/** The share of a way to a place under open sky, its end `z`, at which it goes into the roof, or null. at(u) gives its point; only from `first` on it is low enough. */
function entry(world: World, first: number, height: number, at: (share: number) => Position) {
  for (let index = 1, before = first; index <= LOOKS; index++) {
    const progress = lerp(first, 1, index / LOOKS), pathPoint = at(progress);
    if (pathPoint.z >= world.roof!.south + STRAY && height >= pathPoint.z) return null; // no way turns back north
    if (inRoof(world, pathPoint)) {
      let lo = before, hi = progress;
      for (let stepIndex = 0; stepIndex < 6; stepIndex++) { const mid = (lo + hi) / 2; if (inRoof(world, at(mid))) hi = mid; else lo = mid; }
      return hi;
    }
    before = progress;
  }
  return null;
}

const END: Point & { lift: number; stopped: 'roof' | 'land' | null } = { x: 0, y: 0, lift: 0, stopped: null };
const ends = (worldX: number, worldY: number, lift: number, stopped: typeof END.stopped) => Object.assign(END, { x: worldX, y: worldY, lift, stopped });

/** On the back of the roof over (x, y). */
const onTop = (world: World, worldX: number, worldY: number) => ends(worldX, worldY, roofTop(world, worldX, worldY), 'roof');
/** On the roof where a way meets it: its last point is in P. */
const onRoof = (world: World) => onTop(world, PATH_POINT.x, PATH_POINT.z);

/**
 * Where a thing of the kind of way `kind` ends that the ship at `from` {x, y, z} sends to (x, y): the shared {x, y, lift (over the ground there), stopped (by what: 'roof', 'land' or null)}.
 */
export function endOf(world: World, from: Position, kind: string, worldX: number, worldY: number) {
  if (underRoof(world, worldX, worldY)) return onTop(world, worldX, worldY);
  const lift = fallsOn(world, worldX, worldY), height = heightAt(world.map, worldX, worldY) + lift, bend = BENDS.has(kind) ? bendOver(world.map, kind, from, worldX, worldY) : undefined, at = (progress: number) => onItsWay(kind, from, worldX, height, worldY, progress, bend);
  const roof = world.roof && entry(world, LAST, worldY, at), land = MEETS.has(kind) ? intoLand(world.map, height, Math.hypot(from.x - worldX, from.z - worldY), at) : null;
  if (land !== null && land <= (roof ?? 1)) {
    at(land);
    return ends(PATH_POINT.x, PATH_POINT.z, 0, 'land');
  }
  if (roof === null) return ends(worldX, worldY, lift, null);
  at(roof);
  return onRoof(world);
}

/** The same for a bomb that a plane on a run along (dirX, dirY) at the absolute height `top` lets go for (x, y). */
export function bombEnd(world: World, def: JetDef, dirX: number, dirY: number, top: number, worldX: number, worldY: number) {
  if (world.roof === null) return ends(worldX, worldY, fallsOn(world, worldX, worldY), null);
  if (underRoof(world, worldX, worldY)) return onTop(world, worldX, worldY);
  const lift = fallsOn(world, worldX, worldY), height = heightAt(world.map, worldX, worldY) + lift, speed = passSpeed(def), at = (progress: number) => bombAt(
    worldX, height, worldY, dirX, dirY, speed, top, (1 - progress) * FLIGHT.bomb.fall, PATH_POINT
  );
  const progress = entry(world, 0, worldY, at);
  if (progress === null) return ends(worldX, worldY, lift, null);
  at(progress);
  return onRoof(world);
}

/** Where a round of a salvo {def, dirX, dirY, top (how high its planes fly)} for (x, y) ends: as endOf. What opens over its place, and the guns of a plane, come straight down. */
export function roundEnd(world: World, { def, dirX, dirY, top }: Strike, worldX: number, worldY: number) {
  if (def.kind === 'airstrike') return bombEnd(world, def, dirX, dirY, top!, worldX, worldY);
  if (!def.jet && !def.split) return endOf(world, world.ship, 'shell', worldX, worldY);
  return underRoof(world, worldX, worldY) ? onTop(world, worldX, worldY) : ends(worldX, worldY, fallsOn(world, worldX, worldY), null);
}

/** Is the way of a beam from the ship, or from another place, to (x, y) barred? */
export const barredTo = (world: World, worldX: number, worldY: number, from: Position = world.ship) => endOf(world, from, 'beam', worldX, worldY).stopped !== null;

/** The share of a strike thrown at `at` along (dirX, dirY) that is stopped if the ship hangs at `from`. A single shot counts whole. */
export function stoppedShare(world: World, from: Position, def: StrikeDef, at: Point, dirX: number, dirY: number) {
  if (world.roof === null && (def.jet || def.split)) return 0; // these come straight down
  const kind = wayOf(def);
  if (kind !== 'shell') return endOf(world, from, kind, at.x, at.y).stopped ? 1 : 0;
  const top = isJet(def) && def.kind === 'airstrike' ? planeTop(world, def, at, dirX, dirY) : 0;
  let count = 0;
  overGround(def, at, dirX, dirY, SAMPLES, (worldX, worldY) => {
    if (isJet(def) ? (top ? bombEnd(world, def, dirX, dirY, top, worldX, worldY).stopped : underRoof(world, worldX, worldY)) : endOf(world, from, kind, worldX, worldY).stopped) count++;
  });
  return count / SAMPLES;
}
