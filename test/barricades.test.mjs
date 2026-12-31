import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPLACEMENTS, GAME } from '../src/config/index.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const pieces = (map, { x, y, aim }, at) => map.obstacles.filter((o) => o.piled && Math.abs(Math.hypot(o.x - x, o.y - y) - at) < 14 && (o.x - x) * Math.cos(aim) + (o.y - y) * Math.sin(aim) > -at * 0.6);

test('who comes for a gun bites through its barricade first', () => {
  const w = createWorld(5, { seed: 3, difficulty: 'normal' }), { barricade: B } = EMPLACEMENTS;
  const gun = w.sentries.filter((s) => s.town && !s.mount && s.maxHp < Infinity).sort((a, b) => pieces(w.map, { ...b, aim: b.front }, B.at).length - pieces(w.map, { ...a, aim: a.front }, B.at).length)[0];
  const list = pieces(w.map, { ...gun, aim: gun.front }, B.at), whole = list.map((o) => o.hp), [ux, uy] = [Math.cos(gun.front), Math.sin(gun.front)];
  Object.assign(w, { enemies: [], allies: [], sentries: [gun] });
  Object.assign(gun, { def: { ...gun.def, damage: 0 } });
  for (let i = 0; i < 8; i++) Object.assign(spawnEnemy(w, 'mite', gun.x + ux * 150 - uy * (i - 3.5) * 12, gun.y + uy * 150 + ux * (i - 3.5) * 12), { hp: 1e6, maxHp: 1e6, emerge: 0 });
  const pack = [...w.enemies];
  let first = null;
  for (let t = 0; t < 30 && !first; t += GAME.fixedDt) {
    w.enemies = pack;
    stepWorld(w, emptyInput(), GAME.fixedDt);
    w.events.drain();
    if (list.some((o, i) => o.dead || o.hp < whole[i])) first = 'barricade';
    else if (gun.hp < gun.maxHp) first = 'gun';
  }
  assert.equal(first, 'barricade');
});
