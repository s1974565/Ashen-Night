// The horde (sim/director/horde.js): a thousand at each place, and as many as fall come after them. node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BREACH, ENEMY_AI, GAME, HORDE } from '../src/config/index.js';
import { callHorde, isSpent } from '../src/sim/director/horde.js';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';

const DT = GAME.fixedDt;

function hordeOn(id, difficulty = 'normal') {
  const world = createWorld(id, { seed: 5, difficulty, loadout: [] });
  world.enemies = world.enemies.filter((e) => e.objective);
  world.allies.length = 0;
  callHorde(world, world.mission.horde);
  return world;
}
function run(world, s, each = () => {}) {
  const seen = [];
  for (let t = 0; t < s; t += DT) {
    world.player.hp = world.player.maxHp;
    each();
    stepWorld(world, emptyInput(), DT);
    seen.push(...world.events.drain());
  }
  return seen;
}

test('about a thousand climb out at each of two places, close together, and march in as one', () => {
  const world = hordeOn(2), born = new Map();
  run(world, HORDE.warn);
  const sites = world.assault.sites.map((s) => [...s]);
  assert.equal(sites.length, 2);
  run(world, 5, () => { for (const e of world.enemies) if (!born.has(e)) born.set(e, [e.x, e.y]); });
  const first = [...born.values()].slice(0, ENEMY_AI.maxAlive);
  for (const [x, y] of sites) assert.ok(first.filter((at) => Math.hypot(at[0] - x, at[1] - y) < HORDE.headSpread * 1.3).length > 800, 'a thousand each');
  assert.ok(world.enemies.length > ENEMY_AI.maxAlive * 0.8 && world.enemies.length <= ENEMY_AI.maxAlive, `${world.enemies.length} at once`);
});

test('as many as fall come after them, until all of it is spent', () => {
  const world = hordeOn(2);
  let most = 0, least = Infinity, waves = 0;
  run(world, HORDE.warn + HORDE.pour);
  for (let s = 0; s < 40 && !isSpent(world); s++) {
    for (const e of world.enemies.slice(0, 260)) e.hp = 0, e.dead = true;
    waves += run(world, 0.5).filter((e) => e.type === 'assault' && e.phase === 'next').length;
    if (!isSpent(world)) { least = Math.min(least, world.enemies.length); most = Math.max(most, world.enemies.length); }
  }
  assert.ok(isSpent(world));
  assert.equal(world.horde.sent, world.horde.n);
  assert.ok(waves >= 1, 'from other places too');
  assert.ok(least > ENEMY_AI.maxAlive * 0.7 && most <= ENEMY_AI.maxAlive, `${least} to ${most}`);
});

test('in the story\'s ease one place opens at a time, as full as the others', () => {
  const world = hordeOn(2, 'story');
  run(world, HORDE.warn + HORDE.pour);
  assert.equal(world.assault.sites.length, 1);
  assert.ok(world.enemies.length > 1300 && world.enemies.length < 1700, `${world.enemies.length}`);
});

test('the last assault of a breakthrough brings thick ones and colossi, until all of it is out', () => {
  const { last } = BREACH.colossi, world = hordeOn(6), kinds = {};
  const colossi = () => world.enemies.filter((e) => e.type === 'colossus' && !e.dead).length;
  world.breach.base.state = 'done';
  assert.ok(world.horde.n > 7500, `${world.horde.n} of them`);
  run(world, last.begin + 1, () => { for (const e of world.enemies) kinds[e.type] = e; });
  assert.equal(colossi(), last.turns[0]);
  assert.ok(kinds.charger && kinds.beetle && kinds.bomber && kinds.leaper);
  assert.ok(world.enemies.length > ENEMY_AI.maxAlive * 0.8);
});
