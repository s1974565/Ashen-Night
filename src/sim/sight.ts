import type { Triple, World } from './types.ts';
import type { Point } from '../core/math.ts';
// What of something large the player can see from where they stand: the ground between, walls and houses near them. Whoever tells of something far off (the radio, a banner, a mark) asks here first.
import { PLAYER, SIGHT as S } from '../config/index.ts';
import { clamp } from '../core/math.ts';
import { heightAt, landAt, shotBlocked } from './terrain.ts';

/**
 * How much of a body is in view of an eye [x, y, height]: 0..1, from its top down. body: {x, y, foot (height it stands at), tall, wide (its radius)}; land(x, y): height of the ground; wall(x, y): how much
 * higher than that something stands there that nobody sees through, asked near the eye alone.
 */
export function shownFrom(
  [px, py, eye]: Triple,
  { x: worldX, y: worldY, foot, tall, wide }: Point & { foot: number; tall: number; wide: number },
  land: (positionX: number, positionY: number) => number,
  wall: (positionX: number, positionY: number) => number = () => 0
) {
  const distance = Math.hypot(worldX - px, worldY - py), ux = (worldX - px) / distance, uy = (worldY - py) / distance;
  let steep = -Infinity; // the steepest line from the eye to whatever lies between
  for (let at = S.step; at < distance - wide; at += at < S.near ? S.step : S.stride) {
    const qx = px + ux * at, qy = py + uy * at;
    steep = Math.max(steep, (land(qx, qy) + (at < S.near ? wall(qx, qy) : 0) - eye) / at);
  }
  return clamp((foot + tall - eye - steep * distance) / tall, 0, 1);
}

/** Has the player a clear sight of enough of what stands at (x, y), `tall` high, to know what is meant? */
export function inView({ map, player }: World, worldX: number, worldY: number, tall: number, wide: number) {
  const eye = heightAt(map, player.x, player.y) + (player.z || 0) + (PLAYER.eye[player.mode as 'mech' | 'pilot'] ?? PLAYER.eye.mech);
  return shownFrom(
    [player.x, player.y, eye], { x: worldX, y: worldY, foot: landAt(map, worldX, worldY), tall, wide },
    (qx, qy) => landAt(map, qx, qy), (qx, qy) => shotBlocked(map, qx, qy)?.height ?? 0
  ) > S.share;
}
