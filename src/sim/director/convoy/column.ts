import type { World } from '../../types.ts';
import type { Convoy, Truck } from '../types.ts';
// How the convoy's carriers drive (CONVOY.drive): one behind the other along the road, the first one behind the player, short of what shuts the road and of ground that a strike marks.
import { CONVOY, ENEMIES } from '../../../config/index.ts';
import { clamp, dist2, lerp } from '../../../core/math.ts';
import { blowShell } from '../../combat.ts';
import { heightAt } from '../../terrain.ts';
import { markedAt } from '../flight.ts';
import { nearestOn, onRoad, setOnRoad } from './road.ts';

const DRIVE = CONVOY.drive, LOOK = 40; // LOOK: how far ahead and behind the slope is felt

function crowded(world: World, truck: Truck) {
  const { reach, count } = DRIVE.swarm;
  let otherCount = 0;
  world.forEnemiesNear(truck.x, truck.y, reach, (enemy) => { if (!enemy.dead && !ENEMIES[enemy.type].static && dist2(enemy.x, enemy.y, truck.x, truck.y) < reach * reach) otherCount++; });
  return otherCount > count;
}

/** The first of them follows the player: × its speed, by how far they are ahead of it, or behind the last one. */
export function behindPlayer(world: World, left: Truck[]) {
  const { near, far, lost, wait } = DRIVE.follow, least = world.convoy!.index < CONVOY.blocks.length ? DRIVE.follow.least : DRIVE.follow.home, player = world.player, at = nearestOn(world.convoy!.road, player.x, player.y), ahead = at - left[0].s, behind = left.at(-1)!.s - at;
  if (behind > lost[0]) return lerp(least, wait, clamp((behind - lost[0]) / (lost[1] - lost[0]), 0, 1));
  const slot = clamp((ahead - near) / (far - near), 0, 1);
  return lerp(least, 1, slot * slot * (3 - 2 * slot));
}

/** The first of them waits for a column that has come apart: × its speed. */
export function gather(world: World, count: number) {
  const { length } = world.convoy!;
  const [from, to] = DRIVE.close, whole = (count - 1) * (DRIVE.gap + DRIVE.headway * DRIVE.speed);
  return count > 1 ? lerp(1, DRIVE.slack, clamp((length / whole - from) / (to - from), 0, 1)) : 1;
}

/** What the engine gives here: less uphill, and in the thick of the swarm. */
export function pace(world: World, truck: Truck) {
  const { map } = world, { road } = world.convoy!, start = onRoad(road, truck.s + LOOK), end = onRoad(road, truck.s - LOOK);
  const slope = (heightAt(map, start.x, start.y) - heightAt(map, end.x, end.y)) / (2 * LOOK);
  return DRIVE.speed * clamp(1 - slope * DRIVE.climb, DRIVE.least, 1) * (crowded(world, truck) ? DRIVE.swarm.slow : 1);
}

/** Where strikes lie across the road from the last carrier on: [from, to] along it, each with the room the drivers leave before it. */
export function marked(world: World, last: Truck) {
  const { off, ahead, step } = CONVOY.heed, { road, lead } = world.convoy!, list: number[][] = [];
  if (!world.beacons.length && !world.strikes.length && !world.fields.length) return list;
  for (let otherStep = last.s, open = null; otherStep <= Math.min(lead + ahead, road.end); otherStep += step) {
    const { x: positionX, y: positionY } = onRoad(road, otherStep);
    if (!markedAt(world, positionX, positionY, off)) open = null;
    else if (open) open[1] = otherStep;
    else list.push(open = [otherStep, otherStep]);
  }
  return list;
}

/** How far carrier t may go for that: to the edge of the marked ground before it. One that is on it gets off it by itself (flight.ts). */
export function heed(truck: Truck, grounds: number[][]) {
  const near = grounds.find(([, to]) => to > truck.s);
  return near ? Math.max(0, near[0] - 2 * CONVOY.heed.step - truck.s) : Infinity;
}

