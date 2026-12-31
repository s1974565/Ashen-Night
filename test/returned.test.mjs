// Who lives through the breakthrough of the sixth night fights again on the last one (sim/director/returned.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { applyMissionResult, missionModsFromStory } from '../src/story/consequences.ts';
import { createStory } from '../src/story/story.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { missionResult } from '../src/sim/director.ts';
import { createWorld } from '../src/sim/world.ts';

const json = new Compiler(fs.readFileSync(new URL('../src/text/ko/story.ink', import.meta.url), 'utf8')).Compile().ToJson();

test('those that stand as the sixth night is won are counted by kind, kept in the story, and the last night begins with them', () => {
  const w = createWorld(6, { seed: 3 });
  w.allies.length = 0;
  for (const type of ['trooper', 'trooper', 'trooper', 'launcher', 'walker', 'tank']) spawnAlly(w, type, w.player.x, w.player.y, { mode: 'push' });
  w.allies[0].dead = true;
  const { machinesLeft } = missionResult(w), story = createStory(json);
  assert.deepEqual(machinesLeft, { tank: 1, walker: 1, launcher: 1, trooper: 2 });
  applyMissionResult(6, story, { won: true, machinesLeft });
  const again = createStory(json);
  again.load(story.save());
  assert.deepEqual(missionModsFromStory(7, again).returned, machinesLeft);
  assert.equal(again.get('came_back'), 5);
  applyMissionResult(6, again, { won: true, machinesLeft: { tank: 0 } });
  assert.equal(again.get('came_back'), 0);
});
