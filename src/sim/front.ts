import type { Sentry, World } from './types.ts';
// Where a gun stands and what it can see: its front, and `arc` rad to either side of it.
import { angleDiff } from '../core/math.ts';
import { heightAt } from './terrain.ts';

/** Does turret s bear on (x, y)? One without an `arc` turns all the way round. */
export const covers = ({ x: worldX, y: worldY, front, def: { arc } }: Sentry, tx: number, ty: number) => !arc || Math.abs(angleDiff(front, Math.atan2(ty - worldY, tx - worldX))) <= arc;

/** How high what a turret stands on is. */
export const footOf = (world: World, sentry: Sentry) => heightAt(world.map, sentry.x, sentry.y) + sentry.up;
