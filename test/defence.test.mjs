import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { damageEnemy } from '../src/sim/combat.ts';
import { missionResult } from '../src/sim/director.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { besideGate, behindGate, outsideGate } from '../src/core/world/gate.ts';
import { dist } from '../src/core/math.ts';
import { DAWN, STRIKES } from '../src/config/index.ts';
import { dt, watch } from './lib/battle.mjs';

function quiet() {
  const w = createWorld('defence', { seed: 1 });
  w.mission.events.length = 0;
  w.mission.phases = [{ t: 0, rate: 0, formation: 'mites' }];
  w.allies.length = w.sentries.length = 0;
  return w;
}

const held = (w) => w.defence.stands[w.defence.index];
const put = (w, x, y) => Object.assign(w.player, { x, y });
/** Lose the line that is held, run, and wait until the next one is in the fight. */
function loseLine(w) {
  held(w).sites[0].hp = 0;
  stepWorld(w, emptyInput(), dt);
  put(w, ...w.rally);
  watch(w, 30, (ev) => ev.type === 'lineReady');
}

test('closed gates block the swarm, allies and player, then allow passage when opened', () => {
  const w = quiet(), [, gate] = held(w).sites;
  gate.hp = gate.maxHp = 1e9;
  put(w, ...besideGate(gate, 0, 900));
  for (let k = 0; k < 12; k++) spawnEnemy(w, 'mite', ...besideGate(gate, -110 + k * 20, -60));
  let hits = 0;
  watch(w, 3, (ev) => { if (ev.type === 'structureHit') hits++; });
  assert.ok(hits > 0, 'the swarm reached the gate');
  for (const e of w.enemies) assert.ok(e.z > 0 || behindGate(gate, e.x, e.y) < 0, 'a mite got through');
  w.enemies.length = w.hazards.length = 0;
  put(w, ...besideGate(gate, 0, 80));
  const ally = spawnAlly(w, 'trooper', ...besideGate(gate, 60, 120));
  const out = { ...emptyInput(), mx: Math.sin(gate.rot), my: -Math.cos(gate.rot) };
  ally.ai.postY = gate.y - 260;
  watch(w, 5, () => {}, out);
  assert.ok(behindGate(gate, w.player.x, w.player.y) > 0 && !outsideGate(gate, ally.x, ally.y));

  gate.open = true;
  w.map.decks.find((d) => d.x === gate.x && d.y === gate.y).whole = false;
  put(w, ...besideGate(gate, 0, 80));
  watch(w, 5, () => {}, out);
  assert.ok(behindGate(gate, w.player.x, w.player.y) < -100);
});

test('losing the core ends the defence, but surviving until dawn during fallback wins', () => {
  const w = quiet();
  for (let i = 1; i < w.defence.stands.length; i++) loseLine(w);
  assert.equal(held(w), w.defence.stands.at(-1));
  assert.equal(missionResult(w).linesHeld, 0);
  held(w).sites[0].hp = 0;
  watch(w, 1);
  assert.equal(w.status, 'lost');

  const v = quiet();
  put(v, ...v.rally);
  loseLine(v);
  held(v).sites[0].hp = 0;
  v.mission.duration = v.time + 5;
  watch(v, 4);
  assert.equal(v.defence.phase, 'fallback');
  watch(v, 40);
  assert.equal(v.status, 'won');
  assert.equal(v.defence.phase, 'hold');
});

test('dawn does not end the defence while the giant stands', () => {
  const w = quiet(), e = spawnEnemy(w, 'massif', w.player.x, w.player.y - 2500);
  w.boss = e;
  w.mission.duration = w.time + 1;
  watch(w, DAWN.stuck + 2);
  assert.ok(w.dawn && w.status === 'running');
  assert.equal(w.dawn.left, 1);
  damageEnemy(w, e, 1e9, 0, 0);
  watch(w, 1);
  assert.equal(w.status, 'won');
});

test('the mech the pilot called comes along when the line falls: waiting on its pad or still falling', () => {
  for (const wait of ['pad', 'beacon']) {
    const w = quiet(), [x, y] = [600, 1900];
    put(w, 700, 1900);
    if (wait === 'pad') w.pickups.push({ kind: 'mech', x, y, life: Infinity, def: STRIKES.mechdrop });
    else w.beacons.push({ id: 'mechdrop', x, y, tx: x, ty: y, dirX: 1, dirY: 0, landed: true, timer: 2, t: 0 });
    w.player.mode = 'pilot';
    held(w).sites[0].hp = 0;
    watch(w, 4);
    const mech = w.pickups.find((k) => k.kind === 'mech'), [rx, ry] = held(w).rally;
    assert.ok(mech && dist(mech.x, mech.y, rx, ry) < 120, wait);
  }
});
