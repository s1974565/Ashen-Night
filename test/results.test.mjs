// The results of the story that can be picked for a night from the menu (src/story/results.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noteChoices, wasChosen } from '../src/core/campaign/unlocks.ts';
import { createResults } from '../src/story/results.ts';

test('replay choices unlock permanently when made in the story', () => {
  const complex = { defended: 'generator' }, station = { defended: 'clinic' };
  const locked = (facts, chosen) => createResults(2, facts, true, (choice) => chosen.includes(choice)).rows
    .flatMap(({ options }) => options.filter((o) => o.locked).map((o) => o.name));
  assert.deepEqual(locked(complex, ['generator']), ['clinic']);
  assert.deepEqual(locked(station, ['clinic', 'generator']), []);
  assert.deepEqual(locked(complex, []), ['clinic'], 'what it starts with is open without a story too');
  const known = () => ['clinic', 'generator'].filter(wasChosen);
  noteChoices(station);
  assert.deepEqual(known(), ['clinic']);
  noteChoices(complex);
  assert.deepEqual(known(), ['clinic', 'generator']);
});
