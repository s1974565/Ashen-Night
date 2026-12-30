// What comes down from 등대, drawn all the way from its port to the ground: shells, drop pods, canisters and beams, with the flash of
// what fires them. Their light is not swallowed by fog (toolkit's `tracers`), so that every weather shows where a strike comes from.
import { FX, SHIP } from '../../config/index.js';
import { clamp, lerp } from '../../core/math.js';
import { createGunDeck } from './gundeck.js';
import { flightTime, onWay, progress, shipOver } from '../../core/ship.js';

const F = FX.strike.fromShip;
const WHITE = [1, 1, 1];
const a = {}, b = {}; // scratch points on a way

/** What falls from a ship, whichever that is: the light it draws into `tracers`. */
export function createFalls({ camPos }, tracers) {
  /** Half width that still shows at (x, y, z): never thinner than `least` radians seen from the camera. */
  const wide = (w, { x, y, z }, least = F.least) => Math.max(w, Math.hypot(x - camPos.x, y - camPos.y, z - camPos.z) * least);

  /** Muzzle flash, k 1 → 0: a glow and a tongue of flame along the way out. */
  function flash(from, to, c, k) {
    const { size, tongue, gain } = F.muzzle, at = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) || 1, reach = (tongue * k) / at;
    tracers.glow(from.x, from.y, from.z, size * (0.6 + 0.4 * k), c, gain * k);
    tracers.add(from.x, from.y, from.z, lerp(from.x, to.x, reach), lerp(from.y, to.y, reach), lerp(from.z, to.z, reach), size * 0.22, WHITE, gain * k, 1);
  }

  /**
   * The glowing way behind a thing that flies along at(share of its way, out {x, y, z, dx, dy, dz}) and has come as far as u: a bright tail from `start` on and a faint thread
   * back to where it began. It leaves the thing's place in b.
   */
  function trail(at, start, u, c, L) {
    const n = F.segments;
    at(0, a);
    for (let i = 0; i < n; i++) { // the thread
      at((start * (i + 1)) / n, b);
      tracers.add(a.x, a.y, a.z, b.x, b.y, b.z, wide(L.width * 0.4, b), c, L.thread * ((i + 1) / n), i / (i + 1));
      Object.assign(a, b);
    }
    for (let i = 0; i < n; i++) {
      at(lerp(start, u, (i + 1) / n), b);
      const k = (i + 1) / n;
      tracers.add(a.x, a.y, a.z, b.x, b.y, b.z, wide(L.width * (0.4 + 0.6 * k), b), c, L.gain * k * k, (i / (i + 1)) ** 2);
      Object.assign(a, b);
    }
    if (L.body) { // the white-hot hull of a heavy one
      const back = L.body / (Math.hypot(b.dx, b.dy, b.dz) || 1);
      tracers.add(b.x - b.dx * back, b.y - b.dy * back, b.z - b.dz * back, b.x, b.y, b.z, wide(L.width * 0.7, b), WHITE, L.gain, 0.5);
    }
    tracers.glow(b.x, b.y, b.z, wide(L.head, b, F.leastHead), c, L.gain);
    tracers.glow(b.x, b.y, b.z, wide(L.head * 0.3, b, F.leastHead * 0.3), WHITE, L.gain);
  }

  /** Draws a thing of a kind (SHIP.falls), of the look L, that lands at (x, y, z) in `left` s of its `flight` s; returns where it is, or null when still aboard. */
  function falling(kind, from, x, y, z, left, flight, c, L = F[kind], bend = undefined) {
    const u = progress(kind, left, flight);
    if (u < 0) return null;
    trail((share, out) => onWay(kind, from, x, y, z, share, out, bend), Math.max(0, u - SHIP.falls[kind].trail), u, c, L);
    const k = 1 - (flight - left) / F.muzzle.life;
    if (k > 0) flash(from, onWay(kind, from, x, y, z, 0.1, a, bend), c, k * L.flash);
    return b;
  }

  /** The slug of a rail gun from its muzzle, there in `left` of its `flight` s: too fast to follow, a bolt with the flash of the muzzle behind it. */
  function slug(from, x, y, z, left, c, { flight, length, width, head, gain, muzzle }) {
    const u = clamp(1 - left / flight, 0, 1), v = Math.max(0, u - length);
    const hx = lerp(from.x, x, u), hy = lerp(from.y, y, u), hz = lerp(from.z, z, u);
    Object.assign(a, { x: hx, y: hy, z: hz });
    const w = wide(width, a);
    tracers.add(lerp(from.x, x, v), lerp(from.y, y, v), lerp(from.z, z, v), hx, hy, hz, w, c, gain, 0);
    tracers.add(lerp(from.x, x, v), lerp(from.y, y, v), lerp(from.z, z, v), hx, hy, hz, w * 0.4, WHITE, gain, 0.2);
    tracers.glow(hx, hy, hz, wide(head, a, F.leastHead), WHITE, gain);
    flash(from, { x, y, z }, c, muzzle * (1 - u * 0.5));
  }

  return { wide, flash, trail, falling, slug };
}

