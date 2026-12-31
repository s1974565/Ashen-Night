import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { NIGHT_ORDER } from '../src/config/index.ts';
import { applyMissionResult } from '../src/story/consequences.ts';
import { resumeStory } from '../src/story/resume.ts';
import { createStory } from '../src/story/story.ts';

const ink = fs.readFileSync(new URL('../src/text/ko/story.ink', import.meta.url), 'utf8'), json = new Compiler(ink).Compile().ToJson();
const VARIABLES = [...ink.matchAll(/^VAR (\w+)/gm)].map((m) => m[1]);
const result = { won: true, structureAlive: true, trucksSaved: 6, trucksTotal: 6 };

const variables = (story) => Object.fromEntries(VARIABLES.map((name) => [name, story.get(name)]));

function read(story) {
  for (let step = story.next(); step.kind !== 'end'; step = story.next()) {
    if (step.kind === 'choices') {
      const usual = step.choices.find((choice) => choice.tags.default);
      story.choose((usual ?? step.choices[0]).index);
    } else if (step.tags.mission) return +step.tags.mission;
  }
  return null;
}

test('a save with the same text is loaded as it is', () => {
  const story = createStory(json), again = createStory(json);
  read(story);
  resumeStory(again, { print: 5, storyState: story.save(), pendingMission: 1 }, 5);
  assert.equal(again.save(), story.save());
});

test('after story edits, pending and completed missions resume in order with decisions intact', () => {
  const unread = createStory(json);
  resumeStory(unread, { print: 1, storyState: createStory(json).save(), pendingMission: null }, 2);
  assert.equal(read(unread), NIGHT_ORDER[0]);
  const story = createStory(json);
  for (let step = story.next(); step.kind !== 'end'; step = story.next()) {
    if (step.kind === 'choices') { story.choose(step.choices.at(-1).index); continue; }
    if (!step.tags.mission) continue;
    const id = +step.tags.mission;
    for (const pendingMission of [id, null]) {
      if (!pendingMission) applyMissionResult(id, story, result);
      const again = createStory(json), kept = JSON.parse(story.save());
      Object.assign(kept.variablesState, { echo: '^hidden', final: '^burn' }); // of choices that the story does not have
      const campaign = { print: 1, storyState: JSON.stringify(kept), pendingMission, unlocked: [], loadout: [] };
      resumeStory(again, campaign, 2);
      assert.equal(campaign.pendingMission, pendingMission);
      assert.deepEqual(variables(again), variables(story));
      if (pendingMission) applyMissionResult(id, again, result);
      assert.equal(read(again), NIGHT_ORDER[NIGHT_ORDER.indexOf(id) + 1] ?? null);
      assert.equal(campaign.unlocked.includes('sunlance'), NIGHT_ORDER.indexOf(id) >= NIGHT_ORDER.indexOf(4));
    }
  }
});
