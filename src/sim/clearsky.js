// What a place needs that something comes down on, or goes up from: nothing over it, nobody and nothing under it (config/opening.js CLEAR_SKY). Obstacles are the business of terrain.js; this is what no foot runs into:
// roofs on posts, wires, masts, what lies about, and people.
import { CLEAR_SKY as C } from '../config/index.js';
import { clamp, dist2 } from '../core/math.js';
import { openGround } from './terrain.js';

/** How far (x, y) is from decor `o`: from its middle line, where it has a length. */
function away(o, x, y) {
  const dx = x - o.x, dy = y - o.y;
  if (!o.len) return Math.hypot(dx, dy);
  const c = Math.cos(o.rot), s = Math.sin(o.rot), u = clamp(dx * c + dy * s, -o.len / 2, o.len / 2);
  return Math.hypot(dx - c * u, dy - s * u);
}

/** Does anything stand over a circle (x, y, r) that is no obstacle on the ground: a roof, a wire, a mast? */
export const isRoofed = ({ decor = [], anchors: { keepout = [] } }, x, y, r) => keepout.some((b) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.hw), Math.max(0, Math.abs(y - b.y) - b.hh)) < r)
  || decor.some((o) => C.over.includes(o.kind) && away(o, x, y) < r);

/** Does anything lie or stand about there that one would not set down on, a car, a tent, a lamp? */
export const isLittered = ({ decor = [] }, x, y, r) => decor.some((o) => !C.flat.includes(o.kind) && away(o, x, y) < r + C.thing);

const near = (list, x, y, r) => !!list?.some((o) => o.state !== 'gone' && dist2(o.x, o.y, x, y) < r * r);

/** People there, up or fallen. */
export const isPeopled = ({ people, residents }, x, y, r) => near(people?.list, x, y, r) || near(residents?.list, x, y, r);

/** What drives there, or stands for the night's work. */
export const isBusy = ({ trucks, structures, trains }, x, y, r) => near(trucks, x, y, r) || near(structures, x, y, r) || near(trains, x, y, r);

/** Open ground (openGround) with nobody and no roof or wire where what is called from the ship comes down; without any so near, just open ground. `fits(x, y)`: it has to hold in either case; with no such place, `none` (else (x, y) itself). */
export const landingGround = (world, x, y, r, search, none, fits = () => true) => openGround(world.map, x, y, r, search, null, (px, py) => fits(px, py) && !isRoofed(world.map, px, py, C.called) && !isPeopled(world, px, py, C.called))
  ?? openGround(world.map, x, y, r, search, none, fits);
