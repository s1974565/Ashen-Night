// Where a gun stands and what it can see: its front, and `arc` rad to either side of it.
import { angleDiff } from '../core/math.js';
import { heightAt } from './terrain.js';

/** Does turret s bear on (x, y)? One without an `arc` turns all the way round. */
export const covers = ({ x, y, front, def: { arc } }, tx, ty) => !arc || Math.abs(angleDiff(front, Math.atan2(ty - y, tx - x))) <= arc;

/** How high what a turret stands on is. */
export const footOf = (world, s) => heightAt(world.map, s.x, s.y) + s.up;
