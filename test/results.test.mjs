// The results of the story that can be picked for a night from the menu (src/story/results.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { FINALE, MISSIONS, STORY_EFFECTS } from '../src/config/index.ts';
import { applyMissionResult, describeMods, factsOf, missionModsFromStory } from '../src/story/consequences.ts';
import { noteChoices, wasChosen } from '../src/core/campaign/unlocks.ts';
import { createResults } from '../src/story/results.ts';
import { createStory } from '../src/story/story.ts';
import { T, TABLES, setLanguage } from '../src/text/index.ts';

const json = new Compiler(fs.readFileSync(new URL('../src/text/ko/story.ink', import.meta.url), 'utf8')).Compile().ToJson();
const COURSES = [0, 1].flatMap((place) => [true, false].map((held) => ({ place, held })));

/** The story read up to `night` with these answers and results. */
function read(night, { place, held }, result = {}) {
  const story = createStory(json);
  for (;;) {
    const { kind, choices, tags } = story.next();
    assert.notEqual(kind, 'end');
    if (kind === 'choices') {
      const enough = choices.find((c) => c.tags.default);
      story.choose((enough ?? choices[place]).index);
    } else if (+tags.mission === night) return story;
    else if (tags.mission) applyMissionResult(+tags.mission, story, { won: true, linesHeld: 2, trucksSaved: 5, trucksTotal: 6, machinesLeft: { tank: 1, trooper: 9 }, structureAlive: held, ...result });
  }
}

test('what a record says is what the story says, whatever happened, and going back to it brings all of it back', () => {
  for (const course of COURSES) for (const night of [2, 5, 6, 7]) {
    const story = read(night, course), facts = factsOf(story), results = createResults(night, JSON.parse(JSON.stringify(facts)), true), own = missionModsFromStory(night, story);
    assert.deepEqual(results.mods, own);
    assert.equal(results.changed, false);
    for (const { id, options } of results.rows) {
      assert.deepEqual([options.filter((o) => o.own).length, options.filter((o) => o.on).length, options.find((o) => o.own).on], [1, 1, true], `${night} ${id}`);
      for (const { name, own: mine } of options) {
        results.pick(id, name);
        assert.equal(results.changed, !mine);
        assert.equal(results.rows.find((row) => row.id === id).options.find((o) => o.on).name, name);
      }
      results.pick(id, options.find((o) => o.own).name);
      assert.deepEqual(results.mods, own, `${night} ${id}: one press on the own one`);
    }
    for (const { id, options } of results.rows) results.pick(id, options.at(-1).name);
    results.restore();
    assert.deepEqual(results.mods, own);
  }
});

test('whatever is picked for the last night can come out of the story', () => {
  const told = new Set(COURSES.map((course) => JSON.stringify(describeMods({ ...missionModsFromStory(7, read(7, course)), returned: {} }))));
  for (const course of COURSES) {
    const results = createResults(7, factsOf(read(7, course)), true);
    for (const power of ['held', 'lost']) {
      results.pick('power', power);
      assert.ok(told.has(JSON.stringify(describeMods({ ...results.mods, returned: {} }))), power);
    }
  }
});

test('the rows bring what they say', () => {
  const results = (night) => createResults(night, factsOf(read(night, COURSES[0])), false);
  const second = results(2), fifth = results(5), last = results(7), gain = (of, id) => of.rows.find((row) => row.id === id).gain;
  second.pick('place', 'clinic');
  assert.equal(second.mods.defendTarget, 'clinic');
  fifth.pick('station', 'held');
  assert.equal(fifth.mods.trucks, MISSIONS[5].trucks);
  assert.equal(gain(fifth, 'station'), T.screens.mods.gains.trucks(MISSIONS[5].trucks));
  fifth.pick('gates', 'held');
  assert.equal(fifth.mods.spawnMult, STORY_EFFECTS.frontGate.spawnMult);
  last.pick('survivors', 'usual');
  assert.deepEqual(last.mods.returned, FINALE.returned.usual);
  last.pick('survivors', 'none');
  const reserve = gain(last, 'survivors');
  assert.ok(reserve.includes(T.screens.mods.deeds.reserve));
  for (const [type, count] of Object.entries(FINALE.returned.reserve)) {
    if (count) assert.ok(reserve.includes(T.screens.mods.returned(T.allies[type].name, count)), type);
  }
  last.pick('power', 'lost');
  assert.deepEqual([gain(last, 'power'), last.mods.cityDark], ['', true]);
  assert.ok(last.rows.every(({ options }) => options.every((o) => !o.own)), 'without a record none is marked');
  for (const night of [1, 3, 4]) assert.deepEqual(results(night).rows, []);
});

test('there is a word for every row and option', () => {
  for (const id of Object.keys(TABLES)) {
    setLanguage(id);
    for (const night of [2, 5, 6, 7]) for (const row of createResults(night, factsOf(read(night, COURSES[0])), true).rows) {
      const [about, names] = T.orders.results.rows[row.id];
      assert.ok(about);
      for (const { name } of row.options) assert.ok(names[name] ?? Number.isFinite(+name), `${id} ${row.id} ${name}`);
    }
  }
  setLanguage('ko');
});

test('what the player decides in the story opens once they have decided so, and stays open; how a battle went is open to all', () => {
  const locked = (night, course, chosen) => createResults(night, factsOf(read(night, course)), true, (choice) => chosen.includes(choice)).rows
    .flatMap(({ id, options }) => options.filter((o) => o.locked).map((o) => `${id} ${o.name}`));
  const [complex, station] = [{ place: 0, held: true }, { place: 1, held: true }];
  assert.deepEqual(locked(2, complex, ['generator']), ['place clinic']);
  assert.deepEqual(locked(2, station, ['clinic', 'generator']), []);
  assert.deepEqual(locked(2, complex, []), ['place clinic'], 'what it starts with is open without a story too');
  assert.deepEqual(locked(5, complex, ['generator']), ['station held']);
  assert.deepEqual(locked(6, complex, []), []);
  assert.deepEqual(locked(7, station, ['clinic']), ['power held']);
  assert.deepEqual(locked(7, station, ['clinic', 'generator']), []);
  const known = () => ['clinic', 'generator'].filter(wasChosen);
  noteChoices(factsOf(read(2, station)));
  assert.deepEqual(known(), ['clinic']);
  noteChoices(factsOf(read(7, complex)));
  assert.deepEqual(known(), ['clinic', 'generator']);
});
