import type { Arena } from '../math.ts';
import type { Vector } from '../curve.ts';
import type { Pose, JumpLook } from './ship.ts';

interface FleetPosition { arena: Arena; time: number; fleet: { t0: number; call?: { t: number } | null } | null }
type Deck = Pose & { clear: number };

// Where the ships of the fleet are (world.fleet, config/fleet/fleet.ts). They jump in beside the bow of the ark, one on either side, heading the same way, and wait there; from the beacon on they
// go straight ahead until they hang level with our own ship, at even distances from it, while that turns its bow the same way. Points as in core/flight/ship.ts.
import { FLEET } from '../../config/fleet/fleet.ts';
import { ARK } from '../../config/fleet/ark.ts';
import { angleDiff, smoothstep } from '../math.ts';
import { SHIP } from '../../config/fleet/ship.ts';
import { aboard, jumpIn, hangOver } from './ship.ts';

const wayConfig = FLEET.way, { yaw: YAW, bow: BOW } = ARK.place;

/** Can the fleet come in this battle? Then what draws it is made while the battle loads. */
export const fleetComes = (world: { fleet?: unknown; mission?: { fleet?: unknown } }) => !!(world.fleet || world.mission?.fleet);

/** Where its ships come in over an arena, and where they go: [{ x, y, z, yaw, far (units from there to their places) }]. */
export function fleetWays(arena: Arena) {
  const home = hangOver(arena, SHIP), cosine = Math.cos(YAW), sine = Math.sin(YAW), from = arena.h / 2 + BOW[2];
  return FLEET.ships.map(({ beside }) => {
    const far = (from - home.z) / sine; // abreast of the bow of the ark until they are abreast of our own ship
    return { x: home.x + beside - cosine * far, y: home.y, z: from, yaw: YAW, far };
  });
}

/** Share of the way ahead that a ship has made `t` s after the beacon: heavy, it takes long to gather way and as long to lose it. */
const gone = (time: number) => {
  const { time: duration, ease } = wayConfig, elapsed = Math.min(Math.max(time, 0), duration), out = Math.max(0, elapsed - (duration - ease));
  return ((elapsed * elapsed) / (2 * ease) - (elapsed > ease ? (elapsed - ease) ** 2 / (2 * ease) : 0) - (out * out) / (2 * ease)) / (duration - ease);
};

/** How far our own ship, at home at `home`, has turned to lie as they do `since` s after the beacon, radians. */
export const turnedWith = (home: { yaw: number }, since: number) => angleDiff(home.yaw, YAW) * smoothstep(wayConfig.turn[0], wayConfig.turn[0] + wayConfig.turn[1], since);

/**
 * Ship i of the fleet on its way (one of fleetWays) `t` s after the fleet shows and `since` s after the beacon (0 before that), written to out: { x, y, z, yaw, clear (how much of its hull shows) };
 * berth, if given, gets how it looks as it jumps in (jumpIn of core/flight/ship.ts) and how hard its engines work.
 */
export function shipOnWay(way: Pose & { far: number }, shipIndex: number, time: number, since: number, out: Partial<Deck>, berth: Partial<JumpLook> | null = null) {
  const at = way.far * gone(since), came = time - wayConfig.jumps[shipIndex];
  out.x = way.x + Math.cos(way.yaw) * at;
  out.y = way.y;
  out.z = way.z - Math.sin(way.yaw) * at;
  out.yaw = way.yaw;
  out.clear = came < 0 ? 0 : 1;
  if (!berth) return out as Deck;
  jumpIn(came, berth);
  const work = smoothstep(0, wayConfig.ease, since) * (1 - smoothstep(wayConfig.time - wayConfig.ease, wayConfig.time, since));
  berth.engines = Math.max(berth.engines!, wayConfig.engines * work);
  return out as Deck;
}

const DECK = {} as Deck;

/** Bay n of ship `i` (1, 2) of the fleet as it is now, written to out; returns that ship, which stays the same object. */
export function bayOf(world: FleetPosition, shipIndex: number, bayIndex: number, out: Partial<Vector>) {
  const { ports: { bays } } = FLEET.ships[shipIndex - 1], { fleet } = world;
  if (!fleet) throw new Error('Cannot locate a bay before the fleet arrives');
  shipOnWay(fleetWays(world.arena)[shipIndex - 1], shipIndex - 1, world.time - fleet.t0, fleet.call?.t ?? 0, DECK);
  aboard(DECK, bays[bayIndex % bays.length], out);
  return DECK;
}
