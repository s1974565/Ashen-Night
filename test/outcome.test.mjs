// A night lost with what was to be held (sim/outcome.ts): the battle goes on for as long as the radio speaks, and nothing in that time changes what the night came to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME } from '../src/config/index.ts';
import { RADIO_RATE } from '../src/config/presentation/ui.ts';
import { hurtPlayer } from '../src/sim/combat.ts';
import { missionResult } from '../src/sim/director.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { eventLine } from '../src/story/radio.ts';
import { TABLES, setLanguage } from '../src/text/index.ts';

/** By what falls: the nights on which it can, how it falls, and the event with its lines. */
const FALLS = {
  dam: { nights: [4, 'defence'], line: 'coreDown', fall(w) { w.defence.index = w.defence.stands.length - 1; w.defence.stands.at(-1).sites[0].hp = 0; } },
  refuge: { nights: [1], line: 'structureDown', fall(w) { w.structures[0].hp = 0; } },
  convoy: { nights: [5], line: 'convoyLost', fall(w) { for (const t of w.trucks) t.hp = 0; } },
};

/** The world of `night` once the battle has begun, and all events of so many s. */
function battle(night) {
  const w = createWorld(night, { seed: 3 }), seen = [];
  w.opening = null;
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += GAME.fixedDt) {
      stepWorld(w, emptyInput(), GAME.fixedDt);
      seen.push(...w.events.drain());
    }
  };
  run(1);
  return { w, run, seen };
}

test('with the place the night is lost once and for all; the battle goes on, and the pilot can no longer fall', () => {
  assert.deepEqual(new Set(Object.keys(FALLS)), new Set(Object.keys(GAME.aftermath)));
  for (const [what, { nights, fall }] of Object.entries(FALLS)) for (const night of nights) {
    const { w, run, seen } = battle(night);
    fall(w);
    run(0.1);
    assert.deepEqual([w.status, w.lost, w.ending], ['lost', what, GAME.aftermath[what]], `${night}`);
    const { time } = w, { won, lost, ownFault } = missionResult(w);
    run(w.ending);
    assert.ok(w.time > time + w.ending - 0.1, 'the battle goes on');
    w.player.iframes = 0;
    assert.equal(hurtPlayer(w, 1e6), 0);
    assert.deepEqual([w.status, w.lost, won, lost, ownFault], ['lost', what, false, what, null]);
    assert.ok(seen.filter((ev) => ['damBreaks', 'convoyLost'].includes(ev.type)).length <= 1, 'told once');
  }
});

test('with the pilot the battle stands still at once', () => {
  const { w, run } = battle(4);
  Object.assign(w.player, { mode: 'pilot', iframes: 0 });
  w.reinforce = 0;
  hurtPlayer(w, 1e6, { own: true });
  assert.deepEqual([w.status, w.lost, w.ending], ['lost', 'pilot', 0]);
  const { time } = w;
  run(1);
  assert.equal(w.time, time);
});

test('each loss has its title, and its lines are heard before the end, in both languages', () => {
  const { least, letter } = RADIO_RATE.read;
  const reading = (text) => least + letter * (text.length + (text.match(/[가-힣]/g)?.length ?? 0));
  for (const [language, { screens }] of Object.entries(TABLES)) {
    setLanguage(language);
    assert.deepEqual(Object.keys(screens.fail.lost).sort(), ['pilot', ...Object.keys(GAME.aftermath)].sort(), language);
    for (const [what, { nights: [night], line }] of Object.entries(FALLS)) {
      const said = eventLine(night, line), lines = Array.isArray(said[0]) ? said : [said];
      const until = lines.slice(0, -1).reduce((sum, [, words]) => sum + reading(words), least);
      assert.ok(RADIO_RATE.atOnce.includes(line) && until < GAME.aftermath[what], `${language}, ${what}: ${until}`);
    }
  }
});
