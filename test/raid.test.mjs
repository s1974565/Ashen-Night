// The air-raid sirens (src/audio/raid.ts): when they sound, and what silences them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AudioStandIn } from './lib/headless/audio.mjs';
import { createAudio } from '../src/audio/index.ts';
import { SOUND } from '../src/config/index.ts';
import { createWorld } from '../src/sim/world.ts';

async function listen(night) {
  const context = new AudioStandIn();
  await context.resume();
  const audio = createAudio({ context }), world = createWorld(night, { seed: 3 }), { player: p } = world, ear = { x: p.x, y: p.y, yaw: 0 }, heard = [];
  audio.resume();
  audio.update(world, ear, 1 / 60);
  const { E } = audio.debug, make = E.voice;
  E.voice = (spec) => { const v = make(spec); if (v && spec.bus === 'alarm') heard.push(v); return v; };
  return { audio, heard, play: (ev) => { heard.length = 0; audio.play({ x: 0, y: 0, ...ev }, ear); return heard.length; } };
}

test('the sirens call the mass on the first night and the first hole in the wall, and nothing on other nights', async () => {
  const first = await listen(1), third = await listen(3), all = SOUND.raid.from.length;
  assert.equal(first.play({ type: 'surge' }), all);
  assert.equal(first.play({ type: 'wallBreaks', n: 1, aim: 0 }), all);
  assert.equal(first.play({ type: 'wallBreaks', n: 2, aim: 0 }), 0);
  assert.equal(first.play({ type: 'onHorizon', enemy: 'colossus', n: 1, as: 'herd' }), 0);
  assert.equal(third.play({ type: 'surge' }), 0);
  for (const { audio } of [first, third]) audio.dispose();
});

test('on the last night they sound once, for the herd of giants, and never under the song', async () => {
  const { audio, heard, play } = await listen(7), giants = (as) => ({ type: 'onHorizon', enemy: 'colossus', n: 2, as });
  assert.equal(play(giants('van')), 0);
  assert.equal(play(giants('herd')), SOUND.raid.from.length);
  const going = [...heard];
  play({ type: 'lullaby', t: 1, hush: 1, song: 25, seconds: 30 });
  assert.ok(going.every((v) => v.dead));
  assert.equal(play(giants('herd')), 0);
  audio.dispose();
});
