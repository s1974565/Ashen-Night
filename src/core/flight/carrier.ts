import type { JumpShip } from './ship.ts';
import type { Vector } from '../curve.ts';
interface Hull { x: number; y: number; face: number }
interface Cargo extends Vector { face: number; aim: number }
interface Carrier extends Hull {
  job: string; t: number; z: number; rise: number; rest: number; jumps: number;
  hang?: number; high?: number; ride?: number; from?: Cargo | null;
}
interface Lift { from: Vector; state: string; t: number; carrier: Carrier }
export interface CarrierPose extends Vector { yaw: number; pitch: number; roll: number; push: number }
type Rider = Vector & { slack: number };
type Payload = CarrierPose & { twist: number };

// The way of a carrier (sim/carriers.ts): out of the ship's hangar, down onto its place, up again and back. Shared by what draws and what sounds.
import { CARRIER, FERRY, PICKUP } from '../../config/fleet/carrier.ts';
import { TAU, angleDiff, clamp, lerp, smoothstep } from '../math.ts';
import { asOf, raisedBy } from './ship.ts';

const { arrive: ARRIVE, wait: WAIT, leave: LEAVE, over: OVER, hover: HOVER, brake: BRAKE, haste: HASTE, climb: CLIMB, tilt: TILT, bob: BOB, rest: REST } = CARRIER;
const { ride: RIDE, reel: REEL, wait: STAY } = PICKUP;
/** The moment from which it only has to sink: one that waits high over its place stays there. */
export const OVER_PLACE = ARRIVE * OVER;

/** Is there a machine on its hooks: one it brings, or one it has come to fetch? */
export const loaded = (carrier: Pick<Carrier, 'job' | 't' | 'from'>) => (carrier.job === 'bring' ? carrier.t < ARRIVE : carrier.job === 'grip' && !!carrier.from);
/** Is it still on its way in, or at its place? */
export const outbound = (carrier: { t: number }) => carrier.t < ARRIVE + WAIT;
export const carrierGone = (carrier: { t: number; job: string }) => carrier.job !== 'home' && carrier.t >= ARRIVE + WAIT + LEAVE;

/**
 * Where it is (three.js space; y: what hangs under it touches the ground at c.z) and how it stands: { x, y, z, yaw (sim angle), pitch, roll,
 * push (0..1, how hard its engines work) }. ship: shipOver's. It flies nose first and sets its load down facing c.face.
 * c.rise: so much higher than straight it flies on its way, over the land around its place (sim/landway.ts).
 * One that comes for the player (job 'home') comes in higher by the share c.high of PICKUP.wait.high, and stays over its place at c.z from ARRIVE on, c.hang s by now, until c.ride counts the s of the way up.
 */
export function carrierAt(carrier: Carrier, ship: JumpShip, out: Partial<CarrierPose>) {
  if (carrier.job === 'home' && carrier.t >= ARRIVE) return hanging(carrier, out);
  const arrival = Math.min(1, carrier.t / ARRIVE), departure = clamp((carrier.t - ARRIVE - WAIT) / LEAVE, 0, 1), [door] = asOf(ship, carrier.jumps).ports.hangar;
  const way = Math.atan2(carrier.y - door.z, carrier.x - door.x), near = Math.min(1, arrival / OVER);
  const far = departure ? departure ** HASTE : (1 - near) ** BRAKE; // share of the way it is off its place
  const above = STAY.high * smoothstep(0, 1, carrier.high ?? 0) + HOVER * (departure ? smoothstep(0, CLIMB, departure) : 1 - smoothstep(OVER * 0.85, 1, arrival));
  out.x = lerp(carrier.x, door.x, far);
  out.y = lerp(carrier.z + above, door.y, far) + raisedBy(carrier.rise, far);
  out.z = lerp(carrier.y, door.z, far);
  const from = departure ? carrier.face : way, turn = angleDiff(from, departure ? way + Math.PI : carrier.face), turned = departure ? smoothstep(0.05, 0.5, departure) : smoothstep(0.35, 0.95, near);
  out.yaw = from + turn * turned;
  out.pitch = TILT * (Math.sin(Math.PI * near) - Math.sin(Math.PI * Math.min(1, departure * 1.4)));
  out.roll = Math.sin(Math.PI * turned) * TILT * clamp(turn, -1, 1);
  out.push = (departure ? 1 - departure * 0.6 : lerp(0.5, 1, smoothstep(0.4, 0.8, arrival))) * lerp(1, REST.push, carrier.rest);
  return out as CarrierPose;
}

/** Share of the way up at the share u of its time: it gathers speed over the first `gather` of it, and then keeps it. */
const climbed = (progress: number, gather = RIDE.gather) => (progress < gather ? (progress * progress) / (2 * gather) : progress - gather / 2) / (1 - gather / 2);

