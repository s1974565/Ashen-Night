import type { StrikeDef, Station, World } from './types.ts';
import type { Point } from '../core/math.ts';
// What stands and waits for the player: supply stations, which serve whoever of their side stands in them for as long as they last (overcharge.ts), the one from orbit under a dome (domes.ts), and the
// replacement mech the pilot climbs into.
import { STRIKES, STRIKE_RULES } from '../config/index.ts';
import { dist2 } from '../core/math.ts';
import { mendPlates } from './combat.ts';
import { lowerDome, raiseDome } from './domes.ts';
import { fade, serve } from './overcharge.ts';
import { embark } from './player.ts';
import { refill } from './sentries.ts';

const STATION = STRIKE_RULES.station;

/** def: {radius, life, dome {h, hp} (none: it stands in the open)} */
export function addStation(world: World, def: StrikeDef, worldX: number, worldY: number) {
  world.pickups.push({
    kind: 'resupply', x: worldX, y: worldY, life: def.life!, maxLife: def.life, def,
    dome: def.dome ? raiseDome(world, def as typeof STRIKES.resupply, worldX, worldY) : null
  });
}

/** One that a night sets up by itself: like the one from orbit, but in the open, and what `spec` says. */
export const giveStation = (world: World, spec: { radius: number; life: number }, worldX: number, worldY: number) => addStation(world, { ...STRIKES.resupply, dome: null, ...spec }, worldX, worldY);

/** One step of the player inside a station. */
function servePlayer(world: World, station: Station, dt: number) {
  const player = world.player;
  if (player.overcharge < STATION.afterglow.own / 2) world.events.emit('resupplied', { x: station.x, y: station.y }); // not again for a step over the rim
  player.atStation = true;
  serve(player, 'own', dt);
  if (player.mode === 'mech') player.rocketCd = Math.max(0, player.rocketCd - (STATION.load - 1) * dt);
}

/** Returns false once the station's supplies are gone. */
function updateStation(world: World, station: Station, dt: number) {
  const player = world.player, inside = (unit: Point & { radius: number }) => dist2(unit.x, unit.y, station.x, station.y) < (station.def.radius! + unit.radius) ** 2;
  station.life -= dt;
  if (station.life <= 0) {
    if (station.dome) lowerDome(world, station.dome);
    world.events.emit('supplyEnd', { x: station.x, y: station.y, r: station.def.radius! });
    return false;
  }
  if (player.mode !== 'dropping' && !player.atStation && inside(player)) servePlayer(world, station, dt);
  for (const ally of world.allies) if (!ally.dead && inside(ally)) serve(ally, 'other', dt);
  for (const sentry of world.sentries) {
    if (sentry.dead || !inside(sentry)) continue;
    serve(sentry, 'other', dt);
    mendPlates(sentry, STATION.repair.other * dt);
    refill(sentry, STATION.rounds * dt);
  }
  return true;
}

/** Returns false once the pilot has climbed in. */
function updateMech(world: World, station: Station) {
  const player = world.player;
  if (player.mode !== 'pilot' || dist2(player.x, player.y, station.x, station.y) >= STRIKE_RULES.mechPickupRadius ** 2) return true;
  world.mechPending = false;
  embark(world, station.x, station.y);
  return false;
}

export function updatePickups(world: World, dt: number) {
  const player = world.player;
  player.atStation = false;
  fade(player, dt);
  for (const ally of world.allies) fade(ally, dt);
  for (const sentry of world.sentries) fade(sentry, dt);
  world.pickups = world.pickups.filter((station) => (station.kind === 'mech' ? updateMech(world, station) : updateStation(world, station, dt)));
}
