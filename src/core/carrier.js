// The way of a carrier (sim/carriers.js): out of the ship's hangar, down onto its place, up again and back. Shared by what draws and what sounds.
import { CARRIER } from '../config/carrier.js';
import { angleDiff, clamp, lerp, smoothstep } from './math.js';

const { arrive: ARRIVE, wait: WAIT, leave: LEAVE, over: OVER, hover: HOVER, brake: BRAKE, haste: HASTE, tilt: TILT } = CARRIER;

/** Is what it brings still on its hooks? */
export const loaded = (c) => c.t < ARRIVE;
export const carrierGone = (c) => c.t >= ARRIVE + WAIT + LEAVE;

/**
 * Where it is (three.js space; y: what hangs under it touches the ground at c.z) and how it stands: { x, y, z, yaw (sim angle), pitch, roll,
 * push (0..1, how hard its engines work) }. ship: shipOver's. It flies nose first and sets its load down facing c.face.
 */
export function carrierAt(c, ship, out) {
  const s = Math.min(1, c.t / ARRIVE), q = clamp((c.t - ARRIVE - WAIT) / LEAVE, 0, 1), [door] = ship.ports.hangar;
  const way = Math.atan2(c.y - door.z, c.x - door.x), near = Math.min(1, s / OVER);
  const far = q ? q ** HASTE : (1 - near) ** BRAKE; // share of the way it is off its place
  const above = HOVER * (q ? smoothstep(0, 0.35, q) : 1 - smoothstep(OVER * 0.85, 1, s));
  out.x = lerp(c.x, door.x, far);
  out.y = lerp(c.z + above, door.y, far);
  out.z = lerp(c.y, door.z, far);
  const from = q ? c.face : way, turn = angleDiff(from, q ? way + Math.PI : c.face), turned = q ? smoothstep(0.05, 0.5, q) : smoothstep(0.35, 0.95, near);
  out.yaw = from + turn * turned;
  out.pitch = TILT * (Math.sin(Math.PI * near) - Math.sin(Math.PI * Math.min(1, q * 1.4)));
  out.roll = Math.sin(Math.PI * turned) * TILT * clamp(turn, -1, 1);
  out.push = q ? 1 - q * 0.6 : lerp(0.5, 1, smoothstep(0.4, 0.8, s));
  return out;
}
