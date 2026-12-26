import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { createStory } from '../src/story/story.js';
import { missionModsFromStory, applyMissionResult } from '../src/story/consequences.js';
import { TABLES } from '../src/text/index.js';
import { ALLY_CALLOUTS, STRIKES } from '../src/config/index.js';
import { keepNight, nightAgain } from '../src/app/replays.js';
import { defenceOf, skipTo, skirmishOf } from '../src/app/shortcuts.js';

const json = new Compiler(fs.readFileSync(new URL('../src/text/ko/story.ink', import.meta.url), 'utf8')).Compile().ToJson();

function playthrough(seed) {
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const st = createStory(json);
  const missions = [], unlocks = [];
  let ending = null;
  for (let guard = 0; guard < 5000; guard++) {
    const step = st.next();
    if (step.kind === 'end') break;
    if (step.kind === 'choices') { st.choose(step.choices[Math.floor(rand() * step.choices.length)].index); continue; }
    if (step.tags.unlock) unlocks.push(step.tags.unlock);
    if (step.tags.ending) ending = st.get('final');
    if (step.tags.mission) {
      const id = +step.tags.mission;
      missions.push(id);
      missionModsFromStory(id, st); // must not throw
      applyMissionResult(id, st, { won: true, structureAlive: rand() < 0.6, trucksSaved: Math.floor(rand() * 5), trucksTotal: 4 });
    }
  }
  return { missions, unlocks, ending };
}

test('every random playthrough reaches an ending through seven nights', () => {
  const endings = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    const r = playthrough(seed);
    assert.deepEqual(r.missions, [1, 2, 3, 4, 5, 6, 7], `seed ${seed}`);
    assert.ok(['purge', 'lullaby', 'refuse'].includes(r.ending), `seed ${seed} ending ${r.ending}`);
    for (const u of r.unlocks) assert.ok(STRIKES[u], `unknown unlock ${u}`);
    endings.add(r.ending);
  }
  assert.equal(endings.size, 3);
});

test('every callout of the machines has a line, in their own voice and in 다라\'s', () => {
  for (const lines of Object.values(TABLES).flatMap(({ radio }) => [radio.callout, radio.proxy])) {
    for (const kind of Object.keys(ALLY_CALLOUTS.cd)) assert.ok(lines[kind]?.length, kind);
  }
});

test('the address shortcuts reach every night and read a free-play place', () => {
  for (let night = 1; night <= 7; night++) assert.ok(skipTo(createStory(json), night, (id) => assert.ok(STRIKES[id], id)), `night ${night}`);
  assert.ok(!skipTo(createStory(json), 9, () => {}));
  const { skirmish, seed } = skirmishOf(new URLSearchParams('skirmish=metro:rain&seed=7'));
  assert.deepEqual([skirmish.biome, skirmish.weather, skirmish.time, skirmish.size, seed], ['metro', 'rain', 'random', 'medium', 7]);
  assert.equal(skirmishOf(new URLSearchParams('')), null);
  assert.equal(defenceOf(new URLSearchParams('')), null);
  assert.equal(defenceOf(new URLSearchParams('defence')).difficulty, 'normal');
  const { seed: ground, difficulty, loadout } = defenceOf(new URLSearchParams('defence=hard&seed=9'));
  assert.deepEqual([ground, difficulty, loadout.every((id) => STRIKES[id])], [9, 'hard', true]);
});

test('a night played again has what it was begun with, or what is usual by then', () => {
  const before = globalThis.localStorage, held = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => held.get(k) ?? null, setItem: (k, v) => held.set(k, v) } });
  try {
    for (let night = 1; night <= 7; night++) {
      const { campaign, mods } = nightAgain(night, json);
      assert.equal(campaign.salvage > 0, night > 1);
      assert.equal(typeof mods, 'object');
    }
    const { campaign } = nightAgain(6, json);
    keepNight(6, { ...campaign, salvage: 12, upgrades: { armor: 2 }, storyState: 'long' }, { escort: 3 });
    const again = nightAgain(6, json);
    assert.deepEqual([again.campaign.salvage, again.campaign.upgrades, again.campaign.storyState, again.mods], [12, { armor: 2 }, null, { escort: 3 }]);
    assert.notEqual(nightAgain(7, json).campaign.salvage, 12);
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: before });
  }
});