/** The drivers say so once when a strike of the player's holds them up, and again only after they have driven on. */
export function tellWait(world: World, convoy: Convoy, first: Truck, room: number) {
  if (room > DRIVE.gap) { if (first.v > DRIVE.speed * 0.3) convoy.waits = false; return; }
  if (convoy.waits || convoy.phase === 'ready' || world.trucks.some((truck) => truck.flee)) return;
  convoy.waits = true;
  world.events.emit('convoyWaits', { x: first.x, y: first.y });
}

/** The way free before carrier t, behind `before`, the one it follows (none: as far as the road is). */
const roomFor = (truck: Truck, before: Truck | null | undefined, free: number) => (before ? before.s - truck.s - DRIVE.gap - DRIVE.headway * truck.v : free - truck.s);

const towards = (from: number, to: number, most: number) => from + clamp(to - from, -most, most);

/** One step of carrier t behind `before`, at most at speed `most`; free: how far along the road the way is free, held: how far it may go for a strike (heed). */
export function drive(world: World, truck: Truck, { before, free, held }: { before?: Truck | null, free: number, held: number }, most: number, deltaTime: number) {
  const room = roomFor(truck, before, free), backing = before && before.v < -4 && room < 0; // the one before it comes backwards: it makes room
  const want = clamp(Math.min(held, room) * 1.1, backing ? -CONVOY.flee.reverse : 0, most); // eases off as the gap closes
  truck.v = towards(truck.v, want, (want > truck.v === truck.v >= 0 ? DRIVE.accel : DRIVE.brake) * deltaTime);
  truck.s = Math.max(Math.min(0, truck.s), truck.s + truck.v * deltaTime);
  truck.lat = towards(truck.lat, truck.side * DRIVE.weave, Math.abs(truck.v) * 0.2 * deltaTime);
  truck.yaw = towards(truck.yaw, 0, Math.min(1, Math.abs(truck.v) / 40) * CONVOY.flee.straighten * deltaTime);
  setOnRoad(world.convoy!.road, truck);
  if (truck.s >= 0 && truck.v > CONVOY.plough.from) plough(world, truck);
}

/** What the bumper meets: the small ones of the swarm go under it, a wreck is shoved off the road. */
function plough(world: World, truck: Truck) {
  const { ahead, reach, maxMass, damage, ap, knock } = CONVOY.plough, cosine = Math.cos(truck.heading), sine = Math.sin(truck.heading), positionX = truck.x + cosine * ahead, positionY = truck.y + sine * ahead;
  world.forEnemiesNear(positionX, positionY, reach + 20, (enemy) => {
    const def = ENEMIES[enemy.type], radius = reach + def.radius, out = (enemy.x - positionX) * -sine + (enemy.y - positionY) * cosine < 0 ? -1 : 1;
    if (enemy.dead || def.flying || def.mass > maxMass || dist2(enemy.x, enemy.y, positionX, positionY) > radius * radius) return;
    blowShell(world, enemy, ap, damage, cosine * 0.5 - sine * out, sine * 0.5 + cosine * out, knock, 'ally');
  });
  for (const otherTruck of world.trucks) if (otherTruck.state === 'lost' && dist2(otherTruck.x, otherTruck.y, positionX, positionY) < (truck.radius + reach) ** 2) otherTruck.push = Math.sign(otherTruck.lat || 1);
}

/** A lost one rolls out of the column until it stands beside the road. */
export function rollOut(world: World, truck: Truck, deltaTime: number) {
  const { off, brake, shift } = CONVOY.wreck, moving = truck.v > 0 || truck.push;
  if (!moving || Math.abs(truck.lat) >= off) return;
  truck.v = Math.max(0, truck.v - brake * deltaTime);
  truck.s += truck.v * deltaTime;
  truck.lat = towards(truck.lat, off * Math.sign(truck.lat || truck.side), shift * deltaTime);
  setOnRoad(world.convoy!.road, truck);
}
