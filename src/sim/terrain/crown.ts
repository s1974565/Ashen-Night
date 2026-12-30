import type { Crown } from './types.ts';
// The tops of the walls of Reedwater are ground one walks on (RAMPART.crown), too narrow for the cells of the height grid. map.crown: {x, y (the middle of the rings), outer, inner (by piece, k + reach:
// does it still stand, and shut?), free ({outer, inner}: may the player go over it? player/overwall.ts)}, null on maps without them.
// A top goes a little farther out than anybody gets before they are held back (RAMPART.crown.brim): beyond it lies the foot of the wall, far below.
import { RAMPART } from '../../config/index.ts';
import { NORTH, angleDiff, clamp, lerp, smoothstep } from '../../core/math.ts';

const { over, ramp, rail, taper } = RAMPART.crown;
const RINGS = (['outer', 'inner'] as const).map((ring) => {
  const { r: radius, hh, each, reach } = RAMPART[ring];
  return { ring, r: radius, each, reach, least2: (radius + ramp[0]) ** 2, most2: (radius + rail - hh) ** 2, top: RAMPART.terrace[ring] + over };
});

/** Height at (x, y) where the ground under the walls is `h` high. */
export function crownAt(crown: Crown, positionX: number, positionY: number, height: number) {
  const dx = positionX - crown.x, dy = positionY - crown.y, d2 = dx * dx + dy * dy;
  if (dy > 0 || d2 > RINGS[0].most2) return height;
  for (const { ring, r: radius, each, reach, least2, most2, top } of RINGS) {
    if (d2 < least2 || d2 > most2) continue;
    const whole = crown[ring], angle = angleDiff(NORTH, Math.atan2(dy, dx)) / each, slot = Math.round(angle);
    if (!whole[slot + reach]) return height;
    const distance = Math.sqrt(d2), next = whole[clamp(slot + (angle < slot ? -1 : 1), -reach, reach) + reach], beside = next ? 1 : smoothstep(0, taper, (0.5 - Math.abs(angle - slot)) * each * distance);
    return Math.max(height, lerp(height, top, beside * smoothstep(ramp[0], ramp[1], distance - radius)));
  }
  return height;
}
