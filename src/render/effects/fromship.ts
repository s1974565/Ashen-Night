// What comes down from 등대, drawn all the way from its port to the ground: shells, drop pods, canisters and beams, with the flash of
// what fires them. Their light is not swallowed by fog (toolkit's `tracers`), so that every weather shows where a strike comes from.
import type { World } from '../../sim/types.ts';
import type { Position } from '../types.ts';
import type { Toolkit, Color } from './toolkit.ts';
import type { Streaks } from './streaks.ts';
import type { Motion } from '../../core/curve.ts';
import { FX, SHIP } from '../../config/index.ts';
import { clamp, lerp } from '../../core/math.ts';
import { createGunDeck } from './gundeck.ts';
import { flightTime, onWay, progress } from '../../core/flight/ship.ts';

type Path = (share: number, out: Motion) => void;
type FlightKind = Parameters<typeof onWay>[0];
interface TrailLook { width: number; head: number; gain: number; thread: number; flash: number; body?: number }
interface SlugLook { flight: number; length: number; width: number; head: number; gain: number; muzzle: number }

export type FromShip = ReturnType<typeof createFromShip>;

export type Falls = ReturnType<typeof createFalls>;

const fromShipLook = FX.strike.fromShip;
const WHITE = [1, 1, 1];
const motion: Motion = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 }, velocity = { ...motion }; // scratch points on a way

/** What falls from a ship, whichever that is: the light it draws into `tracers`. */
export function createFalls({ camPos }: Toolkit, tracers: Streaks) {
  /** Half width that still shows at (x, y, z): never thinner than `least` radians seen from the camera. */
  const wide = (width: number, { x: posX, y: posY, z: posZ }: Position, least = fromShipLook.least) => Math.max(width, Math.hypot(posX - camPos.x, posY - camPos.y, posZ - camPos.z) * least);

  /** Muzzle flash, k 1 → 0: a glow and a tongue of flame along the way out. */
  function flash(from: Position, to: Position, color: Color, strength: number) {
    const { size, tongue, gain } = fromShipLook.muzzle, at = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) || 1, reach = (tongue * strength) / at;
    tracers.glow(from.x, from.y, from.z, size * (0.6 + 0.4 * strength), color, gain * strength);
    tracers.add(from.x, from.y, from.z, lerp(from.x, to.x, reach), lerp(from.y, to.y, reach), lerp(from.z, to.z, reach), size * 0.22, WHITE, gain * strength, 1);
  }

  /**
   * The glowing way behind a thing that flies along at(share of its way, out {x, y, z, dx, dy, dz}) and has come as far as u: a bright tail from `start` on and a faint thread
   * back to where it began. It leaves the thing's place in b.
   */
  function trail(at: Path, start: number, fraction: number, color: Color, style: Omit<TrailLook, 'flash'>) {
    const segments = fromShipLook.segments;
    at(0, motion);
    for (let index = 0; index < segments; index++) { // the thread
      at((start * (index + 1)) / segments, velocity);
      tracers.add(motion.x, motion.y, motion.z, velocity.x, velocity.y, velocity.z, wide(style.width * 0.4, velocity), color, style.thread * ((index + 1) / segments), index / (index + 1));
      Object.assign(motion, velocity);
    }
    for (let index = 0; index < segments; index++) {
      at(lerp(start, fraction, (index + 1) / segments), velocity);
      const gain = (index + 1) / segments;
      tracers.add(
        motion.x, motion.y, motion.z, velocity.x, velocity.y, velocity.z,
        wide(style.width * (0.4 + 0.6 * gain), velocity), color, style.gain * gain * gain,
        (index / (index + 1)) ** 2
      );
      Object.assign(motion, velocity);
    }
    if (style.body) { // the white-hot hull of a heavy one
      const back = style.body / (Math.hypot(velocity.dx, velocity.dy, velocity.dz) || 1);
      tracers.add(
        velocity.x - velocity.dx * back, velocity.y - velocity.dy * back, velocity.z - velocity.dz * back,
        velocity.x, velocity.y, velocity.z, wide(style.width * 0.7, velocity), WHITE, style.gain, 0.5
      );
    }
    tracers.glow(velocity.x, velocity.y, velocity.z, wide(style.head, velocity, fromShipLook.leastHead), color, style.gain);
    tracers.glow(velocity.x, velocity.y, velocity.z, wide(style.head * 0.3, velocity, fromShipLook.leastHead * 0.3), WHITE, style.gain);
  }

  /** Draws a thing of a kind (SHIP.falls), of the look L, that lands at (x, y, z) in `left` s of its `flight` s; returns where it is, or null when still aboard. */
  function falling(kind: FlightKind, from: Position, posX: number, posY: number, posZ: number, left: number, flight: number, color: Color, style: TrailLook, bend?: number) {
    const fraction = progress(kind, left, flight);
    if (fraction < 0) return null;
    trail((share, out) => onWay(kind, from, posX, posY, posZ, share, out, bend), Math.max(0, fraction - SHIP.falls[kind].trail), fraction, color, style);
    const gain = 1 - (flight - left) / fromShipLook.muzzle.life;
    if (gain > 0) flash(from, onWay(kind, from, posX, posY, posZ, 0.1, motion, bend), color, gain * style.flash);
    return velocity;
  }

  /** The slug of a rail gun from its muzzle, there in `left` of its `flight` s: too fast to follow, a bolt with the flash of the muzzle behind it. */
  function slug(from: Position, posX: number, posY: number, posZ: number, left: number, color: Color, { flight, length, width, head, gain, muzzle }: SlugLook) {
    const fraction = clamp(1 - left / flight, 0, 1), start = Math.max(0, fraction - length);
    const hx = lerp(from.x, posX, fraction), hy = lerp(from.y, posY, fraction), hz = lerp(from.z, posZ, fraction);
    Object.assign(motion, { x: hx, y: hy, z: hz });
    const span = wide(width, motion);
    tracers.add(lerp(from.x, posX, start), lerp(from.y, posY, start), lerp(from.z, posZ, start), hx, hy, hz, span, color, gain, 0);
    tracers.add(lerp(from.x, posX, start), lerp(from.y, posY, start), lerp(from.z, posZ, start), hx, hy, hz, span * 0.4, WHITE, gain, 0.2);
    tracers.glow(hx, hy, hz, wide(head, motion, fromShipLook.leastHead), WHITE, gain);
    flash(from, { x: posX, y: posY, z: posZ }, color, muzzle * (1 - fraction * 0.5));
  }

  return { wide, flash, trail, falling, slug };
}

