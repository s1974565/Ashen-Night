// Small groups with a place of their own: newcomers and big machines of the script, flanking pincers and burrowers.
import { ENEMIES, ENEMY_AI } from '../../config/index.js';
import { TAU } from '../../core/math.js';
import { spawnCrowd } from '../crowd.js';
import { handful, spawnEnemy } from '../enemies.js';
import { addHazard } from '../hazards.js';
import { findSpot, spawnPoint } from '../spawn.js';

/** The boss of the moment walks in: the boss bar, the music and the camera of the whole game follow world.boss. */
export function bringBoss(world, type, [x, y]) {
  world.boss = spawnEnemy(world, type, x, y);
  world.events.emit('bossArrive', { x, y, enemy: type });
  return world.boss;
}

/** A scripted group: `count` machines of one type at a spawn rule (spawnPoint), as a flanking pair of packs or out of the ground. */
export function spawnGroup(world, type, count, at = 'front') {
  if (at === 'flank') return flankPack(world, { [type]: 1 }, count);
  if (at === 'burrow') return queueBurrow(world, { [type]: 1 }, count);
  const n = ENEMIES[type].boss ? 1 : handful(world, count);
  if (ENEMIES[type].boss) bringBoss(world, type, spawnPoint(world, 'bossSpawn'));
  else spawnCrowd(world, n, { [type]: 1 }, () => spawnPoint(world, at), { worth: count / n });
  world.events.emit('wave', { spawn: type, count: n });
}

/**
 * A pincer from behind the player's view: one or two packs (big ones split left and right) that arc around to come
 * in from the sides. Emits `flank {x, y, n, side}` per pack so the radio can shout it.
 */
export function flankPack(world, mix, size) {
  const F = ENEMY_AI.flank, p = world.player, rng = world.rng, count = handful(world, size);
  const sides = count >= F.split ? [-1, 1] : [rng.chance(0.5) ? 1 : -1];
  const back = p.aim + Math.PI;
  for (const side of sides) {
    const a = back + side * F.behind, r = rng.range(F.dist[0], F.dist[1]);
    const [cx, cy] = findSpot(world, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, [0, F.spread], 20) || spawnPoint(world, 'view');
    const n = Math.round(count / sides.length);
    spawnCrowd(world, n, mix, () => findSpot(world, cx, cy, [0, F.spread], 12, 20, 4) || [cx, cy], { flank: side });
    world.events.emit('flank', { x: cx, y: cy, n, side });
  }
}

/** Burrowers: a dust ring near the player (telegraph) and, after the warning, a pack climbing out of it. */
export function queueBurrow(world, mix, size) {
  const B = ENEMY_AI.burrow, p = world.player, count = handful(world, size);
  const spot = findSpot(world, p.x, p.y, B.dist, B.radius, 40);
  if (!spot) return;
  const [x, y] = spot;
  const hz = addHazard(world, { kind: 'circle', x, y, r: B.radius, t: B.warn, damage: 0, visualOnly: true, source: 'burrow' });
  world.burrows.push({ x, y, t: hz.total, mix, count });
  world.events.emit('burrow', { x, y, r: B.radius, t: hz.total, phase: 'warn', n: count });
}

export function updateBurrows(world, dt) {
  const B = ENEMY_AI.burrow, { rng } = world;
  world.burrows = world.burrows.filter((b) => {
    b.t -= dt;
    if (b.t > 0) return true;
    spawnCrowd(world, b.count, b.mix, (k) => {
      const a = (k / b.count) * TAU + rng.next() * 0.5, r = B.spread * Math.sqrt(rng.next());
      return [b.x + Math.cos(a) * r, b.y + Math.sin(a) * r];
    }, { emerge: B.emerge });
    world.events.emit('burrow', { x: b.x, y: b.y, r: B.radius, phase: 'emerge', n: b.count });
    return false;
  });
}
