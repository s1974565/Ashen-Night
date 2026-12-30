// What stands and waits for the player: supply stations, which serve whoever of their side stands in them for as long as they last (overcharge.js), the one from orbit under a dome (domes.js), and the
// replacement mech the pilot climbs into.
import { STRIKES, STRIKE_RULES } from '../config/index.js';
import { dist2 } from '../core/math.js';
import { mendPlates } from './combat.js';
import { lowerDome, raiseDome } from './domes.js';
import { fade, serve } from './overcharge.js';
import { embark } from './player.js';
import { refill } from './sentries.js';

const S = STRIKE_RULES.station;

/** def: {radius, life, dome {h, hp} (none: it stands in the open)} */
export function addStation(world, def, x, y) {
  world.pickups.push({ kind: 'resupply', x, y, life: def.life, maxLife: def.life, def, dome: def.dome ? raiseDome(world, def, x, y) : null });
}

/** One that a night sets up by itself: like the one from orbit, but in the open, and what `spec` says. */
export const giveStation = (world, spec, x, y) => addStation(world, { ...STRIKES.resupply, dome: null, ...spec }, x, y);

/** One step of the player inside a station. */
function servePlayer(world, k, dt) {
  const p = world.player;
  if (p.overcharge < S.afterglow.own / 2) world.events.emit('resupplied', { x: k.x, y: k.y }); // not again for a step over the rim
  p.atStation = true;
  serve(p, 'own', dt);
  if (p.mode === 'mech') p.rocketCd = Math.max(0, p.rocketCd - (S.load - 1) * dt);
}

/** Returns false once the station's supplies are gone. */
function updateStation(world, k, dt) {
  const p = world.player, inside = (o) => dist2(o.x, o.y, k.x, k.y) < (k.def.radius + o.radius) ** 2;
  k.life -= dt;
  if (k.life <= 0) {
    if (k.dome) lowerDome(world, k.dome);
    world.events.emit('supplyEnd', { x: k.x, y: k.y, r: k.def.radius });
    return false;
  }
  if (p.mode !== 'dropping' && !p.atStation && inside(p)) servePlayer(world, k, dt);
  for (const a of world.allies) if (!a.dead && inside(a)) serve(a, 'other', dt);
  for (const s of world.sentries) {
    if (s.dead || !inside(s)) continue;
    serve(s, 'other', dt);
    mendPlates(s, S.repair.other * dt);
    refill(s, S.rounds * dt);
  }
  return true;
}

/** Returns false once the pilot has climbed in. */
function updateMech(world, k) {
  const p = world.player;
  if (p.mode !== 'pilot' || dist2(p.x, p.y, k.x, k.y) >= STRIKE_RULES.mechPickupRadius ** 2) return true;
  world.mechPending = false;
  embark(world, k.x, k.y);
  return false;
}

export function updatePickups(world, dt) {
  const p = world.player;
  p.atStation = false;
  fade(p, dt);
  for (const a of world.allies) fade(a, dt);
  for (const s of world.sentries) fade(s, dt);
  world.pickups = world.pickups.filter((k) => (k.kind === 'mech' ? updateMech(world, k) : updateStation(world, k, dt)));
}
