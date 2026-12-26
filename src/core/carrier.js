// The way of a carrier (sim/carriers.js): in from afar, down onto its place, up again and away in a wide turn. Shared by what draws and what sounds.
import { CARRIER } from '../config/carrier.js';
import { clamp, lerp, smoothstep } from './math.js';

const { arrive: ARRIVE, wait: WAIT, leave: LEAVE, from: FROM, high: HIGH, tilt: TILT, turn: TURN, over: OVER } = CARRIER;

/** Is what it brings still on its hooks? */
export const loaded = (c) => c.t < ARRIVE;
export const carrierGone = (c) => c.t >= ARRIVE + WAIT + LEAVE;

/** Where it is (three.js space; y: what hangs under it touches the ground at c.z) and how it stands: { x, y, z, yaw (sim angle), pitch, roll, push (0..1, how hard its engines work) }. */
export function carrierAt(c, out) {
  const s = Math.min(1, c.t / ARRIVE), q = clamp((c.t - ARRIVE - WAIT) / LEAVE, 0, 1);
  const near = Math.min(1, s / OVER), far = FROM * (1 - near) ** 2; // over its place before it is all the way down
  const turned = smoothstep(0, 0.6, q), way = c.face + (TURN * turned) / 2, gone = FROM * q ** 2.2;
  out.x = c.x - Math.cos(c.face) * far + Math.cos(way) * gone;
  out.z = c.y - Math.sin(c.face) * far + Math.sin(way) * gone;
  out.y = c.z + HIGH * (q ? smoothstep(0, 0.85, q) : lerp(1, 0, smoothstep(0.3, 1, s)));
  out.yaw = c.face + TURN * turned;
  out.pitch = TILT * (Math.sin(Math.PI * near) - Math.sin(Math.PI * Math.min(1, q * 1.4)));
  out.roll = Math.sin(Math.PI * turned) * TILT * Math.sign(TURN);
  out.push = q ? 1 - q * 0.6 : lerp(0.5, 1, smoothstep(0.4, 0.8, s));
  return out;
}
