// The volumes of the settings: what is under which fader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AudioStandIn } from './lib/headless/audio.mjs';
import { createAudio } from '../src/audio/index.ts';
import { SOUND } from '../src/config/index.ts';

test('weapons, strikes and the other effects each have their own fader', async () => {
  const context = new AudioStandIn();
  await context.resume();
  context.tick(1);
  const audio = createAudio({ context }), at = { x: 200, y: 50 }, heard = [];
  audio.resume();
  const { E } = audio.debug;
  for (const k of ['voice', 'stream']) { const make = E[k]; E[k] = (spec) => { heard.push(spec.bus ?? 'sfx'); return make(spec); }; }
  /** The buses an event sounds on, but for the helmet's own. */
  const busesOf = (ev) => {
    heard.length = 0;
    audio.play({ ...at, ...ev }, { x: 0, y: 0, yaw: 0 });
    context.tick(2);
    return [...new Set(heard)].filter((bus) => bus !== 'ui');
  };
  const blast = (source, owner) => busesOf({ type: 'explosion', radius: 125, big: true, source, owner });
  assert.deepEqual(busesOf({ type: 'shot', mode: 'mech', gun: 'scatter', side: 1 }), ['cannon']);
  assert.deepEqual(busesOf({ type: 'rocketSalvo' }), ['weapons']);
  assert.deepEqual(blast('rocket', 'player'), ['weapons']);
  for (const type of ['throw', 'strafe', 'rail', 'pod']) assert.deepEqual(busesOf({ type }), ['strikes'], type);
  assert.deepEqual(blast('barrage', 'strike'), ['strikes']);
  assert.deepEqual([blast('fleet', 'strike'), blast('fleetRail', 'strike')], [['siege'], ['strikes']]);
  assert.deepEqual(blast('rocket', 'ally'), ['sfx']);
  assert.deepEqual(blast('bomber', 'environment'), ['sfx']);
  assert.deepEqual(busesOf({ type: 'footstep', mode: 'mech' }), ['sfx']);

  audio.setVolume({ weapons: 0.5, strikes: 0 });
  context.tick(1);
  assert.deepEqual(['weapons', 'strikes', 'sfx'].map((bus) => E.buses[bus].gain.value), [0.5, 0, SOUND.volume.sfx]);
  heard.length = 0;
  audio.trial('weapons');
  assert.equal(E.buses.trial.gain.value, 0.5);
  audio.trial('strikes');
  context.tick(1);
  assert.equal(E.buses.trial.gain.value, 0);
  assert.deepEqual([...new Set(heard)], ['trial']);
  audio.dispose();
});

test('a sound whose place is no number is not heard, told once, and nothing throws', async (t) => {
  const context = new AudioStandIn(), told = t.mock.method(console, 'error', () => {});
  await context.resume();
  context.tick(1);
  const audio = createAudio({ context });
  audio.resume();
  for (let i = 0; i < 3; i++) {
    audio.play({ type: 'hit', x: NaN, y: NaN, owner: 'player', enemy: 'colossus' }, { x: 0, y: 0, yaw: 0 });
    context.tick(1);
  }
  assert.equal(told.mock.callCount(), 1);
});
