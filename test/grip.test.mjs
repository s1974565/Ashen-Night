// Whoever has begun to attack something stays with it (sim/grip.js), and nobody runs to and fro between two that are about as far. node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, ENEMY_AI as AI, GAME } from '../src/config/index.js';
import { spawnAlly } from '../src/sim/allies.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { latch } from '../src/sim/grip.js';
import { pickTarget } from '../src/sim/enemies/senses.js';
import { provoke } from '../src/sim/grudge.js';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';

const DT = GAME.fixedDt;

/** Open ground with one machine of the swarm, one ally at `off` from it, and the player `d` off on the other side. */
function trio(type, off, d) {
  const w = createWorld(4, { seed: 5 }), p = w.player;
  Object.assign(w, { enemies: [], allies: [], sentries: [], structures: [], domes: [], hives: [] });
  w.map.obstacles.length = 0;
  const e = spawnEnemy(w, type, 1500, 2600), a = spawnAlly(w, 'trooper', e.x, e.y + off, { crew: true });
  Object.assign(p, { mode: 'mech', x: e.x, y: e.y - d });
  w.grid.clear();
  w.grid.insert(e);
  return { w, p, e, a, pick: () => { pickTarget(w, e, ENEMIES[type]); return e.target ?? p; } };
}

test('one that is at an ally stays with it as the player comes and goes, until they are very near', () => {
  const { w, p, e, a, pick } = trio('mite', 30, 900);
  assert.equal(pick(), a);
  latch(w, e);
  p.y = e.y - AI.grip.pull - 20;
  assert.equal(pick(), a, 'near, but not near enough');
  provoke(w, e);
  assert.equal(pick(), a, 'nor does being shot at draw it off');
  p.y = e.y - AI.grip.pull + 20;
  assert.equal(pick(), p);
  p.y = e.y - AI.grip.letGo + 20;
  assert.equal(pick(), p, 'it does not let go at once');
  p.y = e.y - AI.grip.letGo - 20;
  w.time += AI.grudge.time;
  assert.equal(pick(), a);
});

test('it lets go of what is gone and of what it has not got at for a while', () => {
  const { w, p, e, a, pick } = trio('mite', 60, 300);
  e.target = a;
  e.tk = 'ally';
  latch(w, e);
  w.time += AI.grip.idle - 0.1;
  assert.equal(pick(), a);
  a.x += 460;
  w.time += 0.2;
  assert.equal(pick(), p, 'it has walked off');
});

test('of two that are about as far it keeps to the one it goes for', () => {
  const { p, e, a, pick } = trio('mite', 300, 320);
  assert.equal(pick(), p);
  p.y = e.y - 500;
  assert.equal(pick(), p, 'the ally is nearer, but not by much');
  p.y = e.y - 700;
  assert.equal(pick(), a);
  p.y = e.y - 200;
  assert.equal(pick(), a);
  p.y = e.y - 100;
  assert.equal(pick(), p);
});

test('those who bite at the wall of the power complex stay there while the player walks to and fro behind it', () => {
  const w = createWorld(2, { seed: 5, difficulty: 'normal', loadout: [], mods: { defendTarget: 'generator' } }), p = w.player, { ring } = w.map.anchors.works;
  while (w.opening) stepWorld(w, emptyInput(), DT);
  Object.assign(w, { enemies: [], packs: { ...w.packs, pool: -1e9 }, bases: [], hives: [] });
  w.allies.length = w.sentries.length = 0;
  w.mission.events.length = 0;
  const foot = ring.y - ring.r - 60, crowd = Array.from({ length: 30 }, (_, i) => spawnEnemy(w, 'mite', ring.x - 60 + (i % 10) * 13, foot - Math.floor(i / 10) * 26));
  const run = (s, x) => { for (let t = 0; t < s; t += DT) { Object.assign(p, { mode: 'mech', x, y: ring.y - ring.r + 90, hp: p.maxHp }); stepWorld(w, emptyInput(), DT); w.events.drain(); } };
  run(4, ring.x);
  const at = crowd.filter((e) => e.tk === 'wall');
  assert.ok(at.length >= 20, `${at.length} are at it`);
  const from = at.map((e) => [e.x, e.y]);
  run(6, ring.x + 700);
  assert.ok(at.filter((e, i) => Math.hypot(e.x - from[i][0], e.y - from[i][1]) < 80).length > at.length * 0.65, 'they are still there');
  const [{ o }] = w.works.pieces.filter((q) => q.o === at[0].wall.o);
  w.holes = 1;
  o.hp = 0;
  o.dead = true;
  run(1, ring.x + 700);
  assert.ok(crowd.filter((e) => e.tk === 'wall').length < at.length / 4, 'a hole, and hardly anybody stays at the wall');
});
