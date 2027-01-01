import type { AllyType, AllyMode, Carrier, World, CarrierLaunch } from './types.ts';
// Carriers (config/fleet/carrier.ts): world.carriers [{job: 'bring' (it sets an allied machine down) | 'home' (it has come for the player, director/lift.ts) | 'grip' | 'hold' (it fetches one machine, or as many as fit into its hold: director/ferry.ts),
// type (ALLIES; what hangs in its grip, else null), x, y, z (ground), face, t, down, jumps (how often the ship had jumped as it set out, or turned for home), rest (0..1: how far its engines have sunk while it stands)}].
// bring: mode, returned; world.toBring {list [{type, x, y, ahead, mode, returned}]: those that still wait in the hangar for the one before them, from: s of the night at which the next may go, n: how many have gone}. grip and hold: holds (it stays on the ground until the ferry lets it go), hovered (s it has waited over the player's head). grip: from {x, y, z, face, aim} | null. hold: ramp (0..1 open), slope, riders, hovers (only its ramp touches the ground). Nothing harms one.
// Events: carrierDown {x, y, job} as it sets its load down, or itself.
import { ALLIES, ARMADA, CARRIER, FERRY, PICKUP, STRIKES } from '../config/index.ts';
import { OVER_PLACE, carrierAt, carrierGone, footOf, fromHull, outbound } from '../core/flight/carrier.ts';
import { dist2 } from '../core/math.ts';
import { spawnAlly } from './allies.ts';
import { comeClear } from './gunnery.ts';
import { landingGround } from './clearsky.ts';
import { underFire } from './marks.ts';
import { riseOver } from './landway.ts';
import { heightAt } from './terrain.ts';

const POSE = {}, ROOM = 120; // scratch; how far over a slope it has to pass

export function clearToLand(world: World, x: number, y: number, radius = PICKUP.span) {
  return !underFire(world, x, y, radius, true)
    && !world.fleet?.rounds.some((round) => round.kind !== 'ark' &&
      dist2(x, y, round.x, round.y) < (radius + (round.kind === 'bomb' ? ARMADA.bomb.splash : ARMADA.shells.splash)) ** 2)
    && !world.hazards.some((hit) => hit.kind === 'circle' && !hit.visualOnly && (hit.damage || hit.dps) && dist2(x, y, hit.x, hit.y) < (radius + hit.r) ** 2);
}

const { crew, hold } = FERRY;
const queueDepth = crew.row * (Math.ceil(hold.lanes.length * hold.places / crew.abreast) - 1) / 2;
const queueRadius = Math.hypot(queueDepth, crew.file * (crew.abreast - 1) / 2) + crew.room;

export function clearToBoard(world: World, at: Pick<Carrier, 'x' | 'y' | 'face'>) {
  return clearToLand(world, ...footOf(at, 0, crew.behind + queueDepth), queueRadius);
}

export function descentBlocked(world: World, carrier: Carrier, dt: number) {
  if (carrier.down || carrier.t >= CARRIER.arrive || carrier.t + dt <= OVER_PLACE) return false;
  return !clearToLand(world, carrier.x, carrier.y) || (carrier.job === 'hold' && !clearToBoard(world, carrier));
}

/** One sets out from the ship for (x, y), where it will stand or hang facing `face`. */
export function launch(world: World, { job, x: worldX, y: worldY, face, type = null, z: height = heightAt(world.map, worldX, worldY), ...more }: CarrierLaunch) {
  const carrier = { job, type, x: worldX, y: worldY, z: height, face, t: 0, down: false, jumps: world.ship.jumps, rest: 0, rise: 0, ...more };
  carrier.rise = riseOver(world.map, carrier, ROOM, CARRIER.arrive + CARRIER.wait + CARRIER.leave, (rise, time) => carrierAt({ ...carrier, job: 'bring', rise, t: time }, world.ship, POSE));
  world.carriers.push(carrier);
  return carrier;
}

/** One with an allied machine sets off for (x, y) from the ship, as soon as the one before it is far enough on its way; `ahead`: the sim angle the fight lies in, which the machine will face. mode, returned: see spawnAlly. */
export function sendCarrier(world: World, type: AllyType, worldX: number, worldY: number, ahead: number, mode: AllyMode, returned = false) {
  world.toBring.list.push({ type, x: worldX, y: worldY, ahead, mode, returned });
  bringNext(world);
}

function bringNext(world: World) {
  const bring = world.toBring;
  if (!bring.list.length || world.time < bring.from) return;
  const { type, x: worldX, y: worldY, ahead, mode, returned } = bring.list[0], { search: { room, ...search }, apart, clear } = CARRIER;
  const safe = (x: number, y: number) => clearToLand(world, x, y);
  const alone = (px: number, py: number) => safe(px, py) && world.carriers.every((carrier) => dist2(carrier.x, carrier.y, px, py) >= clear * clear), fit = ALLIES[type].radius;
  const at = landingGround(world, worldX, worldY, room, search, null, alone)
    ?? landingGround(world, worldX, worldY, fit, search, null, alone)
    ?? landingGround(world, worldX, worldY, fit, search, undefined, safe);
  if (!safe(...at)) {
    bring.from = world.time + FERRY.apart;
    return;
  }
  bring.list.shift();
  const [px, py] = at;
  comeClear(world, STRIKES.wing, { x: px, y: py });
  launch(world, { job: 'bring', type, x: px, y: py, face: ahead, mode, returned });
  bring.from = world.time + apart[bring.n++ % apart.length];
}

/** Does the player stand under a hull that is about to come down there? */
function isUnder({ player }: World, carrier: Carrier) {
  const { hull, ramp, under: { room } } = FERRY, [ahead, right] = fromHull(carrier, player.x, player.y);
  return player.mode !== 'dropping' && ahead > ramp.hinge - ramp.long - room && ahead < hull.ahead + room && Math.abs(right) < hull.half + room;
}

/** The clock of one that fetches: it stays high over its place for a moment while the player is right under it, and on the ground until it is let go. */
function goOn(world: World, carrier: Carrier, dt: number) {
  const { arrive } = CARRIER, waits = carrier.job === 'hold' && carrier.t <= OVER_PLACE && carrier.t + dt > OVER_PLACE && carrier.hovered! < FERRY.under.time && isUnder(world, carrier);
  if (waits) carrier.hovered! += dt;
  else carrier.t = carrier.holds && carrier.t <= arrive ? Math.min(arrive, carrier.t + dt) : carrier.t + dt;
  const stands = carrier.job === 'hold' && carrier.holds && !carrier.hovers && carrier.t >= arrive;
  carrier.rest = Math.min(1, Math.max(0, carrier.rest + (stands ? dt : -dt) / CARRIER.rest.ease));
}

export function updateCarriers(world: World, dt: number) {
  bringNext(world);
  for (const carrier of world.carriers) {
    if (carrier.job === 'home' || descentBlocked(world, carrier, dt)) continue;
    const out = outbound(carrier);
    if (carrier.job === 'bring') carrier.t += dt; else goOn(world, carrier, dt);
    if (out && !outbound(carrier)) carrier.jumps = world.ship.jumps;
    if (carrier.down || carrier.t < CARRIER.arrive) continue;
    carrier.down = true;
    if (carrier.job === 'bring') spawnAlly(world, carrier.type!, carrier.x, carrier.y, { mode: carrier.mode, face: carrier.face, returned: carrier.returned });
    world.events.emit('carrierDown', { x: carrier.x, y: carrier.y, job: carrier.job });
  }
  if (world.carriers.some(carrierGone)) world.carriers = world.carriers.filter((carrier) => !carrierGone(carrier));
}
