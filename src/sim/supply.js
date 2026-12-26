// What stands and waits for the player: supply stations, which repair, recharge and overcharge for as long as they last, and the
// replacement mech the pilot climbs into.
import { STRIKE_RULES } from '../config/index.js';
import { dist2 } from '../core/math.js';
import { embark } from './player.js';

const S = STRIKE_RULES.station;

export function addStation(world, def, x, y) {
  world.pickups.push({ kind: 'resupply', x, y, life: def.life, maxLife: def.life, def });
}

/** One step of the player inside a station: repairs, rockets, strikes and the recall recharge faster, and the cannon is overcharged. */
function servePlayer(world, k, dt) {
  const p = world.player, cds = world.call.cooldowns;
  if (p.overcharge < S.afterglow / 2) world.events.emit('resupplied', { x: k.x, y: k.y }); // not again for a step over the rim
  p.atStation = true;
  p.overcharge = S.afterglow;
  p.hp = Math.min(p.maxHp, p.hp + p.maxHp * S.repair * dt);
  if (p.mode === 'pilot') p.recall = Math.min(1, p.recall + ((S.recall - 1) * dt) / world.recallTime);
  else p.rocketCd = Math.max(0, p.rocketCd - (S.rockets - 1) * dt);
  for (const id in cds) if (id !== 'resupply') cds[id] = Math.max(0, cds[id] - (S.strikes - 1) * dt);
}

/** Returns false once the station's supplies are gone. */
function updateStation(world, k, dt) {
  const p = world.player, inside = (o) => dist2(o.x, o.y, k.x, k.y) < (k.def.radius + o.radius) ** 2;
  k.life -= dt;
  if (k.life <= 0) {
    world.events.emit('supplyEnd', { x: k.x, y: k.y, r: k.def.radius });
    return false;
  }
  if (p.mode !== 'dropping' && !p.atStation && inside(p)) servePlayer(world, k, dt);
  for (const a of world.allies) if (!a.dead && inside(a)) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * S.allyRepair * dt);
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
  p.overcharge = Math.max(0, p.overcharge - dt);
  world.pickups = world.pickups.filter((k) => (k.kind === 'mech' ? updateMech(world, k) : updateStation(world, k, dt)));
}
