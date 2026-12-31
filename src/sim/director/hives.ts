import type { Enemy, World } from '../types.ts';
import type { Base, Hive, Mother } from './types.ts';
import { ENEMIES, HIVES } from '../../config/index.ts';
import { angleTo, dist2 } from '../../core/math.ts';
import { createRng } from '../../core/rng.ts';
import { crowding, muster } from '../crowd.ts';
import { setState, spawnEnemy } from '../enemies.ts';
import { planWave } from '../kinds.ts';
import { findSpot } from '../spawn.ts';
import { overlapsObstacle } from '../terrain.ts';

function hiveOf(nest: Enemy, parts: Enemy[], owner: Base | Mother | null, firstLaunch: number): Hive {
  return {
    nest, parts: [nest, ...parts], owner, out: HIVES.out[nest.type], shield: owner?.shield ?? null,
    next: firstLaunch, met: -Infinity, rest: 0, warn: 0, post: null,
  };
}

/** Who sleeps around a nest that lies open: they stand on a post that the alarm of any of them ends. */
function postCrowd(world: World, nest: Enemy) {
  const guard = HIVES.guard[nest.type], post = { alarm: false }, { radius } = ENEMIES[nest.type], ring = guard.gap.map((gap) => radius + gap);
  for (const type in guard.of) {
    for (let index = Math.round(guard.of[type as keyof typeof guard.of] * crowding(world)); index > 0; index--) {
      const at = findSpot(world, nest.x, nest.y, ring, ENEMIES[type].radius);
      if (at) spawnEnemy(world, type, ...at, { post });
    }
  }
  return post;
}

function wakeCrowd(world: World, hive: Hive) {
  for (const enemy of world.enemies) if (enemy.post === hive.post) enemy.post = null;
  hive.post = null;
}

/** Assign each nest a distinct slice of the first period without advancing the combat RNG. */
export function setupHives(world: World, seed?: number) {
  const { mother, bases } = world;
  const cores = new Set(bases.map(base => base.core));
  const nests = world.enemies.filter(enemy => HIVES.out[enemy.type] && !cores.has(enemy));
  const rng = createRng(seed);
  const count = nests.length + bases.length;
  const times = Array.from({ length: count }, (_, index) => (index + rng.range(0.25, 0.75)) * HIVES.period / count);
  const firstLaunch = () => times.splice(rng.int(0, times.length - 1), 1)[0];
  world.hives = [
    ...nests.map(nest => nest === mother?.nest
      ? hiveOf(nest, mother.glands, mother, firstLaunch())
      : hiveOf(nest, [], null, firstLaunch())),
    ...bases.map(base => hiveOf(base.core, base.furnaces, base, firstLaunch())),
  ];
  for (const hive of world.hives) if (hive.nest.objective && HIVES.guard[hive.nest.type] && !hive.nest.post) hive.post = postCrowd(world, hive.nest);
}

const lastHit = ({ parts, shield }: Hive) => parts.reduce((time, enemy) => Math.max(time, enemy.foughtAt), shield?.foughtAt ?? -Infinity);

/** Somewhere for one of the pack to come out, not at the player's feet: at the rim of the nest that faces them, or out of the ground around it. */
function wayOut(world: World, nest: Enemy): [number, number] {
  const { rng, player: player, map } = world, { radius } = ENEMIES[nest.type], toward = angleTo(nest.x, nest.y, player.x, player.y);
  let spot: [number, number] = [nest.x, nest.y];
  for (let index = 0; index < HIVES.tries; index++) {
    const ground = rng.chance(HIVES.ground.share), half = ground ? Math.PI : HIVES.mouth.arc, otherRadius = radius + rng.range(...(ground ? HIVES.ground : HIVES.mouth).gap), angle = toward + rng.range(-half, half);
    const positionX = nest.x + Math.cos(angle) * otherRadius, positionY = nest.y + Math.sin(angle) * otherRadius;
    if (!world.inArena(positionX, positionY, -20) || overlapsObstacle(map, positionX, positionY, 16)) continue;
    spot = [positionX, positionY];
    if (dist2(positionX, positionY, player.x, player.y) > HIVES.clear ** 2) break;
  }
  return spot;
}

function stir(world: World, hive: Hive) {
  const { id, x, y, type } = hive.nest;
  hive.warn = HIVES.warn;
  hive.rest = HIVES.cooldown;
  setState(hive.nest, 'stir', HIVES.warn);
  world.events.emit('nestStirs', { id, x, y, enemy: type, t: HIVES.warn });
}

function pour(world: World, hive: Hive, reaction: boolean) {
  const { nest, out, owner } = hive, { id, x, y, type } = nest;
  const wave = planWave(world, out.budget, out.formation);
  const opts = reaction ? { grudge: HIVES.grudge, pay: HIVES.pay } : { march: true };
  const group = muster(world, {
    ...wave, waits: true, over: HIVES.over, place: () => wayOut(world, nest),
    opts: { from: nest, emerge: HIVES.emerge, ...opts },
  });
  // A sleeping core skips the behaviour that ends the spawn animation.
  if (!hive.warn && !nest.post) setState(nest, 'spawn', HIVES.over);
  if (reaction) world.events.emit('nestPours', { id, x, y, enemy: type, n: wave.n });
  else if (owner && 'core' in owner) {
    const { id, name, size } = owner, a = Math.atan2(y - world.player.y, x - world.player.x);
    world.events.emit('raid', { id, name, size, x, y, a, n: wave.n });
  } else world.events.emit('summon', { x, y, enemy: type, n: wave.n });
  return group;
}

// Ignore floating-point residue at a fixed-step boundary.
const elapsed = (seconds: number) => seconds < 1e-9;

/** By night only. An EMP holds both launches but hits during it never queue up. */
export function updateHives(world: World, deltaTime: number) {
  const player = world.player;
  for (const hive of world.hives) if (hive.nest.dead && hive.post) wakeCrowd(world, hive);
  world.hives = world.hives.filter(({ nest }) => !nest.dead);
  for (const hive of world.hives) {
    const { nest, owner, next } = hive, at = lastHit(hive), hit = at > hive.met;
    if (hit) hive.met = at;
    if (hive.post && (hit || hive.post.alarm || dist2(player.x, player.y, nest.x, nest.y) < (ENEMIES[nest.type].radius + HIVES.wakes) ** 2)) wakeCrowd(world, hive);
    hive.rest = Math.max(0, hive.rest - deltaTime);
    // Musters dispatch before this tick. The final unit leaves now, so count from the next tick.
    if (typeof next !== 'number' && next.sent === next.n) hive.next = HIVES.period;
    if (nest.stun > 0) continue;

    if (typeof next === 'number' && (!owner || !('core' in owner) || owner.canRaid)) {
      const left = next - deltaTime;
      hive.next = elapsed(left) ? pour(world, hive, false) : left;
    }

    if (hive.warn > 0) {
      hive.warn -= deltaTime;
      if (elapsed(hive.warn)) {
        hive.warn = 0;
        pour(world, hive, true);
      }
    }
    if (hit && elapsed(hive.rest)) stir(world, hive);
  }
}
