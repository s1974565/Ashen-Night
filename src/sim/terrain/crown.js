// The tops of the walls of Reedwater are ground one walks on (RAMPART.crown), too narrow for the cells of the height grid. map.crown: {x, y (the middle of the rings), outer, inner (by piece, k + reach:
// does it still stand, and shut?), free ({outer, inner}: may the player go over it? player/overwall.js)}, null on maps without them.
// A top goes a little farther out than anybody gets before they are held back (RAMPART.crown.brim): beyond it lies the foot of the wall, far below.
import { RAMPART as R } from '../../config/index.js';
import { NORTH, angleDiff, clamp, lerp, smoothstep } from '../../core/math.js';

const { over, ramp, rail, taper } = R.crown;
const RINGS = ['outer', 'inner'].map((ring) => {
  const { r, hh, each, reach } = R[ring];
  return { ring, r, each, reach, least2: (r + ramp[0]) ** 2, most2: (r + rail - hh) ** 2, top: R.terrace[ring] + over };
});

/** Height at (x, y) where the ground under the walls is `h` high. */
export function crownAt(crown, x, y, h) {
  const dx = x - crown.x, dy = y - crown.y, d2 = dx * dx + dy * dy;
  if (dy > 0 || d2 > RINGS[0].most2) return h;
  for (const { ring, r, each, reach, least2, most2, top } of RINGS) {
    if (d2 < least2 || d2 > most2) continue;
    const whole = crown[ring], u = angleDiff(NORTH, Math.atan2(dy, dx)) / each, k = Math.round(u);
    if (!whole[k + reach]) return h;
    const d = Math.sqrt(d2), next = whole[clamp(k + (u < k ? -1 : 1), -reach, reach) + reach], beside = next ? 1 : smoothstep(0, taper, (0.5 - Math.abs(u - k)) * each * d);
    return Math.max(h, lerp(h, top, beside * smoothstep(...ramp, d - r)));
  }
  return h;
}
