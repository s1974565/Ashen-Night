// Where the ships of the fleet are (world.fleet, config/fleet.js). They jump in beside the bow of the ark, one on either side, heading the same way, and wait there; from the beacon on they
// go straight ahead until they hang level with our own ship, at even distances from it, while that turns its bow the same way. Points as in core/ship.js.
import { FLEET } from '../config/fleet.js';
import { ARK } from '../config/ark.js';
import { angleDiff, smoothstep } from './math.js';
import { aboard, jumpIn, shipOver } from './ship.js';

const W = FLEET.way, { yaw: YAW, bow: BOW } = ARK.place;

/** Can the fleet come in this battle? Then what draws it is made while the battle loads. */
export const fleetComes = (world) => !!(world.fleet || world.mission?.fleet);

/** Where its ships come in over an arena, and where they go: [{ x, y, z, yaw, far (units from there to their places) }]. */
export function fleetWays(arena) {
  const { home } = shipOver(arena), c = Math.cos(YAW), s = Math.sin(YAW), from = arena.h / 2 + BOW[2];
  return FLEET.ships.map(({ beside }) => {
    const far = (from - home.z) / s; // abreast of the bow of the ark until they are abreast of our own ship
    return { x: home.x + beside - c * far, y: home.y, z: from, yaw: YAW, far };
  });
}

/** Share of the way ahead that a ship has made `t` s after the beacon: heavy, it takes long to gather way and as long to lose it. */
const gone = (t) => {
  const { time: T, ease: E } = W, u = Math.min(Math.max(t, 0), T), out = Math.max(0, u - (T - E));
  return ((u * u) / (2 * E) - (u > E ? (u - E) ** 2 / (2 * E) : 0) - (out * out) / (2 * E)) / (T - E);
};

/** How far our own ship, at home at `home`, has turned to lie as they do `since` s after the beacon, radians. */
export const turnedWith = (home, since) => angleDiff(home.yaw, YAW) * smoothstep(W.turn[0], W.turn[0] + W.turn[1], since);

/**
 * Ship i of the fleet on its way (one of fleetWays) `t` s after the fleet shows and `since` s after the beacon (0 before that), written to out: { x, y, z, yaw, clear (how much of its hull shows) };
 * berth, if given, gets how it looks as it jumps in (jumpIn of core/ship.js) and how hard its engines work.
 */
export function shipOnWay(way, i, t, since, out, berth = null) {
  const at = way.far * gone(since), came = t - W.jumps[i];
  out.x = way.x + Math.cos(way.yaw) * at;
  out.y = way.y;
  out.z = way.z - Math.sin(way.yaw) * at;
  out.yaw = way.yaw;
  out.clear = came < 0 ? 0 : 1;
  if (!berth) return out;
  jumpIn(came, berth);
  const work = smoothstep(0, W.ease, since) * (1 - smoothstep(W.time - W.ease, W.time, since));
  berth.engines = Math.max(berth.engines, W.engines * work);
  return out;
}

const DECK = {};

/** Bay n of ship `i` (1, 2) of the fleet as it is now, written to out; returns that ship, which stays the same object. */
export function bayOf(world, i, n, out) {
  const { ports: { bays } } = FLEET.ships[i - 1], { fleet } = world;
  shipOnWay(fleetWays(world.arena)[i - 1], i - 1, world.time - fleet.t0, fleet.call?.t ?? 0, DECK);
  aboard(DECK, bays[n % bays.length], out);
  return DECK;
}
