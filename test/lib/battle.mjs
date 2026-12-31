// Battles without a player to worry about: a mech that cannot die, stepped for a while or until something happens.
import { createWorld, stepWorld, emptyInput } from '../../src/sim/world.ts';
import { finalizeMap } from '../../src/sim/terrain.ts';
import { GAME } from '../../src/config/index.ts';

export const dt = GAME.fixedDt;

/** Open ground for tests that depend on distances or formation spacing. */
export function openField(playerStart) {
  const size = 6000, cols = size / 50 + 9, center = [size / 2, size / 2];
  const grid = (ArrayType) => ({ x0: -200, y0: -200, cell: 50, cols, rows: cols, data: new ArrayType(cols * cols) });
  const map = finalizeMap({
    arena: { w: size, h: size }, obstacles: [], height: grid(Float32Array), surface: grid(Uint8Array),
    water: [], roads: [], bridges: [], zones: [], decor: [], caches: [], strongpoint: [],
    anchors: { player: playerStart ?? center, allies: [], bases: [] },
  }, []);
  const world = createWorld('skirmish', { seed: 3, map });
  world.allies.length = world.sentries.length = world.enemies.length = world.bigEnemies.length = 0;
  return { world, center };
}

/**
 * Step `world` for `seconds` (or until see() returns true) with a player that cannot die; every event goes to see(ev, world).
 * Returns the seconds that passed.
 */
export function watch(world, seconds, see = () => {}, input = emptyInput()) {
  const start = world.time;
  let stop = false;
  while (!stop && world.time - start < seconds && world.status === 'running') {
    world.player.hp = world.player.maxHp;
    stepWorld(world, input, dt);
    for (const ev of world.events.drain()) stop = see(ev, world) === true || stop;
  }
  return world.time - start;
}
