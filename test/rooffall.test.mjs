import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BREACH } from '../src/config/index.ts';
import { openRoof, updateRoof } from '../src/sim/rooffall.ts';
import { createWorld } from '../src/sim/world.ts';

const { fall } = BREACH.roof;

test('a falling roof hits once through immunity and ejects the pilot from a damaged mech', () => {
  for (const [share, mode] of [[1, 'mech'], [0.4, 'pilot']]) {
    const w = createWorld('breach', { seed: 7 }), p = w.player;
    const { x, y } = w.breach.lines[0].gates[1];
    Object.assign(p, { x, y: y - BREACH.roof.behind, hp: p.maxHp * share, iframes: 1 });
    openRoof(w, 0, 1, x);
    updateRoof(w, fall.cracks);
    assert.equal(p.hp, p.maxHp * share);
    for (let t = 0; t < fall.lands + 3; t += 1 / 60) updateRoof(w, 1 / 60);
    const hurt = w.events.drain().filter(ev => ev.type === 'hurt');
    assert.equal(p.mode, mode);
    assert.equal(hurt.length, 1);
    assert.equal(w.falls.length, 0);
  }
});
