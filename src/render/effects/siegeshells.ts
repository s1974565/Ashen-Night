// The shells of the great guns of a fortress on their way (sim/siegeguns.ts): of the family of what falls from the ship (fromship.ts), so that one can follow each from the barrel along
// its arc to where it bursts, through any weather.
import type { Position, Ev } from '../types.ts';
import type { Toolkit } from './toolkit.ts';
import { DEFENCE, FX } from '../../config/index.ts';
import { createFalls } from './fromship.ts';
import { rgb } from './util.ts';

type Shell = { at: ReturnType<typeof lob>; t0: number; flight: number };

const siegeLook = FX.siege, { gravity, muzzle: { up, ahead, beside } } = DEFENCE.turrets.siege;

/** Where the barrel ends that a `sentryShot` of a great gun has left: {x, y, z} in three; floor: the ground its gun's wall stands on. */
export const muzzleOf = ({ side, x: posX, y: posY, up: foot, aim, pitch }: Extract<Ev<'sentryShot'>, { kind: 'siege' }>, floor: number) => ({
  x: posX + Math.cos(aim) * Math.cos(pitch) * ahead - Math.sin(aim) * side * beside,
  y: floor + foot + up + Math.sin(pitch) * ahead,
  z: posY + Math.sin(aim) * Math.cos(pitch) * ahead + Math.cos(aim) * side * beside,
});

/** The flight from `from` to `to` {x, y, z} in `flight` s under the shells' gravity: at(share of it, out) writes the place and which way it flies (dx, dy, dz). */
export function lob(from: Position, to: Position, flight: number) {
  const dx = to.x - from.x, dz = to.z - from.z, drop = (gravity * flight * flight) / 2, climb = to.y - from.y + drop;
  return (progress: number, out: Position) => Object.assign(
    out,
    { x: from.x + dx * progress, y: from.y + climb * progress - drop * progress * progress, z: from.z + dz * progress, dx, dy: climb - 2 * drop * progress, dz }
  );
}

export function createSiegeShells(fx: Toolkit) {
  const { ground, camPos } = fx, here = { x: 0, y: 0, z: 0 };
  const look = { ...siegeLook.shell }, falls = createFalls(fx, fx.tracers), color = rgb(siegeLook.color);
  let shells: Shell[] = []; // on their way: {at (lob), t0 (world.time at which it was fired), flight (s)}
  return {
    handlers: {
      sentryShot(ev: Ev<'sentryShot'>) {
        if (ev.kind !== 'siege') return;
        const { tx, ty, high, delay } = ev;
        shells.push({ at: lob(muzzleOf(ev, ground(ev.x, ev.y)), { x: tx, y: ground(tx, ty) + high, z: ty }, delay), t0: fx.world.time, flight: delay });
      },
    },
    draw({ time }: { time: number }) {
      shells = shells.filter(({ t0, flight }) => time - t0 < flight);
      for (const { at, t0, flight } of shells) {
        const progress = (time - t0) / flight;
        at(progress, here);
        look.head = Math.min(siegeLook.shell.head, Math.hypot(here.x - camPos.x, here.y - camPos.y, here.z - camPos.z) * siegeLook.most);
        falls.trail(at, Math.max(0, progress - siegeLook.trail / flight), progress, color, look);
      }
    },
  };
}
