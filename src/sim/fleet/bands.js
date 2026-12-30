// Who of the fleet strikes where (ARMADA.bands): one band before another, measured northward, where the swarm comes from, from a line that goes along with the player. The
// shells keep to no band: focus.js.
import { ARMADA } from '../../config/index.js';
import { clamp, dist2 } from '../../core/math.js';

const { bands: { town: TOWN, forth: FORTH, follow: FOLLOW }, keep: KEEP } = ARMADA;

/** The y the bands are measured from: where the player is, but never so far south that the town would lie in one, nor all too far north. */
export const frontOf = ({ player, map: { plateau } }) => (plateau ? clamp(player.y, plateau.y - TOWN - FORTH, plateau.y - TOWN) : player.y);

/** It follows them slowly: what is on its way was meant for where they were. */
export function followPlayer(world, fleet, dt) {
  fleet.line += clamp(frontOf(world) - fleet.line, -FOLLOW * dt, FOLLOW * dt);
}

/** Where somebody who walks on as they do will be in `t` s. */
export const placeIn = ({ x, y, vx, vy }, t) => ({ x: x + vx * t, y: y + vy * t });

/** Is a place too near the player's side for something that lands in `ahead` s? */
export function isOurs(world, x, y, ahead = 0, { clear, allies } = KEEP) {
  const p = world.player;
  return dist2(x, y, p.x + p.vx * ahead, p.y + p.vy * ahead) < clear ** 2 || dist2(x, y, p.x, p.y) < clear ** 2
    || world.allies.some((a) => !a.dead && dist2(x, y, a.x, a.y) < allies ** 2);
}
