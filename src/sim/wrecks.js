// The wrecks of the giants on a night that says how many may lie there (MISSIONS `wrecks`): they fall to ash after `longest` s, and the oldest sooner while there are too many of a kind, never before it has lain there for `least` s.
// Elsewhere they lie as ENEMIES[type].lies says. world.remains: {type, id, x, y, r, since, until}. Event: wreckGoes {id, x, y, enemy, t (s in which it falls to ash)}.
import { ENEMIES } from '../config/index.js';

const ruleFor = (world, type) => world.mission.wrecks?.[type];

/** e has fallen: where it lies and until when. Does it stay until it is told to go? */
export function layWreck(world, e) {
  const { lies } = ENEMIES[e.type];
  if (!lies) return false;
  const stays = !!ruleFor(world, e.type);
  world.remains.push({ type: e.type, id: e.id, x: e.x, y: e.y, r: lies.reach, since: world.time, until: stays ? Infinity : world.time + lies.stands + (lies.goes ?? 0) });
  return stays;
}

/** Every step: of each kind that has its rule the oldest go while more than `most` lie there, and whoever has lain there for long enough. */
export function updateWrecks(world) {
  const { mission: { wrecks }, remains, time } = world;
  if (!wrecks || !remains.length) return;
  world.remains = remains.filter((o) => o.until > time);
  for (const [type, { most, least, longest, goes }] of Object.entries(wrecks)) {
    const lying = world.remains.filter((o) => o.type === type && o.until === Infinity); // in the order in which they fell
    for (const [i, o] of lying.entries()) {
      if (time - o.since < (i < lying.length - most ? least : longest)) break;
      o.until = time + goes;
      world.events.emit('wreckGoes', { id: o.id, x: o.x, y: o.y, enemy: type, t: goes });
    }
  }
}
