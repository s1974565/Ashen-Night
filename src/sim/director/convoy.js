// The evacuation convoy: trucks that cross the map along the road, one after another.
import { STRUCTURES } from '../../config/index.js';
import { dist2 } from '../../core/math.js';

/** world.convoy: {total, sent, next: s until the next one leaves, gap}. */
export function setupConvoy(world, mods) {
  world.convoy = { total: mods.trucks ?? world.mission.trucks, sent: 0, next: world.mission.truckFirst, gap: mods.truckGap ?? world.mission.truckGap };
}

export const convoyDone = (world) => world.convoy.sent >= world.convoy.total && world.trucks.every((t) => t.state !== 'driving');

function sendTruck(world, road) {
  const def = STRUCTURES.truck, hp = def.hp * world.wallMult, n = ++world.convoy.sent;
  world.trucks.push({ kind: 'truck', name: def.name, x: road.x0, y: road.y, radius: def.radius, hp, maxHp: hp, state: 'driving', flash: 0, n });
  world.events.emit('truck', { n });
}

/** Trucks slow down (never stop) when swarmed, so the player can see the danger growing. */
function swarmed(world, t) {
  const { reach, count } = STRUCTURES.truck.swarm;
  let crowd = 0;
  world.forEnemiesNear(t.x, t.y, reach, (e) => { if (!e.dead && dist2(e.x, e.y, t.x, t.y) < reach * reach) crowd++; });
  return crowd > count;
}

export function updateConvoy(world, dt) {
  const c = world.convoy, def = STRUCTURES.truck;
  if (!c) return;
  const road = world.map.anchors.road || { y: world.arena.h / 2, x0: 40, x1: world.arena.w - 40 };
  c.next -= dt;
  if (c.sent < c.total && c.next <= 0) {
    c.next = c.gap;
    sendTruck(world, road);
  }
  for (const t of world.trucks) {
    t.flash = Math.max(0, t.flash - dt);
    if (t.state !== 'driving') continue;
    if (t.hp <= 0) { t.state = 'lost'; world.events.emit('truckLost', { x: t.x, y: t.y }); continue; }
    t.x += def.speed * (swarmed(world, t) ? def.swarm.slow : 1) * dt;
    if (t.x > road.x1) { t.state = 'arrived'; world.events.emit('truckSafe', { n: t.n }); }
  }
}
