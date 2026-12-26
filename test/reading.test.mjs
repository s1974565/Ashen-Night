// Reading and skipping the story in node: the story screen on a stand-in for the DOM, driven the way a player would.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { Element, installDom } from './fixtures/dom.js';
import { GAME } from '../src/config/index.js';
import { applyMissionResult, missionModsFromStory } from '../src/story/consequences.js';
import { readStory } from '../src/story/reader.js';
import { createStory } from '../src/story/story.js';
import { createStoryScreens } from '../src/ui/screens/story.js';

const { body, window } = installDom();
const ink = fs.readFileSync(new URL('../src/text/ko/story.ink', import.meta.url), 'utf8'), json = new Compiler(ink).Compile().ToJson();
const VARIABLES = [...ink.matchAll(/^VAR (\w+)/gm)].map((m) => m[1]);
const RESULTS = {
  good: { won: true, structureAlive: true, trucksSaved: 4, trucksTotal: 4 },
  bad: { won: true, structureAlive: false, trucksSaved: 0, trucksTotal: 4 },
};
const turnOfTheLoop = () => new Promise((resolve) => setImmediate(resolve));

/** Timers of the page that are still to come; the test never waits for one. */
const timers = new Set();
const { setTimeout: realSet, clearTimeout: realClear } = globalThis;
function holdTimers(t) {
  globalThis.setTimeout = (f) => { const timer = { f }; timers.add(timer); return timer; };
  globalThis.clearTimeout = (timer) => timers.delete(timer);
  t.after(() => { Object.assign(globalThis, { setTimeout: realSet, clearTimeout: realClear }); timers.clear(); });
}

function openView() {
  const root = new Element('div');
  body.replaceChildren(root);
  const { createStoryView } = createStoryScreens({ root, audio: { play() {} }, show: (node) => root.replaceChildren(node), click() {} });
  const view = createStoryView();
  view.mount();
  return { root, view, button: () => root.querySelector('.skip'), answers: () => root.querySelectorAll('.choices')[0]?.children ?? [] };
}

const key = (code, more = {}) => window.listeners.keydown.forEach((f) => f({ code, preventDefault() {}, ...more }));
const listeners = () => (window.listeners.keydown ?? []).length;

const variables = (story) => Object.fromEntries(VARIABLES.map((name) => [name, story.get(name)]));
const has = (choice, tag) => !!choice.tags[tag];

/** The story read line by line. path: which answer to take at each choice that matters; the usual one elsewhere. */
function read(path, result, from) {
  const story = createStory(json), log = { missions: [], unlocks: [], mods: [], matters: [] };
  if (from) story.load(from);
  let at = 0;
  for (;;) {
    const step = story.next();
    if (step.kind === 'end') return { ...log, variables: variables(story) };
    if (step.kind === 'choices') {
      const usual = step.choices.find((c) => has(c, 'default')), pick = usual ?? step.choices[path[at++] ?? 0];
      if (!usual) log.matters.push(step.choices.length);
      story.choose(pick.index);
      continue;
    }
    if (step.tags.unlock) log.unlocks.push(step.tags.unlock);
    if (step.tags.mission) night(story, log, +step.tags.mission, result);
  }
}

function night(story, log, id, result) {
  log.missions.push(id);
  log.mods.push(missionModsFromStory(id, story));
  applyMissionResult(id, story, result);
}

/** The same on the story screen, where the player presses skip whenever the story waits for them. */
async function skipThrough(path, result) {
  const story = createStory(json), log = { missions: [], unlocks: [], mods: [], matters: [] };
  const { view, button, answers } = openView();
  let over = false, presses = 0, at = 0;
  const reading = readStory(story, view, {
    onUnlock: (id) => log.unlocks.push(id),
    async onMission(id) {
      night(story, log, id, result);
      view.mount();
      return true;
    },
  }).then(() => { over = true; });
  for (await turnOfTheLoop(); !over; await turnOfTheLoop()) {
    if (button().classList.contains('hidden')) {
      const options = answers();
      log.matters.push(options.length);
      options[path[at++] ?? 0].click();
      continue;
    }
    button().click();
    button().click(); // a double press changes nothing
    presses++;
    assert.ok(presses < 40, 'the story does not go on');
  }
  await reading;
  view.close();
  return { log: { ...log, variables: variables(story) }, presses };
}

/** Every way through the choices that matter: the paths under a prefix, found by reading. */
function pathsFrom(result, prefix = []) {
  const { matters } = read(prefix, result);
  if (prefix.length === matters.length) return [prefix];
  return Array.from({ length: matters[prefix.length] }, (_, i) => pathsFrom(result, [...prefix, i])).flat();
}

test('skipping leaves the same story as reading it, whatever is chosen', async (t) => {
  holdTimers(t);
  for (const [name, result] of Object.entries(RESULTS)) {
    const paths = pathsFrom(result);
    assert.ok(paths.length >= 40, `${paths.length} paths`);
    const endings = new Set();
    for (const path of paths) {
      const { log, presses } = await skipThrough(path, result), usual = read(path, result);
      assert.deepEqual(log, usual, `${name} ${path}`);
      assert.deepEqual(log.missions, [1, 2, 3, 4, 5, 6, 7]);
      // once before each night and choice that matters, before the epilogue and in it
      assert.ok(presses <= 7 + log.matters.length + 2, `${presses} presses`);
      assert.equal(timers.size, 0, 'a timer is left');
      endings.add(log.variables.final);
    }
    assert.equal(endings.size, 3);
  }
  assert.equal(listeners(), 0, 'a key listener is left');
});

/** Reads with real presses up to the first night; press(ui) is made whenever the story waits. Resolves how often it was. */
async function toFirstNight(press) {
  const ui = openView();
  let there = false, waits = 0;
  readStory(createStory(json), ui.view, { onUnlock() {}, onMission: async () => { there = true; return false; } });
  for (await turnOfTheLoop(); !there && waits < 100; await turnOfTheLoop()) {
    waits++;
    press(ui);
  }
  ui.view.close();
  assert.ok(there);
  return waits;
}

test('one press on a new game leads to the first night, by button or key, from the first moment', async (t) => {
  holdTimers(t);
  assert.equal(await toFirstNight(({ button }) => button().click()), 1);
  assert.equal(await toFirstNight(() => key('Escape')), 1);
});

test('a held key does not skip, and the story still goes on sentence by sentence', async (t) => {
  holdTimers(t);
  const waits = await toFirstNight(({ root, answers }) => {
    key('Escape', { repeat: true });
    if (timers.size) { const [timer] = timers; timers.delete(timer); timer.f(); }
    else if (answers().length) key('Digit1');
    else if (root.querySelector('.ln')) root.querySelector('.story').click();
  });
  assert.ok(waits > 20, `${waits} steps`);
});

test('old saves still load and go on to the end', () => {
  assert.equal(GAME.saveKey, 'ashen-night-save-v2');
  const saves = JSON.parse(fs.readFileSync(new URL('./fixtures/saves-v6.json', import.meta.url), 'utf8'));
  assert.equal(saves.length, 10);
  for (const { storyState, pendingMission } of saves) {
    const story = createStory(json);
    story.load(storyState);
    if (pendingMission) applyMissionResult(pendingMission, story, RESULTS.good);
    const { missions, variables: end } = read([], RESULTS.good, story.save());
    assert.deepEqual(missions, [1, 2, 3, 4, 5, 6, 7].slice(7 - missions.length));
    assert.ok(end.final && end.defended && end.drone && end.bridge);
  }
});
