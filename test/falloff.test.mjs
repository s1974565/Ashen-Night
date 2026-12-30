// How a blast thins out (core/battle/falloff.ts), and that everybody feels it alike: whole near the middle, a scratch at the rim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARMOR, ENEMIES, EXPLOSION, OBSTACLE_RULES, PLAYER, STRIKES } from '../src/config/index.ts';
import { fading, reachOf } from '../src/core/battle/falloff.ts';
import { explode } from '../src/sim/combat.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { createWorld } from '../src/sim/world.ts';

const FALLS = [EXPLOSION.fall, OBSTACLE_RULES.fall, ...Object.values(STRIKES).map((s) => s.fall).filter(Boolean)];

test('whole within its share of the radius, less with every step outward, down to the share at the rim', () => {
  for (const fall of FALLS) {
    const share = fading(fall);
    assert.deepEqual([share(-5, 100), share(0, 100), share(fall.full * 100, 100)], [1, 1, 1]);
    assert.ok(Math.abs(share(100, 100) - fall.edge) < 1e-9 && share(140, 100) === fall.edge);
    for (let d = fall.full * 100 + 1; d < 100; d++) assert.ok(share(d, 100) < share(d - 1, 100));
    for (const least of [0.9, 0.6, fall.edge + 0.01]) assert.ok(Math.abs(share(reachOf(fall, least) * 100, 100) - least) < 1e-9);
    assert.deepEqual([reachOf(fall, 1.1) < 0, reachOf(fall, fall.edge / 2)], [true, 1]);
  }
});

test('one bomb takes most of the hull of the mech anywhere well inside its blast and a third at the rim; two end it', () => {
  const w = createWorld('defence', { seed: 3 }), p = w.player, { splash, damage, ap, fall } = STRIKES.airstrike, hull = PLAYER.mech.hp;
  const costs = [0, fall.full, 1, 1.2].map((u) => {
    Object.assign(p, { x: 1800, y: 5000, hp: 1e5, maxHp: 1e5, iframes: 0, flinch: 0 });
    explode(w, p.x + splash * u, p.y, splash, damage, { ap, fall, own: true });
    return (1e5 - p.hp) / hull;
  });
  assert.ok(costs[0] > 0.5 && costs[1] === costs[0] && costs[2] > 0.25 && costs[2] < 0.5 && costs[3] === 0, `${costs}`);
});

test('a blast may look smaller than it reaches: eye and ear go by its size, the harm by its radius', () => {
  const w = createWorld('defence', { seed: 3 }), { splash, size, damage, ap, fall } = STRIKES.airstrike;
  w.events.drain();
  explode(w, 1800, 5000, splash, damage, { ap, fall, size });
  assert.ok(size < splash);
  assert.equal(w.events.drain().find((ev) => ev.type === 'explosion').radius, size);
  assert.ok(w.decals.at(-1).r < size);
});

test('the swarm feels the same fall as we do', () => {
  const w = createWorld('defence', { seed: 3 }), { splash, damage, ap, fall } = STRIKES.barrage;
  const lost = (off) => {
    const e = Object.assign(spawnEnemy(w, 'beetle', 1800, 5000), { hp: 1e5, maxHp: 1e5, emerge: 0 });
    w.grid.insert(e);
    explode(w, 1800 + off, 5000, splash, damage, { ap, fall });
    e.dead = true;
    return 1e5 - e.hp;
  };
  assert.ok(lost(splash) < lost(0) * 0.6, `${lost(splash)} of ${lost(0)}`);
});

test('the body a round lands on meets its penetration and all of it, whoever stands beside only that of the blast', () => {
  const w = createWorld('defence', { seed: 3 }), body = ENEMIES.colossus.radius, { splash, damage, blast, ap, apBlast, fall } = STRIKES.barrage;
  const lost = (off) => {
    const e = Object.assign(spawnEnemy(w, 'colossus', 1800, 5000), { hp: 1e6, maxHp: 1e6, emerge: 0 });
    explode(w, 1800 + off, 5000, splash, damage, { ap, blast, apBlast, fall });
    e.dead = true;
    return Math.round(1e6 - e.hp);
  };
  assert.ok(ap > ENEMIES.colossus.armor && apBlast === ENEMIES.colossus.armor);
  assert.deepEqual([lost(0), lost(body - 1), lost(body + 1)], [damage, damage, Math.round(blast * ARMOR.equal)]);
  for (const s of Object.values(STRIKES)) assert.ok(s.apBlast === undefined || s.apBlast < s.ap);
});

test('a shot of the rail gun is for what it lands on: whoever stands beside takes a shell of the barrage, ours and theirs', () => {
  const w = createWorld('defence', { seed: 3 }), p = w.player, { damage, radius, ap, apBlast, blast, fall } = STRIKES.railgun, shell = STRIKES.barrage;
  assert.deepEqual([blast, radius, apBlast, fall], [shell.blast, shell.splash, shell.apBlast, shell.fall]);
  const lost = (off) => {
    Object.assign(p, { x: 1800, y: 5000, hp: 1e5, maxHp: 1e5, iframes: 0, flinch: 0 });
    const e = Object.assign(spawnEnemy(w, 'leaper', 1800, 5000), { hp: 1e5, maxHp: 1e5, emerge: 0 }), a = Object.assign(spawnAlly(w, 'tank', 1800, 5000, { mode: 'hold' }), { x: 1800, y: 5000, hp: 1e5, maxHp: 1e5 });
    w.enemies = [e];
    w.grid.insert(e);
    explode(w, 1800 + off, 5000, radius, damage, { ap, apBlast, blast, fall, own: true });
    e.dead = a.dead = true;
    return [e, a, p].map((one) => Math.round(1e5 - one.hp));
  };
  assert.deepEqual([lost(0), lost(80), lost(400)], [[damage, damage, damage], [blast, blast, blast], [0, 0, 0]]);
});
