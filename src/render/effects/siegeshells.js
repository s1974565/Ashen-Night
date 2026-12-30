// The shells of the great guns of a fortress on their way (sim/siegeguns.js): of the family of what falls from the ship (fromship.js), so that one can follow each from the barrel along
// its arc to where it bursts, through any weather.
import { DEFENCE, FX } from '../../config/index.js';
import { createFalls } from './fromship.js';
import { rgb } from './util.js';

const S = FX.siege, { gravity: G, muzzle: { up, ahead, beside } } = DEFENCE.turrets.siege;

/** Where the barrel ends that a `sentryShot` of a great gun has left: {x, y, z} in three; floor: the ground its gun's wall stands on. */
export const muzzleOf = ({ side, x, y, up: foot, aim, pitch }, floor) => ({
  x: x + Math.cos(aim) * Math.cos(pitch) * ahead - Math.sin(aim) * side * beside,
  y: floor + foot + up + Math.sin(pitch) * ahead,
  z: y + Math.sin(aim) * Math.cos(pitch) * ahead + Math.cos(aim) * side * beside,
});

/** The flight from `from` to `to` {x, y, z} in `flight` s under the shells' gravity: at(share of it, out) writes the place and which way it flies (dx, dy, dz). */
export function lob(from, to, flight) {
  const dx = to.x - from.x, dz = to.z - from.z, drop = (G * flight * flight) / 2, climb = to.y - from.y + drop;
  return (u, out) => Object.assign(out, { x: from.x + dx * u, y: from.y + climb * u - drop * u * u, z: from.z + dz * u, dx, dy: climb - 2 * drop * u, dz });
}

export function createSiegeShells(fx) {
  const { ground, camPos } = fx, here = {}, look = { ...S.shell }, falls = createFalls(fx, fx.tracers), c = rgb(S.color);
  let shells = []; // on their way: {at (lob), t0 (world.time at which it was fired), flight (s)}
  return {
    handlers: {
      sentryShot(ev) {
        if (ev.kind !== 'siege') return;
        const { tx, ty, high, delay } = ev;
        shells.push({ at: lob(muzzleOf(ev, ground(ev.x, ev.y)), { x: tx, y: ground(tx, ty) + high, z: ty }, delay), t0: fx.world.time, flight: delay });
      },
    },
    draw({ time }) {
      shells = shells.filter(({ t0, flight }) => time - t0 < flight);
      for (const { at, t0, flight } of shells) {
        const u = (time - t0) / flight;
        at(u, here);
        look.head = Math.min(S.shell.head, Math.hypot(here.x - camPos.x, here.y - camPos.y, here.z - camPos.z) * S.most);
        falls.trail(at, Math.max(0, u - S.trail / flight), u, c, look);
      }
    },
  };
}
