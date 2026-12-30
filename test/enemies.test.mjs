import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.js';
import { spawnEnemy, updateEnemies, updateEnemyShots, updateHazards } from '../src/sim/enemies.js';
import { spawnAlly } from '../src/sim/allies.js';
import { eachFoot } from '../src/sim/combat/shapes.js';
import { pickTarget } from '../src/sim/enemies/senses.js';
import { ENEMIES, ENEMY_AI, FAIRNESS, GAME } from '../src/config/index.js';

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

test('under a giant only those find room who are low enough, and the giants themselves keep apart', () => {
  const w = createWorld(1, { seed: 5 }), apart = (type, under) => {
    w.enemies.length = 0;
    const giant = Object.assign(spawnEnemy(w, under, 1200, 1200), { stun: Infinity }), e = Object.assign(spawnEnemy(w, type, 1240, 1200), { stun: Infinity });
    for (let i = 0; i < 60; i++) updateEnemies(w, GAME.fixedDt);
    return Math.hypot(e.x - giant.x, e.y - giant.y);
  };
  for (const type of ['mite', 'charger', 'brood']) assert.ok(apart(type, 'colossus') < 60, type);
  assert.ok(apart('reaver', 'massif') < 60);
  assert.ok(apart('reaver', 'colossus') > ENEMIES.colossus.radius);
  assert.ok(apart('colossus', 'massif') > ENEMIES.massif.radius);
});

test('a machine goes for the player in its sight, or else for the nearest of the rest', () => {
  const w = createWorld(4, { seed: 5 }), p = w.player;
  Object.assign(p, { mode: 'mech' });
  w.enemies.length = w.allies.length = w.sentries.length = 0;
  const aimOf = (type, x, y) => {
    const e = spawnEnemy(w, type, x, y);
    pickTarget(w, e, ENEMIES[type]);
    return e.tk;
  };
  const far = ENEMY_AI.sight + 200;
  assert.equal(aimOf('mite', p.x, p.y - ENEMY_AI.sight + 50), 'player');
  const gates = w.structures.splice(0), by = spawnAlly(w, 'trooper', p.x + 40, p.y - 900, { crew: true });
  assert.equal(aimOf('mite', p.x, p.y - 1000), 'ally', 'somebody else is near, and nearer');
  assert.equal(aimOf('mite', p.x, p.y - 900 - ENEMY_AI.near - 60), 'player', 'nobody else is near');
  by.x = p.x;
  by.y = p.y - 400;
  assert.equal(aimOf('mite', p.x, p.y - 180), 'player', 'the player is nearer');
  w.allies.length = 0;
  w.structures.push(...gates);
  assert.equal(aimOf('mite', p.x, p.y - far), 'site', 'a gate');
  spawnAlly(w, 'trooper', p.x + 40, p.y - far, { crew: true });
  assert.equal(aimOf('mite', p.x, p.y - far), 'ally');
  assert.equal(aimOf('colossus', p.x, p.y - ENEMIES.colossus.sight + 200), 'player');
  assert.equal(aimOf('colossus', p.x, p.y - ENEMIES.colossus.sight - 200), 'ally');
  assert.equal(aimOf('massif', p.x, p.y - far), 'player');
  w.allies.length = w.structures.length = 0;
  assert.equal(aimOf('mite', p.x, p.y - far), 'player', 'nothing else is left');
});

test('it takes on whoever of the player\'s side stands in its way', () => {
  const w = createWorld(1, { seed: 5 }), p = w.player;
  w.enemies.length = w.allies.length = w.sentries.length = 0;
  p.mode = 'mech';
  const a = spawnAlly(w, 'walker', p.x + 200, p.y, { crew: true }), e = spawnEnemy(w, 'beetle', a.x + a.radius + ENEMIES.beetle.radius + 2, a.y);
  updateEnemies(w, GAME.fixedDt);
  assert.equal(e.target, a);
});

test('the swarm walks out between the legs of a massif that stands in the gate of the last wall, and none of it within its feet', () => {
  const w = createWorld(6, { seed: 3 }), { player: p } = w, { y, gates: [gate] } = w.breach.lines[2], beyond = y + ENEMIES.massif.radius;
  w.enemies.length = w.barriers.length = w.allies.length = w.sentries.length = 0;
  Object.assign(p, { x: gate.x, y: y + 1500, mode: 'mech' });
  const massif = Object.assign(spawnEnemy(w, 'massif', gate.x, y), { stun: Infinity, facing: Math.PI / 2 }), crowd = [];
  for (let i = 0; i < 120; i++) crowd.push(spawnEnemy(w, ['mite', 'mite', 'leaper', 'beetle', 'charger', 'brood'][i % 6], gate.x + ((i % 12) - 5.5) * 50, y - 420 - Math.floor(i / 12) * 50));
  for (let t = 0; t < 30; t += GAME.fixedDt) {
    p.hp = p.maxHp;
    w.nav.update(w, GAME.fixedDt);
    updateEnemies(w, GAME.fixedDt);
  }
  const out = crowd.filter((e) => e.dead || e.y > beyond).length;
  assert.ok(out > crowd.length * 0.9, `${out} of ${crowd.length}`);
  eachFoot(massif, (x, y, r) => assert.ok(crowd.every((e) => e.dead || Math.hypot(e.x - x, e.y - y) > r * 0.8), 'nobody in a foot'));
});
