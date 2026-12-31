import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { damageSentry } from '../src/sim/combat.ts';
import { missionResult } from '../src/sim/director.ts';
import { wearWall } from '../src/sim/director/wallwear.ts';
import { createWorld } from '../src/sim/world.ts';
import { applyMissionResult, missionModsFromStory } from '../src/story/consequences.ts';
import { createStory } from '../src/story/story.ts';
import { watch } from './lib/battle.mjs';

test('lost guns return patched at their original posts on the last night', () => {
  const first = createWorld(1, { seed: 7 });
  const gun = first.sentries.find(s => s.kind === 'siege' && s.post);
  damageSentry(first, gun, 1e6);
  watch(first, 0.1);
  const { gunsLost } = missionResult(first);
  assert.deepEqual(gunsLost, [gun.post]);

  const last = createWorld(7, { seed: 7, mods: { gunsLost } }).sentries.filter((s) => s.kind === 'siege');
  assert.deepEqual(last.filter((s) => s.patched).map((s) => s.post), [gun.post]);
});

test('saving and reloading preserves the first night’s gun losses, including an empty list', () => {
  const ink = fs.readFileSync(new URL('../src/text/ko/story.ink', import.meta.url), 'utf8');
  const json = new Compiler(ink).Compile().ToJson();
  for (const gunsLost of [['great:0:2', 'small:0:2:1'], []]) {
    const story = createStory(json), restored = createStory(json);
    applyMissionResult(1, story, { won: true, time: 282, structures: [], bonus: null, gunsLost });
    restored.load(story.save());
    assert.deepEqual(missionModsFromStory(7, restored).gunsLost, gunsLost);
  }
});

test('a gun goes down with the wall it stands on', () => {
  const w = createWorld(1, { seed: 7 }), p = w.rampart.pieces.find(o => o.guns.length), ends = [];
  wearWall(w, p, 1, p.x, p.y, 'ram');
  watch(w, 0.2, (ev) => { if (ev.type === 'sentryEnd') ends.push(ev.cause); });
  assert.ok(ends.length && ends.every((c) => c === 'felled'));
});
