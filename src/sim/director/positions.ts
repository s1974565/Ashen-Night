import type { World } from '../types.ts';
import type { Position } from '../terrain.ts';
import type { PositionState, RestingGun, RestingMachine } from './types.ts';
// Crews wait outside or inside a workshop. Once active they hold the position and draw nearby enemies.
import { ALLIES, CONVOY, ENEMIES, NAV, POSITIONS } from '../../config/index.ts';
import { scaledForce } from '../../core/battle/heads.ts';
import { dist2 } from '../../core/math.ts';
import { spawnAlly } from '../allies.ts';
import { canDefend, lureOf } from '../lure.ts';
import { addSentry } from '../sentries.ts';
import { addGroup } from '../squad/state.ts';
import { overlapsObstacle } from '../terrain.ts';
import { vehiclesOf, seenFrom, pushOff } from '../vehicles.ts';
import { nearestOn } from './convoy/road.ts';

/** The swarm's navigation grid alone would take the player through the mother's shield. */
export function switchRoute(world: World, box: Position['box']) {
  const shield = world.mother?.shield;
  if (!shield) return world.nav.toward(box);
  const radius = shield.r + world.player.radius;
  return world.nav.toward(box, [{ x: shield.x, y: shield.y, half: radius, radius }]);
}

function parkingOrder(world: World, places: readonly Position[]) {
  const step = NAV.cell / 4;
  const clearance = world.player.radius + POSITIONS.parked.room + POSITIONS.screen.lane;
  const posts = places.map(({ box, parking }) => ({
    box, reach: clearance + Math.max(0, ...parking.map(spot => Math.hypot(spot.x - box.x, spot.y - box.y))),
    slots: parking.map(spot => ({ spot, gap: clearance * clearance })),
  }));
  for (const { box } of places) {
    const route = switchRoute(world, box);
    let { x, y } = world.player;
    for (let left = world.arena.w + world.arena.h; left > 0; left -= step) {
      if (Math.hypot(box.x - x, box.y - y) < POSITIONS.screen.lane) break;
      for (const post of posts) {
        if (Math.abs(post.box.x - x) > post.reach || Math.abs(post.box.y - y) > post.reach) continue;
        for (const slot of post.slots) {
          const dx = slot.spot.x - x, dy = slot.spot.y - y;
          slot.gap = Math.min(slot.gap, dx * dx + dy * dy);
        }
      }
      const [dx, dy] = route.dir(x, y);
      x += dx * step;
      y += dy * step;
    }
  }
  return posts.map(({ slots }) => slots.sort((first, second) => second.gap - first.gap).map(slot => slot.spot));
}

export function restingMachine(world: World, type: string, x: number, y: number, face: number): RestingMachine {
  return {
    x, y, face, type, id: world.nextId++, awake: false, asleep: true,
    radius: ALLIES[type].radius, vx: 0, vy: 0, facing: face, aim: face, pitch: -0.2,
    pose: 'idle', state: 'idle', fireT: Infinity, flash: 0, hp: 1, maxHp: 1
  };
}

/** Send the first machines straight out across the apron, then fan out to the sides. */
function yardOrder(door: NonNullable<Position['door']>, parking: Position['parking']) {
  const dx = Math.cos(door.face), dy = Math.sin(door.face);
  const ahead = (spot: Position['parking'][number]) => {
    const x = spot.x - door.x, y = spot.y - door.y;
    return (x * dx + y * dy) / Math.max(POSITIONS.motorpool.apron, Math.hypot(x, y));
  };
  return parking.slice().sort((a, b) => ahead(b) - ahead(a));
}

export function setupPositions(world: World) {
  const places = world.map.anchors.positions;
  if (!places) return;
  const orders = parkingOrder(world, places.filter(place => !place.door));
  let outdoor = 0;
  world.positions = places.map(({ parking, guns, ...site }) => {
    const { name, crew } = POSITIONS.places[site.kind as keyof typeof POSITIONS.places];
    const types = Object.entries(scaledForce(crew, world.swarm)).flatMap(([type, count]) => Array<string>(count).fill(type));
    // A workshop's parking spots are destinations only. Nobody outside to draw or collide with.
    const spots = site.door ? yardOrder(site.door, parking) : orders[outdoor++];
    const left = site.door ? types.map((type, i) => ({ type, x: spots[i].x, y: spots[i].y })) : [];
    return {
      ...site, name, state: 'asleep', t: 0, left, members: [], holds: false, way: null,
      joinAt: world.convoy ? nearestOn(world.convoy.road, site.x, site.y) + CONVOY.joinAfter : undefined,
      guns: guns.map(gun => ({ ...gun, awake: false, gun: null })),
      crew: site.door ? [] : spots.slice(0, types.length).map(({ x, y, face }, i) => restingMachine(world, types[i], x, y, face)),
    };
  });
  // Queue only switches present on this map. They open with other jobs on the first battle step.
  for (const { kind } of world.positions) world.mission.sides.push({ kind, t: 0 });
}

