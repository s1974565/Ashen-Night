// Over the walls of Reedwater (map.crown): from the top of a wall that is `free` the player steps or jumps down on its outside, and comes back over it with their feet high enough. The inner wall
// is free from the start, for both sides of it are ours; the outer one from the moment its first piece has fallen. A wall that is not holds everybody back at its brim (RAMPART.crown), however high they fly.
import { RAMPART as R } from '../../config/index.js';
import { NORTH, angleDiff, clamp } from '../../core/math.js';
import { heightAt } from '../terrain.js';

const RING = { rampart: 'outer', gatehouse: 'outer', bulwark: 'inner' }, { over, rail, brim } = R.crown;

/** Is this obstacle what stands before the brim of a wall that is free? */
export const isFree = ({ crown }) => (crown ? (o) => !!crown.free[RING[o.style]] : null);

/** So many times as far from the middle of the rings. */
function putAt(p, { x, y }, k) {
  p.x = x + (p.x - x) * k;
  p.y = y + (p.y - y) * k;
}

/** The face of such a wall: down there it stands farther out than on top, and nobody walks into it. One that is not free ends the way at its brim. */
export function heldByFace({ map }, p) {
  const { crown } = map;
  if (!crown) return;
  const dx = p.x - crown.x, dy = p.y - crown.y, d = Math.hypot(dx, dy);
  if (dy > 0) return;
  for (const ring of ['outer', 'inner']) {
    const { r, hh, each, reach, thick, foot, height } = R[ring], brow = r + rail - hh, out = r + thick + foot;
    if (d <= brow || d >= out || !crown[ring][Math.round(angleDiff(NORTH, Math.atan2(dy, dx)) / each) + reach]) continue;
    if (!crown.free[ring]) return putAt(p, crown, (brow - brim) / d);
    const below = R.terrace[ring] + over - heightAt(map, p.x, p.y) - p.z, least = brow + (out - brow) * clamp(below / (height * 0.8), 0, 1);
    if (d < least) putAt(p, crown, least / d);
    return;
  }
}
