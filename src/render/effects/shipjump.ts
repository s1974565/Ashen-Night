// A ship that jumps, or has just come (berth: jumpLook of core/flight/ship.ts, shipLeaves of core/flight/opening.ts): the light that gathers on it, the glow of its engines and the streak it leaves in the air.
import type { Pose } from '../../core/flight/ship.ts';
import type { RenderEnv } from '../types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Streaks } from './streaks.ts';
import { OPENING, SHIP } from '../../config/index.ts';
import { shipAt } from '../../core/flight/ship.ts';
import { rgb } from './util.ts';

const jumpLook = OPENING.jump;
type Ship = Pose;
const near: Ship = { x: 0, y: 0, z: 0, yaw: 0 }, far = { ...near }; // scratch

/** Drawn into `tracers`; ends: those of its design (SHIP.ends). Returns draw(ship, berth). */
export function createShipJump({ lights, camPos }: Toolkit, tracers: Streaks, ends: (typeof SHIP.ends | { engines: number }) = SHIP.ends) {
  const colors = { core: [1, 1, 1], jump: rgb(jumpLook.color) }, stern = ends.engines * SHIP.scale, id = {};

  function flash(ship: Ship, glow: number) {
    const { glow: [size, gain], across: [long, thin], field: [level, reach, life] } = SHIP.jump.light, strength = glow * glow;
    const ax = Math.cos(ship.yaw) * long * glow, az = -Math.sin(ship.yaw) * long * glow;
    tracers.glow(ship.x, ship.y, ship.z, size * (0.35 + 0.65 * glow), colors.jump, gain * strength);
    tracers.glow(ship.x, ship.y, ship.z, size * 0.3 * glow, colors.core, gain * 0.6 * strength);
    for (const side of [-1, 1]) tracers.add(ship.x + ax * side, ship.y, ship.z + az * side, ship.x, ship.y, ship.z, thin, colors.jump, gain * strength, 0);
    const distance = Math.hypot(ship.x - camPos.x, ship.z - camPos.z) || 1, off = reach * 0.3;
    lights.pulse(
      camPos.x + ((ship.x - camPos.x) / distance) * off, camPos.y + off * 0.8,
      camPos.z + ((ship.z - camPos.z) / distance) * off, jumpLook.color, level * strength, reach, life, id
    );
  }

  return (ship: Ship, berth: RenderEnv['ship']['berth']) => {
    const { over, leaving, ahead, trail, engines, seen, glow } = berth, [width, gain] = jumpLook.trail, off = over || leaving;
    if (glow !== undefined && glow > 0.01) flash(ship, glow);
    if (engines * seen > 0.01) {
      shipAt(ship, { ...berth, ahead: ahead + stern * berth.stretch }, near);
      tracers.glow(near.x, near.y + 30 * SHIP.scale, near.z, jumpLook.flare * (0.5 + 0.5 * engines), colors.jump, engines * engines * seen);
    }
    if (trail <= 0) return;
    shipAt(ship, { ...berth, ahead: off ? Math.max(0, ahead - jumpLook.reach) : -jumpLook.reach }, near);
    shipAt(ship, { ...berth, ahead: off ? ahead : Math.min(0, ahead) }, far);
    tracers.add(near.x, near.y, near.z, far.x, far.y, far.z, width, colors.jump, gain * trail, off ? 0.1 : 0);
    tracers.add(near.x, near.y, near.z, far.x, far.y, far.z, width * 0.3, colors.core, gain * 0.6 * trail, off ? 0.1 : 0);
  };
}
