import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, GAME, STRIKES } from '../src/config/index.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { blast, circleAt, lob, updateEnemyShots } from '../src/sim/enemies/attacks.ts';
import { updateHazards } from '../src/sim/enemies/landings.ts';
import { addStation, giveStation } from '../src/sim/supply.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const SPEC = STRIKES.resupply, [X, Y] = [4300, 4350]; // the most open place of that map

/** Open ground with nobody on it but the player, in a station with a dome unless `open`; hp: of the dome. */
function field({ hp = 1e9, open = false } = {}) {
  const w = createWorld('skirmish', { seed: 3 });
  for (const list of [w.enemies, w.bigEnemies, w.allies, w.sentries, w.bases, w.shielded]) list.length = 0;
  Object.assign(w.player, { x: X, y: Y });
  if (open) giveStation(w, { life: SPEC.life }, X, Y);
  else addStation(w, { ...SPEC, dome: { ...SPEC.dome, hp } }, X, Y);
  return { w, p: w.player, dome: w.domes[0] };
}

const off = (e) => Math.hypot(e.x - X, e.y - Y);

test('a mortar shell bursts on the descending arc, even with its landing mark beyond the dome', () => {
  const { w, dome, p } = field();
  const mortar = spawnEnemy(w, 'mortar', X + 600, Y);
  const { flight, splash, shotDamage } = ENEMIES.mortar;
  for (const target of [X, X - dome.r - 2, X - 500]) {
    w.events.drain();
    lob(w, mortar, target, Y, splash, flight, shotDamage, 'shell');
    let time = 0;
    while (w.hazards.length && time < flight + 0.1) {
      w.time += GAME.fixedDt;
      updateHazards(w, GAME.fixedDt);
      time += GAME.fixedDt;
    }
    const events = w.events.drain(), hits = events.filter(event => event.type === 'impact');
    assert.equal(hits.length, 1);
    const contact = events.find(event => event.type === 'domeHit');
    if (target === X - 500) {
      assert.ok(!contact && time >= flight && hits[0].x === target, 'a high arc clears the dome');
    } else {
      assert.ok(contact && time < flight && contact.x > target, 'intercept before landing');
      assert.equal(hits[0].x, contact.x);
    }
  }
  assert.equal(p.hp, p.maxHp);
});

test('a bolt crossing the rim between steps cannot pass through it', () => {
  const { w, dome } = field();
  w.enemyShots.push({ x: X - 45, y: Y + dome.r - 1, z: 1, vx: 900, vy: 0, vz: 0,
    life: 1, kind: 'bolt', enemy: 'thorn', damage: 12, radius: 1, knock: 0, ox: X - 500, oy: Y + dome.r - 1 });
  updateEnemyShots(w, 0.1);
  assert.equal(w.enemyShots.length, 0);
  assert.ok(dome.hp < dome.maxHp);
});

test('the blast that breaks a dome still leaves those sheltering just inside unharmed', () => {
  const { w, dome, p } = field({ hp: 1 });
  p.x = X + dome.r - 10;
  blast(w, circleAt(X + dome.r + 10, Y, 80), 40, 0);
  assert.equal(w.domes.length, 0);
  assert.equal(p.hp, p.maxHp);
});

test('nobody gets in by coming out of a machine at its foot, in from the horizon or round behind the player', () => {
  const { w, dome } = field(), hive = spawnEnemy(w, 'brood', X + dome.r + ENEMIES.brood.radius, Y);
  Object.assign(hive, { cd: 0, spawnT: 0 });
  stepWorld(w, emptyInput(), GAME.fixedDt);
  const young = w.enemies.filter((e) => e !== hive);
  assert.ok(young.length > 0 && young.every((e) => off(e) >= dome.r && !e.within), young.map((e) => off(e).toFixed(0)).join());
  for (const opts of [{ march: true, walked: true }, { flank: 1 }]) assert.ok(off(spawnEnemy(w, 'mite', X + 40, Y, opts)) >= dome.r);
  Object.assign(hive, { x: X + 60, y: Y, spawnT: 0, state: 'move', within: dome });
  stepWorld(w, emptyInput(), GAME.fixedDt);
  assert.ok(w.enemies.some((e) => e !== hive && e.within === dome), 'out of one that is in it they do');
});

test('a leaper that crouched before the dome went up comes down in front of it', () => {
  const { w } = field({ open: true }), e = spawnEnemy(w, 'leaper', X + SPEC.radius + 60, Y);
  Object.assign(e, { cd: 0, state: 'windup', st: 0.1, tx: X + 60, ty: Y, airT: 0.5 });
  addStation(w, { ...SPEC, dome: { h: 0.6, hp: 1e9 } }, X, Y);
  for (let t = 0; t < 2; t += GAME.fixedDt) {
    stepWorld(w, emptyInput(), GAME.fixedDt);
    assert.ok(off(e) > w.domes[0].r - 1);
  }
});