/** What falls from our own ship. fx: the effect toolkit. Call begin(world) before anything else in a frame. */
export function createFromShip(fx) {
  const { tracers, camPos } = fx, falls = createFalls(fx, tracers), { wide, falling } = falls;
  const live = fx.env.ship, deck = createGunDeck(live.guns); // what the ship itself shows of it, see render/sky/ship.js
  let ship = shipOver({ w: 0, h: 0 }), dt = 0; // the map's own from the first frame on

  /** How many times nearer and smaller a body at (x, y, z) has to be drawn to lie as deep in the picture as the light around it (FROM_SHIP in glsl.js). */
  function nearer({ x, y, z }) {
    const { x: far, y: scale } = live.drawn.value;
    return lerp(1, scale, clamp((Math.hypot(x - camPos.x, y - camPos.y, z - camPos.z) / far) * 2.5 - 1, 0, 1));
  }

  const port = (name, n) => (name === 'rail' ? deck.railEnd : ship.ports[name][n % ship.ports[name].length]);

  return {
    begin(world, step) {
      ({ ship } = world);
      dt = step;
      deck.begin(ship, dt, world.time);
      live.fire = Math.max(0, live.fire - dt / F.muzzle.life);
      live.charge = Math.max(0, live.charge - dt / F.lampFade);
    },
    guns: deck,
    /** Shell n of the salvo `key` of the strike `id`, or a carrier of it: at (x, y, z) in `left` s. */
    shell(id, key, n, x, y, z, left, c) {
      const flight = flightTime('shell');
      if (left > flight - F.muzzle.life && left <= flight) live.fire = 1;
      falling('shell', deck.shot(key, n), x, y, z, left, flight, c, F.salvo[id]);
    },
    /** Drop pod n or a canister; `delay`: the strike's, which its flight never exceeds; bend: of its way (sim/landway.js). from: where it leaves, if not a bay of the ship. Returns the point it has reached, or null. */
    drop: (kind, n, x, y, z, left, delay, c, bend, from = port('bays', n)) => falling(kind, from, x, y, z, left, flightTime(kind, delay), c, F[kind], bend),
    /** A beam from a port ('rail' | 'lamp') down to (x, y, z), half width w there, brightness k; tail: its share at the ship. */
    beam(name, x, y, z, w, c, k, tail = 0.8) {
      const from = port(name, 0);
      tracers.add(from.x, from.y, from.z, x, y, z, wide(w, from), c, k, tail);
      tracers.glow(from.x, from.y, from.z, F.beamGlow, c, clamp(k, 0, F.muzzle.gain));
      if (name === 'lamp') live.charge = Math.min(1, live.charge + (2 * dt) / F.lampFade);
    },
    /** The rail gun's slug, there in `left` of its `flight` s. */
    slug(x, y, z, left, c, look) {
      if (left > look.flight - dt) deck.railShot();
      falls.slug(deck.railEnd, x, y, z, left, c, look);
    },
    port,
    wide,
    nearer,
    /** Where the ship is. */
    place: () => ship,
  };
}
