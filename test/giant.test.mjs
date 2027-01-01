import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES } from '../src/config/index.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { addHazard } from '../src/sim/hazards.ts';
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
