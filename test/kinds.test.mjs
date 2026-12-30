// What crowds are made of: points that a difficulty shares out between the mites and all others (sim/kinds.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CROWDS, DIFFICULTY, ENDLESS, MISSIONS } from '../src/config/index.ts';
import { crowding } from '../src/sim/crowd.ts';
import { drawKind, sharedOut } from '../src/sim/kinds.ts';
import { createWorld } from '../src/sim/world.ts';

const { points: POINTS } = CROWDS, MIX = { mite: 0.945, beetle: 0.014, spitter: 0.005, flyer: 0.03, charger: 0.003 }, ASSAULT = { mite: 40, leaper: 1, bomber: 1 };
const worth = (heads) => Object.entries(heads).reduce((sum, [type, n]) => sum + n * POINTS[type], 0), total = (heads) => Object.values(heads).reduce((a, b) => a + b, 0);
/** Who comes of `n` heads as they are written. */
const crowd = (w, mix, n) => { const come = {}; for (let i = Math.round(n * sharedOut(w, mix).per); i > 0; i--) { const type = drawKind(w, mix); come[type] = (come[type] ?? 0) + 1; } return come; };

/** A night with so large a share for the mites; the defence of free play leans to neither side. */
const night = (mites, id = 'defence') => { const w = createWorld(id, { seed: 3 }); w.diff = { ...w.diff, mites }; return w; };

test('the mites get their share of the points whatever a crowd is written as, and it is worth as much as it was', () => {
  for (const mites of [0.6, 0.7, 0.8]) {
    const w = night(mites), all = {};
    let written = 0;
    for (let i = 0; i < 60; i++) for (const [mix, n] of [[MIX, 200], [ASSAULT, 900]]) { // packs and assaults by turns
      const come = crowd(w, mix, n);
      written += (worth(mix) / total(mix)) * n;
      for (const type in come) all[type] = (all[type] ?? 0) + come[type];
    }
    assert.ok(Math.abs(all.mite / worth(all) - mites) < 0.005, `${all.mite / worth(all)} for ${mites}`);
    assert.ok(Math.abs(worth(all) / written - 1) < 0.01, `${worth(all)} of ${written}`);
  }
});

test('it holds over a few packs already, those of every crowd come to one without them, and each keeps who is in it', () => {
  const w = night(0.7), come = crowd(w, ASSAULT, 500);
  assert.ok(Math.abs(come.mite / worth(come) - 0.7) < 0.03);
  assert.deepEqual(Object.keys(come).sort(), ['beetle', 'bomber', 'flyer', 'leaper', 'mite']);
  assert.ok(crowd(w, MIX, 3000).charger > 0 && !crowd(w, ASSAULT, 3000).charger);
});

test('a troop of one kind, or without mites, comes as it is written', () => {
  const w = night(0.7);
  for (const mix of [{ mite: 1 }, { flyer: 1 }]) assert.deepEqual(crowd(w, mix, 50), { [Object.keys(mix)[0]]: 50 });
  assert.deepEqual(crowd(w, { beetle: 1, charger: 1 }, 40), { beetle: 20, charger: 20 });
  assert.equal(crowding(w, { beetle: 1, charger: 1 }), crowding(w));
});

test('fewer mites the harder it is; a night may lean to one side by itself', () => {
  assert.ok(DIFFICULTY.story.mites > DIFFICULTY.normal.mites && DIFFICULTY.normal.mites > DIFFICULTY.hard.mites);
  for (const [id, { special = 1 }] of Object.entries(MISSIONS)) {
    const w = night(0.7, isNaN(+id) ? id : +id), { heads } = sharedOut(w, MIX);
    if (!w.endless) assert.ok(Math.abs(heads.mite / worth(heads) - (1 - 0.3 * special)) < 1e-9, id);
  }
});

test('nobody comes before free play has shown them', () => {
  const free = createWorld('skirmish', { seed: 3 }), kinds = () => Object.keys(sharedOut(free, { mite: 9, leaper: 1 }).heads).sort();
  assert.deepEqual(kinds(), ['leaper', 'mite']);
  free.time = ENDLESS.unlock.flyer;
  assert.deepEqual(kinds(), ['beetle', 'flyer', 'leaper', 'mite']);
});
