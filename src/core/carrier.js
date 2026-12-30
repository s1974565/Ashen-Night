// The way of a carrier (sim/carriers.js): out of the ship's hangar, down onto its place, up again and back. Shared by what draws and what sounds.
import { CARRIER, FERRY, PICKUP } from '../config/carrier.js';
import { TAU, angleDiff, clamp, lerp, smoothstep } from './math.js';
import { asOf, raisedBy } from './ship.js';

const { arrive: ARRIVE, wait: WAIT, leave: LEAVE, over: OVER, hover: HOVER, brake: BRAKE, haste: HASTE, climb: CLIMB, tilt: TILT, bob: BOB, rest: REST } = CARRIER;
const { ride: RIDE, reel: REEL, wait: STAY } = PICKUP;
/** The moment from which it only has to sink: one that waits high over its place stays there. */
export const OVER_PLACE = ARRIVE * OVER;

/** Is there a machine on its hooks: one it brings, or one it has come to fetch? */
export const loaded = (c) => (c.job === 'bring' ? c.t < ARRIVE : c.job === 'grip' && !!c.from);
/** Is it still on its way in, or at its place? */
export const outbound = (c) => c.t < ARRIVE + WAIT;
export const carrierGone = (c) => c.job !== 'home' && c.t >= ARRIVE + WAIT + LEAVE;

/**
 * Where it is (three.js space; y: what hangs under it touches the ground at c.z) and how it stands: { x, y, z, yaw (sim angle), pitch, roll,
 * push (0..1, how hard its engines work) }. ship: shipOver's. It flies nose first and sets its load down facing c.face.
 * c.rise: so much higher than straight it flies on its way, over the land around its place (sim/landway.js).
 * One that comes for the player (job 'home') comes in higher by the share c.high of PICKUP.wait.high, and stays over its place at c.z from ARRIVE on, c.hang s by now, until c.ride counts the s of the way up.
 */
export function carrierAt(c, ship, out) {
  if (c.job === 'home' && c.t >= ARRIVE) return hanging(c, out);
  const s = Math.min(1, c.t / ARRIVE), q = clamp((c.t - ARRIVE - WAIT) / LEAVE, 0, 1), [door] = asOf(ship, c.jumps).ports.hangar;
  const way = Math.atan2(c.y - door.z, c.x - door.x), near = Math.min(1, s / OVER);
  const far = q ? q ** HASTE : (1 - near) ** BRAKE; // share of the way it is off its place
  const above = STAY.high * smoothstep(0, 1, c.high ?? 0) + HOVER * (q ? smoothstep(0, CLIMB, q) : 1 - smoothstep(OVER * 0.85, 1, s));
  out.x = lerp(c.x, door.x, far);
  out.y = lerp(c.z + above, door.y, far) + raisedBy(c.rise, far);
  out.z = lerp(c.y, door.z, far);
  const from = q ? c.face : way, turn = angleDiff(from, q ? way + Math.PI : c.face), turned = q ? smoothstep(0.05, 0.5, q) : smoothstep(0.35, 0.95, near);
  out.yaw = from + turn * turned;
  out.pitch = TILT * (Math.sin(Math.PI * near) - Math.sin(Math.PI * Math.min(1, q * 1.4)));
  out.roll = Math.sin(Math.PI * turned) * TILT * clamp(turn, -1, 1);
  out.push = (q ? 1 - q * 0.6 : lerp(0.5, 1, smoothstep(0.4, 0.8, s))) * lerp(1, REST.push, c.rest);
  return out;
}

/** Share of the way up at the share u of its time: it gathers speed over the first `gather` of it, and then keeps it. */
const climbed = (u, g = RIDE.gather) => (u < g ? (u * u) / (2 * g) : u - g / 2) / (1 - g / 2);

