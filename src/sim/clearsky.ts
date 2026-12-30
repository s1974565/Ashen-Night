import type { Pair, World } from './types.ts';
import type { GameMap, Decor } from './terrain.ts';
import type { Point } from '../core/math.ts';
// What a place needs that something comes down on, or goes up from: nothing over it, nobody and nothing under it (config/fleet/opening.ts CLEAR_SKY). Obstacles are the business of terrain.ts; this is what no foot runs into:
// roofs on posts, wires, masts, what lies about, and people.
import { CLEAR_SKY as C } from '../config/index.ts';
import { clamp, dist2 } from '../core/math.ts';
import { openGround } from './terrain.ts';

/** How far (x, y) is from decor `o`: from its middle line, where it has a length. */
function away(decor: Decor, worldX: number, worldY: number) {
  const dx = worldX - decor.x, dy = worldY - decor.y;
  if (!decor.len) return Math.hypot(dx, dy);
  const cosine = Math.cos(decor.rot), sine = Math.sin(decor.rot), along = clamp(dx * cosine + dy * sine, -decor.len / 2, decor.len / 2);
  return Math.hypot(dx - cosine * along, dy - sine * along);
}

/** Does anything stand over a circle (x, y, r) that is no obstacle on the ground: a roof, a wire, a mast? */
export const isRoofed = (
  { decor = [], anchors: { keepout = [] } }: GameMap, worldX: number, worldY: number, radius: number
) => keepout.some((box) => Math.hypot(Math.max(0, Math.abs(worldX - box.x) - box.hw), Math.max(0, Math.abs(worldY - box.y) - box.hh)) < radius)
  || decor.some((otherDecor) => C.over.includes(otherDecor.kind) && away(otherDecor, worldX, worldY) < radius);

/** Does anything lie or stand about there that one would not set down on, a car, a tent, a lamp? */
export const isLittered = (
  { decor = [] }: GameMap, worldX: number, worldY: number, radius: number
) => decor.some((otherDecor) => !C.flat.includes(otherDecor.kind) && away(otherDecor, worldX, worldY) < radius + C.thing);

const near = (
  list: (Point & { state?: string })[] | undefined | null, worldX: number, worldY: number, radius: number
) => !!list?.some((object) => object.state !== 'gone' && dist2(object.x, object.y, worldX, worldY) < radius * radius);

/** People there, up or fallen. */
export const isPeopled = ({ people, residents }: World, worldX: number, worldY: number, radius: number) => near(people?.list, worldX, worldY, radius) || near(residents?.list, worldX, worldY, radius);

/** What drives there, or stands for the night's work. */
export const isBusy = (
  { trucks, structures, trains }: World, worldX: number, worldY: number, radius: number
) => near(trucks, worldX, worldY, radius) || near(structures, worldX, worldY, radius) || near(trains, worldX, worldY, radius);

/** Open ground (openGround) with nobody and no roof or wire where what is called from the ship comes down; without any so near, just open ground. `fits(x, y)`: it has to hold in either case; with no such place, `none` (else (x, y) itself). */
type LandingSearch = Parameters<typeof openGround>[4];
type Fits = (worldX: number, worldY: number) => boolean;

export function landingGround(world: World, worldX: number, worldY: number, radius: number, search: LandingSearch, none?: Pair, fits?: Fits): Pair;
export function landingGround(world: World, worldX: number, worldY: number, radius: number, search: LandingSearch, none: Pair | null, fits?: Fits): Pair | null;
export function landingGround(world: World, worldX: number, worldY: number, radius: number, search: LandingSearch, none: Pair | null | undefined, fits: Fits = () => true) {
  return openGround(world.map, worldX, worldY, radius, search, null, (px, py) => fits(px, py) && !isRoofed(world.map, px, py, C.called) && !isPeopled(world, px, py, C.called))
    ?? openGround(world.map, worldX, worldY, radius, search, none as Pair | null, fits);
}
