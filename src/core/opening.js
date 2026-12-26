// The path of the opening drop (config/opening.js), shared by the camera, the effects and the sounds.
import { OPENING as O } from '../config/opening.js';
import { clamp, smoothstep } from './math.js';

const RELEASE = O.hold, BRAKE = O.hold + O.fall;
/** Seconds from the start of the drop to the landing. */
export const OPENING_TIME = BRAKE + O.brake;

/** How high above its start the machine lets go on a map with this fog density. */
export const dropHeight = (fogDensity) => clamp(O.height.clear / Math.max(fogDensity, 1e-6), O.height.least, O.height.most);

/**
 * The drop `t` s after it began, from `height` above the start, written to out: { height (left), behind (units back from the start), tilt
 * (radians added to the view's pitch), speed and thrust (0..1), berth (1: the ship is right overhead, 0: at its place) }.
 */
export function dropAt(t, height, out) {
  const falling = clamp(t - RELEASE, 0, O.fall), braking = clamp(t - BRAKE, 0, O.brake), left = O.brake - braking;
  const pull = (height - (O.touch * O.brake) / 2) / (O.fall * (O.fall + O.brake) / 2), top = pull * O.fall;
  const slowed = (top - O.touch) / O.brake;
  out.height = braking > 0 ? left * (O.touch + (slowed * left) / 2) : height - (pull * falling * falling) / 2;
  out.behind = O.behind.share * height * (Math.max(0, out.height) / height) ** O.behind.bend;
  out.tilt = (O.tilt.hold + (O.tilt.fall - O.tilt.hold) * smoothstep(RELEASE, RELEASE + O.tilt.over, t))
    * (1 - smoothstep(OPENING_TIME - O.tilt.level, OPENING_TIME, t));
  out.speed = braking > 0 ? left / O.brake : falling / O.fall;
  out.thrust = smoothstep(0, 0.15, braking) * (1 - smoothstep(O.brake - 0.1, O.brake, braking));
  out.berth = 1 - smoothstep(RELEASE + O.berth.leave, BRAKE, t);
  return out;
}

/** The event that falls between two moments of the drop, if any: the release or the brake. */
export function dropCue(from, to) {
  if (from < RELEASE && to >= RELEASE) return 'dropRelease';
  return from < BRAKE && to >= BRAKE ? 'dropBrake' : null;
}
