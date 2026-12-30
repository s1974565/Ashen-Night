// The path of the opening drop (config/opening.js), shared by the simulation, the camera, the effects and the sounds.
import { OPENING as O, PLATFORM } from '../config/opening.js';
import { clamp, lerp, smoothstep } from './math.js';

const RELEASE = O.hold, BRAKE = O.hold + O.fall;
/** Seconds from the start of the drop until the platform stands, and until the clamps let the player go. */
export const TOUCH_TIME = BRAKE + O.brake;
export const OPENING_TIME = TOUCH_TIME + O.clamps;

/** How fast it falls once it has gathered way, so that the brake ends on the ground. */
export const FALL_SPEED = (O.height - (O.touch * O.brake) / 2) / (O.fall - O.gather / 2 + O.brake / 2);

/** How high above its start the machine is `t` s after the drop began; `extra`: it was let go so many s earlier, from that much higher up. */
export function heightAtTime(t, extra = 0) {
  const falling = clamp(t - RELEASE + extra, 0, O.fall + extra), left = O.brake - clamp(t - BRAKE, 0, O.brake), gathering = Math.min(falling, O.gather);
  if (t >= BRAKE) return left * (O.touch + ((FALL_SPEED - O.touch) * left) / (2 * O.brake));
  return O.height + FALL_SPEED * extra - FALL_SPEED * ((gathering * gathering) / (2 * O.gather) + falling - gathering);
}

/** How high over the ground the player still is in the opening drop; 0 once it is over. */
export const fallOf = ({ opening }) => (opening ? Math.max(0, heightAtTime(opening.t, opening.extra)) : 0);

/** When it falls through a height, s after the drop began. */
export const timeAtHeight = (h) => RELEASE + O.gather / 2 + (O.height - h) / FALL_SPEED;

/** Whether a map's clouds are a closed cover, which the drop goes through. */
export const isClosed = ({ pall, weather: { kind, open } }) => !pall && !open && O.clouds.low.kinds.includes(kind);

/** How high over the start the clouds of a map hang; null under an open sky, and where ash hangs instead of them (map.pall). */
export const cloudsOver = (map) => (map.pall || map.weather.open ? null : isClosed(map) ? O.clouds.low.at : O.clouds.at);

/** The drop `t` s after it began, straight down on the start, written to out: { height (left), speed and thrust (0..1) }. */
export function dropAt(t, out, extra = 0) {
  const height = heightAtTime(t, extra), braking = clamp(t - BRAKE, 0, O.brake);
  out.height = Math.max(0, height);
  out.speed = t < BRAKE ? clamp((t - RELEASE + extra) / O.gather, 0, 1) : 1 - braking / O.brake;
  out.thrust = smoothstep(0, O.thrust.rise, braking) * (1 - smoothstep(O.brake - 0.08, O.brake + 0.1, t - BRAKE));
  return out;
}

const { brake: STOP, from: STOP_AT, height: SEEN_AT, behind: SLANT } = PLATFORM.fight, HASTE = (2 * STOP_AT) / STOP - O.touch;
/** A platform that brings a machine into a fight, `left` s before it stands, written to out: { height, behind (how far it is off toward the ship), thrust (0..1), seen }. */
export function rushAt(left, out) {
  const t = Math.max(0, left), u = Math.min(1, t / STOP);
  out.height = t < STOP ? t * (O.touch + ((HASTE - O.touch) * u) / 2) : STOP_AT + HASTE * (t - STOP);
  out.behind = SLANT * out.height;
  out.thrust = smoothstep(STOP + 0.12, STOP, t);
  out.seen = out.height < SEEN_AT;
  return out;
}

/** How far down the seat looks by itself `t` s after the drop began (radians). calm: while it hangs. */
export function gazeAt(t, extra = 0, calm = O.view.calm) {
  const { over, down, level: [before, after] } = O.view;
  return lerp(calm, down, smoothstep(RELEASE - 0.6, RELEASE - 0.6 + over, t + extra)) * (1 - smoothstep(BRAKE - before, BRAKE + after, t));
}

const { wait: WAIT, go: GO, gone: GONE, come: COME, settle: SETTLE } = O.jump, ARRIVES = WAIT + GO + GONE;
/** Seconds from the landing until the ship is back in sight, at its place. */
export const SHIP_THERE = ARRIVES + COME;

/** How far something is after t s that gathers way at `a` up to the speed `most`. */
const sailed = (a, most, t) => (t < most / a ? (a * t * t) / 2 : most * t - (most * most) / (2 * a));

/**
 * What the ship does meanwhile, `since` s after it let go and `landed` s after the landing (< 0: still falling), written to out: { over (above
 * the drop, or at its place outside the arena), ahead (units along its keel) and up from there, stretch (along the keel), seen, engines and
 * trail (0..1: how much of it shows, how hard its engines work, the streak behind it) }.
 */
export function shipLeaves(since, landed, out) {
  const { climb, most } = O.berth, { reach, stretch, glide, fade } = O.jump, t = Math.max(0, since);
  const go = clamp((landed - WAIT) / GO, 0, 1), come = clamp((landed - ARRIVES) / COME, 0, 1), rest = clamp((landed - ARRIVES) / SETTLE, 0, 1);
  out.over = landed < ARRIVES;
  out.ahead = out.over ? sailed(climb[0], most, t) + reach * go ** 3 : -reach * (1 - come) ** 4 - glide * (1 - rest) ** 3;
  out.up = out.over ? sailed(climb[1], most, t) : 0;
  out.stretch = 1 + (stretch - 1) * (out.over ? go * go : (1 - come) ** 2);
  out.seen = out.over ? 1 - smoothstep(0.5, 0.95, go) : smoothstep(0.1, 0.7, come);
  out.engines = out.over ? smoothstep(0, WAIT, landed) : (1 - rest) ** 2;
  const from = out.over ? WAIT + GO : ARRIVES + COME; // s at which the streak begins to fade
  out.trail = (out.over ? go : come) * (1 - smoothstep(0, fade, landed - from));
  return out;
}

/**
 * The events that fall between two moments of the drop: it is let go, through the clouds, has the field under it, brakes, stands. extra: as in heightAtTime(); open:
 * the height at which it comes out of the clouds, or is below them where it goes through none (`clear`).
 */
export function dropCues(from, to, { extra = 0, open = O.clouds.at - O.clouds.half, clear = false } = {}) {
  const clouds = timeAtHeight(open), cues = [[RELEASE - extra, 'dropRelease'], ...(clear ? [] : [[clouds, 'dropClouds']]), [clouds + O.words, 'dropView'], [BRAKE, 'dropBrake'], [TOUCH_TIME, 'dropLand']];
  return cues.filter(([at]) => from < at && to >= at).map(([, type]) => type);
}

/** The deck of a platform under a point `d` from its middle: how high one stands there; it ends in ramps. */
export function deckAt(d, { deck, flat, ramp }) {
  return d >= ramp ? 0 : deck * Math.min(1, (ramp - d) / (ramp - flat));
}
