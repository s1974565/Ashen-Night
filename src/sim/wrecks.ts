import type { EnemyType, Enemy, World } from './types.ts';
// The wrecks of the giants on a night that says how many may lie there (MISSIONS `wrecks`): they fall to ash after `longest` s, and the oldest sooner while there are too many of a kind, never before it has lain there for `least` s.
// Elsewhere they lie as ENEMIES[type].lies says. world.remains: {type, id, x, y, r, since, until}. Event: wreckGoes {id, x, y, enemy, t (s in which it falls to ash)}.
import { ENEMIES } from '../config/index.ts';

const ruleFor = (world: World, type: EnemyType) => world.mission.wrecks?.[type as keyof NonNullable<World['mission']['wrecks']>];

/** e has fallen: where it lies and until when. Does it stay until it is told to go? */
export function layWreck(world: World, enemy: Enemy) {
  const { lies } = ENEMIES[enemy.type];
  if (!lies) return false;
  const stays = !!ruleFor(world, enemy.type);
  world.remains.push({
    type: enemy.type, id: enemy.id, x: enemy.x, y: enemy.y, r: lies.reach, since: world.time,
    until: stays ? Infinity : world.time + lies.stands + ((lies as { goes?: number }).goes ?? 0)
  });
  return stays;
}

/** Every step: of each kind that has its rule the oldest go while more than `most` lie there, and whoever has lain there for long enough. */
export function updateWrecks(world: World) {
  const { mission: { wrecks }, remains, time } = world;
  if (!wrecks || !remains.length) return;
  world.remains = remains.filter((otherRemains) => otherRemains.until > time);
  for (const [type, { most, least, longest, goes }] of Object.entries(wrecks)) {
    const lying = world.remains.filter((otherRemains) => otherRemains.type === type && otherRemains.until === Infinity); // in the order in which they fell
    for (const [index, otherRemains] of lying.entries()) {
      if (time - otherRemains.since < (index < lying.length - most ? least : longest)) break;
      otherRemains.until = time + goes;
      world.events.emit('wreckGoes', { id: otherRemains.id, x: otherRemains.x, y: otherRemains.y, enemy: type, t: goes });
    }
  }
}