/** Its power is back: from now on they wake. */
export function wakePosition(world: World, kind: string) {
  const pos = world.positions!.find(post => post.kind === kind)!;
  const first = world.positions!.every(post => post.state === 'asleep');
  pos.left.unshift(...pos.guns, ...pos.crew);
  pos.state = 'waking';
  pos.way = world.nav.toward(pos);
  world.events.emit('positionOn', { kind, name: pos.name, x: pos.x, y: pos.y, first });
}

function wakeGun(world: World, pos: PositionState, restingGun: RestingGun) {
  const def = POSITIONS.guns[restingGun.kind], sentry = addSentry(world, def, restingGun.x, restingGun.y, { ...restingGun, town: true, place: pos.name });
  restingGun.gun = sentry;
  pos.members.push({ t: sentry, kind: 'sentry' });
}

function doorClear(world: World, door: NonNullable<Position['door']>, type: string) {
  const { x, y } = door, { radius, height } = ALLIES[type], { player } = world;
  if (player.mode !== 'dropping' && dist2(x, y, player.x, player.y) < (radius + player.radius) ** 2) return false;
  for (const ally of world.allies) if (!ally.dead && dist2(x, y, ally.x, ally.y) < (radius + ally.radius) ** 2) return false;
  for (const enemy of world.enemies) {
    if (!enemy.dead && enemy.z < height && dist2(x, y, enemy.x, enemy.y) < (radius + ENEMIES[enemy.type].radius) ** 2) return false;
  }
  for (const gun of world.sentries) if (!gun.dead && dist2(x, y, gun.x, gun.y) < (radius + gun.radius) ** 2) return false;
  if (overlapsObstacle(world.map, x, y, radius)) return false;
  for (const vehicle of vehiclesOf(world)) if (pushOff(vehicle, seenFrom(vehicle, door, { x: 0, y: 0 }), radius, 0)) return false;
  return true;
}

function wakeMachine(world: World, pos: PositionState, one: Exclude<PositionState['left'][number], RestingGun>) {
  const parked = 'awake' in one;
  const start = parked ? one : pos.door!;
  pos.group ??= addGroup(world, pos.x, pos.y);
  const ally = spawnAlly(world, one.type, start.x, start.y, {
    mode: 'hold', group: pos.group, face: start.face, crew: true, restingId: parked ? one.id : undefined
  })!;
  if (!parked) {
    ally.ai.gx = ally.ai.postX = one.x;
    ally.ai.gy = ally.ai.postY = one.y;
  }
  pos.members.push({ t: ally, kind: 'ally' });
}

function wakeNext(world: World, pos: PositionState) {
  const one = pos.left.shift()!, gun = 'kind' in one;
  if ('awake' in one) one.awake = true;
  if (gun) wakeGun(world, pos, one);
  else wakeMachine(world, pos, one);
  const { x, y } = 'awake' in one ? one : pos.door!;
  world.events.emit('positionWakes', { x, y, up: gun ? one.up : 0, gun });
  if (pos.members.length > 1) return;
  pos.holds = true; // the first of them: whoever is about already hears of it too
  for (const enemy of world.enemies) if (!enemy.dead && !enemy.lure && !enemy.post && !enemy.objective && !ENEMIES[enemy.type].static && !ENEMIES[enemy.type].boss) enemy.lure = lureOf(world, enemy.x, enemy.y);
}

/** Machines at rest stand in the way like any others. */
export function standFirm({ player }: World, crew: RestingMachine[]) {
  for (const restingMachine of crew) {
    const { radius, height } = ALLIES[restingMachine.type], dx = player.x - restingMachine.x, dy = player.y - restingMachine.y, distance = Math.hypot(dx, dy) || 1, least = radius + player.radius;
    if (restingMachine.awake || distance >= least || player.z > height) continue;
    player.x = restingMachine.x + (dx / distance) * least;
    player.y = restingMachine.y + (dy / distance) * least;
  }
}

export function updatePositions(world: World, deltaTime: number) {
  for (const pos of world.positions ?? []) {
    if (pos.state === 'lost') continue;
    standFirm(world, pos.crew);
    if (pos.state === 'asleep') continue;
    pos.way!.ready(pos.box.x, 0);
    if (pos.state === 'waking') {
      pos.t += deltaTime;
      while (pos.left.length) {
        const due = POSITIONS.wake.first + POSITIONS.wake.each * pos.members.length;
        if (pos.t < due) break;
        const next = pos.left[0];
        if (pos.door && 'type' in next && !doorClear(world, pos.door, next.type)) {
          pos.t = due; // retry without banking time for a burst of machines
          break;
        }
        wakeNext(world, pos);
      }
      if (pos.door) pos.holds = pos.members.some(canDefend);
      if (!pos.left.length) pos.state = 'awake';
      continue;
    }
    pos.holds = pos.members.some(canDefend);
    if (pos.holds || pos.members.some(({ t: member }) => !member.dead && member.hp > 0)) continue;
    pos.state = 'lost';
    world.events.emit('positionLost', { kind: pos.kind, name: pos.name, x: pos.x, y: pos.y });
  }
}
