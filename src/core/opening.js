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
 * (radians added to the view's pitch), speed and thrust (0..1) }.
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
  return out;
}

const { wait: WAIT, go: GO, gone: GONE, come: COME, settle: SETTLE } = O.jump, ARRIVES = WAIT + GO + GONE;
/** Seconds from the landing until the ship is back in sight, at its place. */
export const SHIP_THERE = ARRIVES + COME;

/**
 * What the ship does meanwhile, `since` s after it let go and `landed` s after the landing (< 0: still falling), written to out: { over (above
 * the drop, or at its place outside the arena), ahead (units along its keel) and up from there, stretch (along the keel), seen, engines and
 * trail (0..1: how much of it shows, how hard its engines work, the streak behind it) }.
 */
export function shipLeaves(since, landed, out) {
  const { climb } = O.berth, { reach, stretch, glide, fade } = O.jump, t = Math.max(0, since);
  const go = clamp((landed - WAIT) / GO, 0, 1), come = clamp((landed - ARRIVES) / COME, 0, 1), rest = clamp((landed - ARRIVES) / SETTLE, 0, 1);
  out.over = landed < ARRIVES;
  out.ahead = out.over ? (climb[0] * t * t) / 2 + reach * go ** 3 : -reach * (1 - come) ** 4 - glide * (1 - rest) ** 3;
  out.up = out.over ? (climb[1] * t * t) / 2 : 0;
  out.stretch = 1 + (stretch - 1) * (out.over ? go * go : (1 - come) ** 2);
  out.seen = out.over ? 1 - smoothstep(0.5, 0.95, go) : smoothstep(0.1, 0.7, come);
  out.engines = out.over ? smoothstep(0, WAIT, landed) : (1 - rest) ** 2;
  const from = out.over ? WAIT + GO : ARRIVES + COME; // s at which the streak begins to fade
  out.trail = (out.over ? go : come) * (1 - smoothstep(0, fade, landed - from));
  return out;
}

/** The event that falls between two moments of the drop, if any: the release or the brake. */
export function dropCue(from, to) {
  if (from < RELEASE && to >= RELEASE) return 'dropRelease';
  return from < BRAKE && to >= BRAKE ? 'dropBrake' : null;
}
