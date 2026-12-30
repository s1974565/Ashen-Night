import type { Enemy, World } from '../types.ts';
import type { Base, Hive, Mother } from './types.ts';
// A nest that is attacked defends itself (world.hives: every nest of the night's work and the core of every base). As soon as the player or what they call down hits it, its shield or what feeds that, it
// swells and screams for HIVES.warn s, and then a pack pours out of its openings and out of the ground around it and goes for the player, wherever they are. After that it needs its `rest`,
// each its own. As its shield bursts or half of its hull is gone it answers at once, without another hit.
// A hive: {nest (enemy), parts (whom hitting counts as hitting it), owner (the base or world.mother: whose shield it is; null: none), out: a row of HIVES.out, met (the last hit it has answered),
// rest, warn (s left, 0: it does not stir), due (it stirs whatever its rest says), shielded, whole (half of its hull is not gone yet), post (of the crowd that sleeps around a nest: {alarm}; null: nobody sleeps)}.
// Events: nestStirs {id, x, y, enemy, t}, nestPours {id, x, y, enemy, n}.
import { ENEMIES, HIVES } from '../../config/index.ts';
import { angleTo, dist2 } from '../../core/math.ts';
import { crowding, muster } from '../crowd.ts';
import { setState, spawnEnemy } from '../enemies.ts';
import { findSpot } from '../spawn.ts';
import { overlapsObstacle } from '../terrain.ts';

function hiveOf(nest: Enemy, parts: Enemy[], owner: Base | Mother | null, grade: string) {
  return { nest, parts: [nest, ...parts], owner, out: HIVES.out[grade], met: -Infinity, rest: 0, warn: 0, due: false, shielded: !!owner?.shield, whole: true, post: null };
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

/** Once the night has its nests and bases. */
export function setupHives(world: World) {
  const mother = world.mother;
  world.hives = [
    ...world.enemies.filter((enemy) => enemy.objective && HIVES.out[enemy.type]).map((enemy) => (enemy === mother?.nest ? hiveOf(enemy, mother.glands, mother, enemy.type) : hiveOf(enemy, [], null, enemy.type))),
    ...world.bases.map((base) => hiveOf(base.core, base.furnaces, base, base.size)),
  ];
  for (const hive of world.hives) if (HIVES.guard[hive.nest.type] && !hive.nest.post) hive.post = postCrowd(world, hive.nest);
}

const lastHit = ({ parts, owner }: Hive) => parts.reduce((time, enemy) => Math.max(time, enemy.foughtAt), owner?.shield?.foughtAt ?? -Infinity);

/** Somewhere for one of the pack to come out, not at the player's feet: at the rim of the nest that faces them, or out of the ground around it. */
function wayOut(world: World, { nest }: Hive): [number, number] {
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
  const { id, x: positionX, y: positionY, type } = hive.nest;
  hive.warn = HIVES.warn;
  hive.due = false;
  setState(hive.nest, 'stir', HIVES.warn);
  world.events.emit('nestStirs', { id, x: positionX, y: positionY, enemy: type, t: HIVES.warn });
}

function pour(world: World, hive: Hive) {
  const { id, x: positionX, y: positionY, type } = hive.nest, count = Math.round(hive.out.n * crowding(world, HIVES.mix));
  hive.warn = 0;
  hive.rest = hive.out.rest;
  setState(hive.nest, 'spawn', HIVES.over);
  muster(world, { n: count, over: HIVES.over, mix: HIVES.mix, place: () => wayOut(world, hive), opts: { emerge: HIVES.emerge, from: hive.nest, grudge: HIVES.grudge, pay: HIVES.pay } });
  world.events.emit('nestPours', { id, x: positionX, y: positionY, enemy: type, n: count });
}

/** What has happened to it since the last step. */
function feel(hive: Hive) {
  const at = lastHit(hive), hit = at > hive.met, { nest } = hive;
  hive.met = Math.max(hive.met, at);
  if (hive.shielded && !hive.owner!.shield) { hive.shielded = false; hive.due = true; }
  if (hive.whole && nest.hp < nest.maxHp / 2) { hive.whole = false; hive.due = true; }
  return hit;
}

/** By night only: after dawn nothing comes out any more. */
export function updateHives(world: World, deltaTime: number) {
  const player = world.player;
  for (const hive of world.hives) if (hive.nest.dead && hive.post) wakeCrowd(world, hive);
  world.hives = world.hives.filter(({ nest }) => !nest.dead);
  for (const hive of world.hives) {
    const hit = feel(hive), { nest } = hive;
    if (hive.post && (hit || hive.post.alarm || dist2(player.x, player.y, nest.x, nest.y) < (ENEMIES[nest.type].radius + HIVES.wakes) ** 2)) wakeCrowd(world, hive);
    hive.rest = Math.max(0, hive.rest - deltaTime);
    if (hive.nest.stun > 0) continue; // an EMP holds it
    if (hive.warn > 0) {
      if ((hive.warn -= deltaTime) <= 0) pour(world, hive);
    } else if (hive.due || (hit && !hive.rest)) stir(world, hive);
  }
}
