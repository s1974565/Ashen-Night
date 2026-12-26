import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.js';
import { spawnEnemy, updateEnemies, updateEnemyShots, updateHazards } from '../src/sim/enemies.js';
import { ENEMIES, FAIRNESS, GAME } from '../src/config/index.js';

const finite = (e) => [e.x, e.y, e.z, e.vx, e.vy, e.facing, e.hp].every(Number.isFinite);

for (const type of Object.keys(ENEMIES)) {
  test(`${type} spawns and runs 10 s with fair telegraphs`, () => {
    const w = createWorld(1, { seed: 5 });
    const p = w.player;
    spawnEnemy(w, type, p.x + 420, p.y + 60);
    for (let t = 0; t < 10; t += GAME.fixedDt) {
      p.x += Math.cos(t) * 2; // keep the target moving so bolts and lobs can miss
      w.nav.update(w, GAME.fixedDt);
      updateEnemies(w, GAME.fixedDt);
      updateEnemyShots(w, GAME.fixedDt);
      updateHazards(w, GAME.fixedDt);
      for (const h of w.hazards) assert.ok(h.total >= FAIRNESS.minTelegraph - 1e-9, `${h.source} telegraph too short`);
      for (const e of w.enemies) assert.ok(finite(e), `${e.type} has a non-finite field`);
    }
  });
}

test('small machines are pushed out of a big body kept outside the grid', () => {
  const w = createWorld(1, { seed: 5 });
  const nest = spawnEnemy(w, 'nest', 600, 600);
  const mite = spawnEnemy(w, 'mite', 600 + ENEMIES.nest.radius * 0.7, 600);
  updateEnemies(w, GAME.fixedDt);
  updateEnemies(w, GAME.fixedDt);
  assert.ok(Math.hypot(mite.x - nest.x, mite.y - nest.y) > ENEMIES.nest.radius * 0.7 + 1);
});
