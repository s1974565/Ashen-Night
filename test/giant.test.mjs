import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, GIANT } from '../src/config/index.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { spawnBullet, updateBullets } from '../src/sim/combat/bullets.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { addHazard } from '../src/sim/hazards.ts';
import { callFleet } from '../src/sim/fleet.ts';
import { openField, watch } from './lib/battle.mjs';

const Q = ENEMIES.massif.quake;

test('the expanding shock wave of a giant’s stomp hits an ally only once', () => {
  const { world: w, center: [x, y] } = openField([60, 60]), a = spawnAlly(w, 'trooper', x + 200, y, { mode: 'hold' });
  Object.assign(a.ai, { postX: a.x, postY: a.y });
  a.hp = a.maxHp = 1e6;
  addHazard(w, { kind: 'circle', x, y, r: 100, t: 1, damage: Q.damage, ring: Q.ring, source: 'quake', big: true });
  let hits = 0;
  watch(w, 1.05 + Q.ring.reach / Q.ring.speed, (ev) => { if (ev.type === 'allyHit') hits++; });
  assert.equal(hits, 1);
  assert.equal(w.hazards.length, 0);
});

test('a giant’s guard limits allied fire until the fleet arrives and never limits player damage', () => {
  const { world: w, center: [x, y] } = openField([60, 60]), e = Object.assign(spawnEnemy(w, 'massif', x, y), { facing: 0 }), { burst } = GIANT.guard;
  const shoot = (owner) => {
    const was = e.hp;
    Object.assign(e.guard, { left: burst, at: w.time });
    for (let i = 0; i < 60; i++) spawnBullet(w, { x: x - 400, y, vx: 3000, vy: 0, damage: 1000, ap: 8, life: 1, owner });
    for (let i = 0; i < 12; i++) updateBullets(w, 1 / 60);
    return was - e.hp;
  };
  const guarded = shoot('ally');
  assert.ok(guarded > 0 && shoot('player') > guarded);
  callFleet(w);
  assert.ok(shoot('ally') > guarded);
});