/** The one that has come for the player: over its place, breathing a little, and then straight up from there with the player under it. */
function hanging(carrier: Carrier, out: Partial<CarrierPose>) {
  const [high, every, roll] = BOB, progress = clamp(carrier.ride! / RIDE.time, 0, 1), still = 1 - smoothstep(0, RIDE.still, progress), wave = (carrier.hang! / every) * TAU;
  out.x = carrier.x;
  out.y = carrier.z + Math.sin(wave) * high * still + RIDE.rise * climbed(progress);
  out.z = carrier.y;
  out.yaw = carrier.face;
  out.pitch = 0;
  out.roll = Math.cos(wave * 0.5) * roll * still;
  out.push = progress ? lerp(1, 0.6, progress) : 0.9;
  return out as CarrierPose;
}

const at = {} as CarrierPose; // scratch
/**
 * Where the feet of the player are whom the carrier of `lift` (world.lift) takes along, written to out { x, y (up, three.js), z, slack (0..1: how much of the cables
 * is still out) }: they stand at lift.from {x, y, z (ground)}, the cables come down, take up the slack with a jerk and reel in.
 */
export function riderAt(lift: Lift, ship: JumpShip, out: Partial<Rider>) {
  const { from, state, t: seconds } = lift, progress = state === 'reel' ? clamp((seconds - REEL.latch) / (REEL.time - REEL.latch), 0, 1) : 1;
  carrierAt(lift.carrier, ship, at);
  const blend = smoothstep(0, 1, progress), jerk = state === 'reel' && seconds > REEL.latch ? Math.sin(Math.min(1, (seconds - REEL.latch) / 0.28) * Math.PI) * REEL.jerk : 0;
  out.x = lerp(from.x, at.x, blend);
  out.z = lerp(from.y, at.z, blend);
  out.y = lerp(from.z, at.y, blend) + jerk * (1 - blend);
  out.slack = state === 'reel' ? clamp(seconds / REEL.latch, 0, 1) : 1;
  return out as Rider;
}

/**
 * What hangs on the grip of a carrier that has come for it (job 'grip'), written to out { x, y (up, three.js), z, yaw (sim angle), pitch, roll, twist (of its turret) }: at first as it stood, c.from {x, y, z (ground), face, aim}, and in the grip by the time it lifts off.
 */
export function grippedAt(carrier: Carrier, ship: JumpShip, out: Partial<Payload>) {
  const carried = carrierAt(carrier, ship, out);
  const { x, y, z, face, aim } = carrier.from!, blend = smoothstep(0, WAIT, carrier.t - ARRIVE);
  out.x = lerp(x, carried.x, blend);
  out.y = lerp(z, carried.y, blend);
  out.z = lerp(y, carried.z, blend);
  out.yaw = face + angleDiff(face, carried.yaw) * blend;
  out.twist = angleDiff(face, aim) * (1 - blend);
  return out as Payload;
}

const { floor: FLOOR, hinge: HINGE, long: LONG, shut: SHUT } = FERRY.ramp;
/** The foot of its ramp, so far `beside` the middle of it: [x, y]. */
export const footOf = (carrier: Hull, beside = 0, back = 0) => alongHull(carrier, HINGE - LONG - back, beside);
/** A point `ahead` of the middle of its hull and to the `right` of it: [x, y]. */
export const alongHull = ({ x, y, face }: Hull, ahead: number, right = 0): [number, number] => [x + Math.cos(face) * ahead - Math.sin(face) * right, y + Math.sin(face) * ahead + Math.cos(face) * right];
/** How far (px, py) is [ahead of the middle of its hull, to the right of it]. */
export function fromHull({ x, y, face }: Hull, px: number, py: number):  [number, number] {
  const cosine = Math.cos(face), sine = Math.sin(face), dx = px - x, dy = py - y;
  return [dx * cosine + dy * sine, dy * cosine - dx * sine];
}
/** Radians its ramp hangs down behind it: below zero it is folded up. `slope`: how far it hangs once it lies on the ground. */
export const rampAt = ({ ramp, slope }: { ramp: number; slope: number }) => lerp(-SHUT, slope, smoothstep(0, 1, ramp));
/** The `slope` of a ramp whose foot is on ground at `foot`, with the carrier on ground at z. */
export const slopeTo = (z: number, foot: number) => Math.asin(clamp((z + FLOOR - foot) / LONG, -0.5, 0.5));
/** Height of what one walks on who is `s` along the way from the foot of the ramp, at `foot`, into the hold. */
export const wayUp = ({ z }: { z: number }, foot: number, distance: number) => lerp(foot, z + FLOOR, Math.min(1, distance / LONG));
