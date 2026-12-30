// What of something large the player can see from where they stand: the ground between, walls and houses near them. Whoever tells of something far off (the radio, a banner, a mark) asks here first.
import { PLAYER, SIGHT as S } from '../config/index.js';
import { clamp } from '../core/math.js';
import { heightAt, landAt, shotBlocked } from './terrain.js';

/**
 * How much of a body is in view of an eye [x, y, height]: 0..1, from its top down. body: {x, y, foot (height it stands at), tall, wide (its radius)}; land(x, y): height of the ground; wall(x, y): how much
 * higher than that something stands there that nobody sees through, asked near the eye alone.
 */
export function shownFrom([px, py, eye], { x, y, foot, tall, wide }, land, wall = () => 0) {
  const d = Math.hypot(x - px, y - py), ux = (x - px) / d, uy = (y - py) / d;
  let steep = -Infinity; // the steepest line from the eye to whatever lies between
  for (let at = S.step; at < d - wide; at += at < S.near ? S.step : S.stride) {
    const qx = px + ux * at, qy = py + uy * at;
    steep = Math.max(steep, (land(qx, qy) + (at < S.near ? wall(qx, qy) : 0) - eye) / at);
  }
  return clamp((foot + tall - eye - steep * d) / tall, 0, 1);
}

/** Has the player a clear sight of enough of what stands at (x, y), `tall` high, to know what is meant? */
export function inView({ map, player: p }, x, y, tall, wide) {
  const eye = heightAt(map, p.x, p.y) + (p.z || 0) + (PLAYER.eye[p.mode] ?? PLAYER.eye.mech);
  return shownFrom([p.x, p.y, eye], { x, y, foot: landAt(map, x, y), tall, wide }, (qx, qy) => landAt(map, qx, qy), (qx, qy) => shotBlocked(map, qx, qy)?.height ?? 0) > S.share;
}
