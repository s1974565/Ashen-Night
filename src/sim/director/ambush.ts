import type { Mix, World } from '../types.ts';
// Small groups with a place of their own: newcomers and big machines of the script, flanking pincers and burrowers.
import { ENEMIES, ENEMY_AI } from '../../config/index.ts';
import { scaled } from '../../core/battle/heads.ts';
import { TAU } from '../../core/math.ts';
import { spawnCrowd } from '../crowd.ts';
import { handful } from '../enemies.ts';
import { addHazard } from '../hazards.ts';
import { findSpot, spawnPoint } from '../spawn.ts';
import { bringBosses } from './bosses.ts';

/** A scripted group: `count` machines of one type at a spawn rule (spawnPoint), as a flanking pair of packs or out of the ground. */
export function spawnGroup(world: World, type: string, count: number, at: string = 'front') {
  if (at === 'flank') return flankPack(world, { [type]: 1 }, count);
  if (at === 'burrow') return queueBurrow(world, { [type]: 1 }, count);
  if (ENEMIES[type].boss) return bringBosses(world, type, scaled(count, world.swarm));
  const packSize = handful(world, count);
  spawnCrowd(world, packSize, { [type]: 1 }, () => spawnPoint(world, at), { worth: count / packSize });
  world.events.emit('wave', { spawn: type, count: packSize });
}

/**
 * A pincer from behind the player's view: one or two packs (big ones split left and right) that arc around to come
 * in from the sides. Emits `flank {x, y, n, side}` per pack so the radio can shout it.
 */
export function flankPack(world: World, mix: Mix, size: number) {
  const FLANK = ENEMY_AI.flank, player = world.player, rng = world.rng, count = handful(world, size, mix);
  const sides = count >= FLANK.split ? [-1, 1] : [rng.chance(0.5) ? 1 : -1];
  const back = player.aim + Math.PI;
  for (const side of sides) {
    const angle = back + side * FLANK.behind, radius = rng.range(FLANK.dist[0], FLANK.dist[1]);
    const [cx, cy] = findSpot(world, player.x + Math.cos(angle) * radius, player.y + Math.sin(angle) * radius, [0, FLANK.spread], 20) || spawnPoint(world, 'view');
    const perSide = Math.round(count / sides.length);
    spawnCrowd(world, perSide, mix, () => findSpot(world, cx, cy, [0, FLANK.spread], 12, 20, 4) || [cx, cy], { flank: side });
    world.events.emit('flank', { x: cx, y: cy, n: perSide, side });
  }
}

/** Burrowers: a dust ring near the player (telegraph) and, after the warning, a pack climbing out of it. */
export function queueBurrow(world: World, mix: Mix, size: number) {
  const BURROW = ENEMY_AI.burrow, player = world.player, count = handful(world, size, mix);
  const spot = findSpot(world, player.x, player.y, BURROW.dist, BURROW.radius, 40);
  if (!spot) return;
  const [positionX, positionY] = spot;
  const hz = addHazard(world, { kind: 'circle', x: positionX, y: positionY, r: BURROW.radius, t: BURROW.warn, damage: 0, visualOnly: true, source: 'burrow' });
  world.burrows.push({ x: positionX, y: positionY, t: hz.total, mix, count });
  world.events.emit('burrow', { x: positionX, y: positionY, r: BURROW.radius, t: hz.total, phase: 'warn', n: count });
}

export function updateBurrows(world: World, deltaTime: number) {
  const BURROW = ENEMY_AI.burrow, { rng } = world;
  world.burrows = world.burrows.filter((point) => {
    point.t -= deltaTime;
    if (point.t > 0) return true;
    spawnCrowd(world, point.count, point.mix, (slot) => {
      const angle = (slot / point.count) * TAU + rng.next() * 0.5, radius = BURROW.spread * Math.sqrt(rng.next());
      return [point.x + Math.cos(angle) * radius, point.y + Math.sin(angle) * radius];
    }, { emerge: BURROW.emerge });
    world.events.emit('burrow', { x: point.x, y: point.y, r: BURROW.radius, phase: 'emerge', n: point.count });
    return false;
  });
}