/** What falls from our own ship. fx: the effect toolkit. Call begin(world) before anything else in a frame. */
export function createFromShip(fx: Toolkit) {
  const { tracers, camPos } = fx, falls = createFalls(fx, tracers), { wide, falling } = falls;
  const live = fx.env.ship, deck = createGunDeck(live.guns); // what the ship itself shows of it, see render/sky/ship.ts
  let ship = fx.world.ship, dt = 0;

  /** How many times nearer and smaller a body at (x, y, z) has to be drawn to lie as deep in the picture as the light around it (FROM_SHIP in glsl.ts). */
  function nearer({ x: posX, y: posY, z: posZ }: Position) {
    const { x: far, y: scale } = live.drawn.value;
    return lerp(1, scale, clamp((Math.hypot(posX - camPos.x, posY - camPos.y, posZ - camPos.z) / far) * 2.5 - 1, 0, 1));
  }

  const port = (name: string, index: number) => (name === 'rail' ? deck.railEnd : ship.ports[name][index % ship.ports[name].length]);

  return {
    begin(world: World, step: number) {
      ({ ship } = world);
      dt = step;
      deck.begin(ship, dt, world.time);
      live.fire = Math.max(0, live.fire - dt / fromShipLook.muzzle.life);
      live.charge = Math.max(0, live.charge - dt / fromShipLook.lampFade);
    },
    guns: deck,
    /** Shell n of the salvo `key` of the strike `id`, or a carrier of it: at (x, y, z) in `left` s. */
    shell(id: string, key: unknown, index: number, posX: number, posY: number, posZ: number, left: number, color: Color) {
      const flight = flightTime('shell');
      if (left > flight - fromShipLook.muzzle.life && left <= flight) live.fire = 1;
      falling('shell', deck.shot(key, index), posX, posY, posZ, left, flight, color, fromShipLook.salvo[id as keyof typeof fromShipLook.salvo]);
    },
    /** Drop pod n or a canister; `delay`: the strike's, which its flight never exceeds; bend: of its way (sim/landway.ts). from: where it leaves, if not a bay of the ship. Returns the point it has reached, or null. */
    drop: (
      kind: Exclude<FlightKind, 'shell'>, index: number, posX: number, posY: number, posZ: number, left: number,
      delay: number, color: Color, bend?: number, from = port('bays', index)
    ) => falling(kind, from, posX, posY, posZ, left, flightTime(kind, delay), color, fromShipLook[kind], bend),
    /** A beam from a port ('rail' | 'lamp') down to (x, y, z), half width w there, brightness k; tail: its share at the ship. */
    beam(name: string, posX: number, posY: number, posZ: number, width: number, color: Color, gain: number, tail = 0.8) {
      const from = port(name, 0);
      tracers.add(from.x, from.y, from.z, posX, posY, posZ, wide(width, from), color, gain, tail);
      tracers.glow(from.x, from.y, from.z, fromShipLook.beamGlow, color, clamp(gain, 0, fromShipLook.muzzle.gain));
      if (name === 'lamp') live.charge = Math.min(1, live.charge + (2 * dt) / fromShipLook.lampFade);
    },
    /** The rail gun's slug, there in `left` of its `flight` s. */
    slug(posX: number, posY: number, posZ: number, left: number, color: Color, look: SlugLook) {
      if (left > look.flight - dt) deck.railShot();
      falls.slug(deck.railEnd, posX, posY, posZ, left, color, look);
    },
    port,
    wide,
    nearer,
    /** Where the ship is. */
    place: () => ship,
  };
}
