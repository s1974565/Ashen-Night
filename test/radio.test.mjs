import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/dom.js';
import { RADIO_RATE } from '../src/config/presentation/ui.ts';
import { T, TABLES } from '../src/text/index.ts';
import { RADIO_TIMES, SPEAKERS } from '../src/story/radio.ts';
import { createRadio } from '../src/ui/hud/radio.ts';
import { isTaught, teachAgain } from '../src/ui/taught.ts';

installDom();

test('a lesson is said once, whatever is played after it, until the settings bring it back', () => {
  teachAgain();
  const heard = (missionId) => {
    const radio = createRadio({ missionId, time: 0 });
    radio.once('allySpawn');
    return Boolean(radio.el.textContent);
  };
  assert.ok(heard(2));
  assert.ok(!heard(5), 'on another night');
  teachAgain();
  assert.ok(heard(2));
});

test('a lesson that was given up before it was said is not learnt', () => {
  teachAgain();
  const world = { missionId: 2, time: 0 }, radio = createRadio(world);
  radio.once('evacDone'); // the radio is taken
  radio.once('emp');
  assert.ok(!isTaught('emp'));
  world.time += RADIO_RATE.read.patience + 10;
  radio.update([]);
  assert.ok(!isTaught('emp'), 'it waited too long');
});

test('localized radio lines have valid speakers, matching roles and scheduled cues', () => {
  function speakers(node) {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node) && typeof node[1] === 'string' && node.length === 2) {
      const [speaker, words] = node;
      assert.ok(Object.hasOwn(SPEAKERS, speaker) && words.trim(), speaker);
      return speaker;
    }
    return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, speakers(value)]));
  }
  const expected = speakers(T.radio);
  for (const { radio } of Object.values(TABLES)) {
    assert.deepEqual(speakers(radio), expected);
    for (const [night, times] of Object.entries(RADIO_TIMES)) assert.equal(radio.timed[night].length, times.length, night);
  }
});
