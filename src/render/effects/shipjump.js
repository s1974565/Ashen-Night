// A ship that jumps, or has just come (berth: jumpLook of core/ship.js, shipLeaves of core/opening.js): the light that gathers on it, the glow of its engines and the streak it leaves in the air.
import { OPENING, SHIP } from '../../config/index.js';
import { shipAt } from '../../core/ship.js';
import { rgb } from './util.js';

const J = OPENING.jump;
const near = {}, far = {}; // scratch

/** Drawn into `tracers`; ends: those of its design (SHIP.ends). Returns draw(ship, berth). */
export function createShipJump({ lights, camPos }, tracers, ends = SHIP.ends) {
  const C = { core: [1, 1, 1], jump: rgb(J.color) }, stern = ends.engines * SHIP.scale, id = {};

  function flash(ship, glow) {
    const { glow: [size, gain], across: [long, thin], field: [level, reach, life] } = SHIP.jump.light, k = glow * glow;
    const ax = Math.cos(ship.yaw) * long * glow, az = -Math.sin(ship.yaw) * long * glow;
    tracers.glow(ship.x, ship.y, ship.z, size * (0.35 + 0.65 * glow), C.jump, gain * k);
    tracers.glow(ship.x, ship.y, ship.z, size * 0.3 * glow, C.core, gain * 0.6 * k);
    for (const side of [-1, 1]) tracers.add(ship.x + ax * side, ship.y, ship.z + az * side, ship.x, ship.y, ship.z, thin, C.jump, gain * k, 0);
    const d = Math.hypot(ship.x - camPos.x, ship.z - camPos.z) || 1, off = reach * 0.3;
    lights.pulse(camPos.x + ((ship.x - camPos.x) / d) * off, camPos.y + off * 0.8, camPos.z + ((ship.z - camPos.z) / d) * off, J.color, level * k, reach, life, id);
  }

  return (ship, berth) => {
    const { over, leaving, ahead, trail, engines, seen, glow } = berth, [width, gain] = J.trail, off = over || leaving;
    if (glow > 0.01) flash(ship, glow);
    if (engines * seen > 0.01) {
      shipAt(ship, { ...berth, ahead: ahead + stern * berth.stretch }, near);
      tracers.glow(near.x, near.y + 30 * SHIP.scale, near.z, J.flare * (0.5 + 0.5 * engines), C.jump, engines * engines * seen);
    }
    if (trail <= 0) return;
    shipAt(ship, { ...berth, ahead: off ? Math.max(0, ahead - J.reach) : -J.reach }, near);
    shipAt(ship, { ...berth, ahead: off ? ahead : Math.min(0, ahead) }, far);
    tracers.add(near.x, near.y, near.z, far.x, far.y, far.z, width, C.jump, gain * trail, off ? 0.1 : 0);
    tracers.add(near.x, near.y, near.z, far.x, far.y, far.z, width * 0.3, C.core, gain * 0.6 * trail, off ? 0.1 : 0);
  };
}
