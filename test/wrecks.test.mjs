// How many giants' wrecks lie there on a night that says so (sim/wrecks.ts), and how the drawn ones follow (render/units/corpses.ts). node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, MISSIONS, VISUALS } from '../src/config/index.ts';
import { createCorpses } from '../src/render/units/corpses.ts';
import { newPose } from '../src/render/units/pose.ts';
import { fellEnemy } from '../src/sim/combat.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { updateWrecks } from '../src/sim/wrecks.ts';
import { createWorld } from '../src/sim/world.ts';

const { wrecks } = MISSIONS[7];

/** Fells n of them, `every` s apart, and lets `rest` s go by: the events of it, with their times. */
function felled(w, type, n, every, rest) {
  const seen = [], pass = (s) => {
    for (let t = 0; t < s; t += 0.1) {
      w.time += 0.1;
      updateWrecks(w);
      for (const ev of w.events.drain()) if (ev.type === 'kill' || ev.type === 'wreckGoes') seen.push({ ...ev, at: w.time });
    }
  };
  for (let i = 0; i < n; i++) { fellEnemy(w, spawnEnemy(w, type, 1500 + i * 300, 2500), 'strike'); pass(every); }
  pass(rest);
  return seen;
}

test('on the last night so many giants lie there at most, of more the oldest goes, none before its time, and in the end all of them', () => {
  for (const [type, { most, least, longest, goes }] of Object.entries(wrecks)) {
    const w = createWorld(7, { seed: 3 }), seen = felled(w, type, most + 3, 1, least + goes + 2), kills = seen.filter((ev) => ev.type === 'kill'), gone = seen.filter((ev) => ev.type === 'wreckGoes');
    assert.ok(kills.every((ev) => ev.stays));
    assert.deepEqual(gone.map((ev) => ev.id), kills.slice(0, 3).map((ev) => ev.id), 'the oldest first');
    for (const ev of gone) assert.ok(ev.at - kills.find((k) => k.id === ev.id).at > least - 0.2, `${type} after ${ev.at}`);
    assert.equal(w.remains.length, most);
    const late = felled(w, type, 0, 0, longest + goes);
    assert.deepEqual(late.map((ev) => ev.id), kills.slice(3).map((ev) => ev.id));
    for (const ev of late) assert.ok(Math.abs(ev.at - kills.find((k) => k.id === ev.id).at - longest) < 0.3);
    assert.equal(w.remains.length, 0);
  }
});

test('on other nights they lie as they did', () => {
  const w = createWorld(5, { seed: 3 }), seen = felled(w, 'colossus', 6, 0.1, 60), { stands, goes } = ENEMIES.colossus.lies;
  assert.ok(seen.every((ev) => ev.type === 'kill' && !ev.stays));
  assert.ok(w.remains.every((o) => Math.abs(o.until - o.since - stands - goes) < 1e-9));
});

test('the drawn wreck stays until it is told to go, and then falls to ash in so many seconds', () => {
  for (const type of Object.keys(wrecks)) {
    const crumbled = [], batch = { height: 1, drawn: [], push(p) { this.drawn.push({ ...p }); } }, corpses = createCorpses(8, 6, () => {}, (c) => crumbled.push(c.id));
    const step = (s) => { for (let t = 0; t < s; t += 0.1) { batch.drawn.length = 0; corpses.sync(0.1, t, false, () => true, () => false); } return batch.drawn; };
    for (const id of [1, 2]) corpses.add({ ...VISUALS.enemies[type].corpse, key: type, batch, pose: { ...newPose(), sx: 1, sy: 1, sz: 1 }, mh: 100, ground: 0, landing: 0, id, stays: true });
    assert.equal(step(300).length, 2);
    assert.ok(batch.drawn.every((p) => Number.isFinite(p.y) && p.char <= 1));
    corpses.go(1, 5);
    assert.ok(step(2.5).some((p) => p.char > 1.3));
    assert.deepEqual(crumbled, [1]);
    assert.equal(step(3).length, 1);
  }
});
