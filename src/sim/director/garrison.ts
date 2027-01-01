import type { Point } from '../../core/math.ts';
import type { Enemy, World } from '../types.ts';
import type { Base } from './types.ts';
// What the swarm digs in around something it holds (world.garrisons): a nest, the core of a base, a gate. Furnaces, mortars and thorn towers
// spread evenly, mines strewn around them. It lives off what it guards and dies with it.
import { BASES, ENEMIES, GARRISON, GARRISON_FALL } from '../../config/index.ts';
import { TAU, dist2 } from '../../core/math.ts';
import { killEnemy } from '../combat.ts';
import { spawnEnemy } from '../enemies.ts';
import { findSpot } from '../spawn.ts';
import { openGround } from '../terrain.ts';

const TRIES = 6; // spots looked at for a mine with room around it
const LOOSE = [0, 40]; // how far a mine lies from the spot looked at

/**
 * Dig `force` (GARRISON) in around `core` {x, y, dead}; what has an `arc` faces the angle `face`. post: the base they all wait for.
 * Returns the machines.
 */
interface Guard { n: number; ring?: number[]; gap?: number; arc?: number; away?: boolean; room?: { step: number, reach: number } }
export function digIn(world: World, core: Point & { dead?: boolean }, force: Record<string, Guard | { offsets: [number, number][] }>, { face = 0, post = null }: { face?: number, post?: Base | null } = {}) {
  const members: Enemy[] = [], turn = world.rng.next() * TAU;
  Object.entries(force).forEach(([type, wish], index) => {
    if ('offsets' in wish) {
      for (const [dx, dy] of wish.offsets) members.push(spawnEnemy(world, type, core.x + dx, core.y + dy, { post }));
      return;
    }
    const def = { ...GARRISON[type], ...wish }, { n: count, arc, away } = def, middle = face + (away ? Math.PI : 0);
    for (let otherIndex = 0; otherIndex < count; otherIndex++) {
      const angle = arc ? middle + ((otherIndex + 0.5) / count - 0.5) * arc : turn + ((otherIndex + index / 2) / count) * TAU;
      const spot = def.gap ? apart(world, core, members, def, middle, ENEMIES[type].radius) : clearOf(world, onRing(world, core, def.ring!, angle), ENEMIES[type].radius, def.room);
      if (spot) members.push(spawnEnemy(world, type, ...spot, { post }));
    }
  });
  world.garrisons.push({ core, members });
  return members;
}

/** What has a `room` {step, reach} stands on open ground: there, or at the nearest place that has any. */
const clearOf = (world: World, at: [number,number], radius: number, room?: Guard['room']) => (room ? openGround(world.map, ...at, radius, room) : at);

function onRing(world: World, { x: positionX, y: positionY }: Point, ring: number[], angle: number): [number,number] {
  const radius = world.rng.range(ring[0], ring[1]);
  return [positionX + Math.cos(angle) * radius, positionY + Math.sin(angle) * radius];
}

/** A clear spot somewhere on the ring, or on its arc around angle `middle`, with `gap` to everything dug in so far, or null. */
function apart(world: World, core: Point & { dead?: boolean }, members: Enemy[], { ring, gap, arc = TAU }: Guard, middle: number, radius: number) {
  for (let index = 0; index < TRIES; index++) {
    const [positionX, positionY] = onRing(world, core, ring!, middle + (world.rng.next() - 0.5) * arc);
    const spot = findSpot(world, positionX, positionY, LOOSE, radius, 20, 2);
    if (spot && members.every((enemy) => dist2(enemy.x, enemy.y, ...spot) > gap! * gap!)) return spot;
  }
  return null;
}

/** Who sleeps around a base; no longer asleep if it is awake. */
export function postGuards(world: World, base: Base) {
  const { x: positionX, y: positionY, def: { r: radius, guard } } = base, post = base.state === 'quiet' ? base : null;
  const inner = ENEMIES[base.core.type].radius;
  for (const type in guard) {
    const clearance = inner + ENEMIES[type].radius;
    const ring = BASES.guardRing.map(share => Math.max(clearance, share * radius));
    for (let index = Math.round(guard[type as keyof typeof guard] * world.diff.count * world.swarm); index > 0; index--) {
      const [gx, gy] = findSpot(world, positionX, positionY, ring, ENEMIES[type].radius) ?? [positionX, positionY + ring[0]];
      spawnEnemy(world, type, gx, gy, { post });
    }
  }
}

/** Garrisons whose nest, base or gate has fallen go with it, a few machines a step (GARRISON_FALL): one after another, and never all in one frame. */
export function bookGarrisons(world: World) {
  world.garrisons = world.garrisons.filter(({ core, members }) => {
    if (!core.dead) return true;
    for (const enemy of members.splice(-GARRISON_FALL)) killEnemy(world, enemy, 'env');
    return members.length > 0;
  });
}