/** The one that has come for the player: over its place, breathing a little, and then straight up from there with the player under it. */
function hanging(c, out) {
  const [high, every, roll] = BOB, u = clamp(c.ride / RIDE.time, 0, 1), still = 1 - smoothstep(0, RIDE.still, u), wave = (c.hang / every) * TAU;
  out.x = c.x;
  out.y = c.z + Math.sin(wave) * high * still + RIDE.rise * climbed(u);
  out.z = c.y;
  out.yaw = c.face;
  out.pitch = 0;
  out.roll = Math.cos(wave * 0.5) * roll * still;
  out.push = u ? lerp(1, 0.6, u) : 0.9;
  return out;
}

const at = {}; // scratch
/**
 * Where the feet of the player are whom the carrier of `lift` (world.lift) takes along, written to out { x, y (up, three.js), z, slack (0..1: how much of the cables
 * is still out) }: they stand at lift.from {x, y, z (ground)}, the cables come down, take up the slack with a jerk and reel in.
 */
export function riderAt(lift, ship, out) {
  const { from, state, t } = lift, u = state === 'reel' ? clamp((t - REEL.latch) / (REEL.time - REEL.latch), 0, 1) : 1;
  carrierAt(lift.carrier, ship, at);
  const k = smoothstep(0, 1, u), jerk = state === 'reel' && t > REEL.latch ? Math.sin(Math.min(1, (t - REEL.latch) / 0.28) * Math.PI) * REEL.jerk : 0;
  out.x = lerp(from.x, at.x, k);
  out.z = lerp(from.y, at.z, k);
  out.y = lerp(from.z, at.y, k) + jerk * (1 - k);
  out.slack = state === 'reel' ? clamp(t / REEL.latch, 0, 1) : 1;
  return out;
}

/**
 * What hangs on the grip of a carrier that has come for it (job 'grip'), written to out { x, y (up, three.js), z, yaw (sim angle), pitch, roll, twist (of its turret) }: at first as it stood, c.from {x, y, z (ground), face, aim}, and in the grip by the time it lifts off.
 */
export function grippedAt(c, ship, out) {
  carrierAt(c, ship, out);
  const { x, y, z, face, aim } = c.from, k = smoothstep(0, WAIT, c.t - ARRIVE);
  out.x = lerp(x, out.x, k);
  out.y = lerp(z, out.y, k);
  out.z = lerp(y, out.z, k);
  out.yaw = face + angleDiff(face, out.yaw) * k;
  out.twist = angleDiff(face, aim) * (1 - k);
  return out;
}

const { floor: FLOOR, hinge: HINGE, long: LONG, shut: SHUT } = FERRY.ramp;
/** The foot of its ramp, so far `beside` the middle of it: [x, y]. */
export const footOf = (c, beside = 0, back = 0) => alongHull(c, HINGE - LONG - back, beside);
/** A point `ahead` of the middle of its hull and to the `right` of it: [x, y]. */
export const alongHull = ({ x, y, face }, ahead, right = 0) => [x + Math.cos(face) * ahead - Math.sin(face) * right, y + Math.sin(face) * ahead + Math.cos(face) * right];
/** How far (px, py) is [ahead of the middle of its hull, to the right of it]. */
export function fromHull({ x, y, face }, px, py) {
  const c = Math.cos(face), s = Math.sin(face), dx = px - x, dy = py - y;
  return [dx * c + dy * s, dy * c - dx * s];
}
/** Radians its ramp hangs down behind it: below zero it is folded up. `slope`: how far it hangs once it lies on the ground. */
export const rampAt = ({ ramp, slope }) => lerp(-SHUT, slope, smoothstep(0, 1, ramp));
/** The `slope` of a ramp whose foot is on ground at `foot`, with the carrier on ground at z. */
export const slopeTo = (z, foot) => Math.asin(clamp((z + FLOOR - foot) / LONG, -0.5, 0.5));
/** Height of what one walks on who is `s` along the way from the foot of the ramp, at `foot`, into the hold. */
export const wayUp = ({ z }, foot, s) => lerp(foot, z + FLOOR, Math.min(1, s / LONG));
