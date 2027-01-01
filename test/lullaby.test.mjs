import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FINALE, LULLABY } from '../src/config/index.ts';
import { createWorld } from '../src/sim/world.ts';
import { T, TABLES, setLanguage } from '../src/text/index.ts';
import { createRadio } from '../src/ui/hud/radio.ts';
import { installDom } from './fixtures/dom.js';
import { watch } from './lib/battle.mjs';

installDom();

/** What the radio says when these events come, each [s, type], in its order; dawn: nothing that is due by the clock alone. */
function said(missionId, events) {
  const world = { missionId, time: 0, dawn: true }, radio = createRadio(world), words = [], { append } = radio.el;
  radio.el.append = (...nodes) => { words.push(...nodes.map((node) => node.childNodes.at(-1).textContent)); return append.apply(radio.el, nodes); };
  for (const left = [...events]; world.time < 90; world.time += 0.1) {
    while (left.length && world.time >= left[0][0]) radio.once(left.shift()[1]);
    radio.update([]);
  }
  return words;
}

test('Echo’s song cannot stall the fleet call when reserves run out', () => {
  const mods = { echo: true };
  const w = createWorld(7, { seed: 3, mods, giant: false });
  const index = FINALE.stages.findIndex((stage) => stage.id === 'flood');
  Object.assign(w.finale, { index, stage: { ...FINALE.stages[index], events: [] }, events: [], sent: FINALE.press.walk.map(() => 1e9), t: 0 });
  Object.assign(w, { lifeline: true, reinforce: 0 });

  const heard = [];
  watch(w, 180, (ev) => {
    if (ev.type === 'lullaby' || ev.type === 'fleetCall') heard.push(ev.type);
    return ev.type === 'fleetCall';
  });
  assert.deepEqual(heard, ['lullaby', 'fleetCall']);
});

test('after the song the radio says every line of the exchange, then who still comes and the guns, before it says that there is nowhere to go', () => {
  const { after, count, beaten } = LULLABY;
  for (const id of Object.keys(TABLES)) {
    setLanguage(id);
    const { lullabyEnd, stillComing, gunLost, lastStand } = T.radio.eventsAtLast;
    for (const wake of [0.8, 1.9, 8.4]) { // s from the first words of it until all of them are awake
      assert.deepEqual(said(7, [[0, 'lullabyEnd'], [wake + after, 'stillComing'], [wake + count, 'gunLost'], [wake + beaten + FINALE.line.steps.stand.from, 'lastStand']]),
        [...lullabyEnd, stillComing, gunLost, ...lastStand].map(([, words]) => words), `${id}, ${wake} s`);
      assert.deepEqual(said(7, [[0, 'lullabyEnd'], [wake + after, 'stillComing'], [wake + beaten, 'lastStand']]), // the last mech is gone
        [...lullabyEnd, stillComing, ...lastStand].map(([, words]) => words), `${id}, ${wake} s, no reserve`);
    }
  }
  setLanguage('ko');
});
