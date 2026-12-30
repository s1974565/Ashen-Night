// The recording of the last night (audio/song.js) is there when it is sung, whatever was heard of the night before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AudioStandIn } from './lib/headless/audio.mjs';
import { createAudio } from '../src/audio/index.js';
import { LULLABY, SOUND } from '../src/config/index.js';
import { callFleet } from '../src/sim/fleet.js';
import { createWorld } from '../src/sim/world.js';

const SUNG = { type: 'lullaby', x: -3700, y: -8700, place: 'ship', t: LULLABY.lead, hush: LULLABY.hush, song: LULLABY.song, seconds: LULLABY.hush + LULLABY.song + LULLABY.dazed };
const HERE = { x: 0, y: 0, yaw: 0 }, FIRST = LULLABY.lead + LULLABY.hush;

/** Sound that has just been opened, with a recording: the sources that play it, as [s until it starts, s of it left out]. */
async function opened() {
  const context = new AudioStandIn(), sung = [], make = context.createBufferSource.bind(context), recording = context.createBuffer(2, 48000 * Math.ceil(LULLABY.song), 48000);
  context.decodeAudioData = async () => recording;
  context.createBufferSource = () => {
    const source = make(), start = source.start.bind(source);
    source.start = (at, offset = 0, ...rest) => { if (source.buffer === recording) sung.push([at - context.currentTime, offset]); return start(at, offset, ...rest); };
    return source;
  };
  const audio = createAudio({ context, song: 'AAAA' });
  await context.resume();
  context.tick(1);
  return { context, audio, sung, unpacked: () => new Promise((done) => setTimeout(done, 5)) };
}

test('Echo is heard although nothing before the song has had the recording unpacked', async () => {
  const { audio, sung, unpacked } = await opened();
  audio.play(SUNG, HERE);
  assert.deepEqual(sung, []);
  await unpacked();
  assert.equal(sung.length, 1);
  assert.ok(Math.abs(sung[0][0] - FIRST) < 0.01 && sung[0][1] === 0, `${sung[0]}`);
});

test('a recording that is unpacked too late comes in where the song has got to by then', async () => {
  const { context, audio, sung, unpacked } = await opened();
  audio.play(SUNG, HERE);
  context.tick(FIRST + 5);
  await unpacked();
  assert.ok(Math.abs(sung[0][0]) < 0.01 && Math.abs(sung[0][1] - 5) < 0.01, `${sung[0]}`);
});

/** The share that is left of the battle: that of the ticks of the helmet, which go the same way. */
function share(audio) {
  audio.resume();
  const { gain } = audio.debug.E.buses.ui, home = gain.value;
  return () => gain.value / home;
}

test('the whole battle drops as the song begins, comes back little by little while it is sung, and in full after its last note', async () => {
  const { context, audio } = await opened(), { left: [least, most] } = SOUND.song, left = share(audio), heard = [];
  audio.play(SUNG, HERE);
  for (let t = 0; t < FIRST + LULLABY.song; t++) {
    heard.push(left());
    context.tick(1);
  }
  assert.equal(heard[0], 1, 'not before the sound sets out');
  const sung = heard.slice(Math.ceil(FIRST));
  assert.ok(sung[0] < least * 1.2 && sung.every((v, i) => !i || v >= sung[i - 1]) && Math.abs(sung.at(-1) - most) < 0.02, sung.join());
  context.tick(LULLABY.dazed + 0.1);
  assert.equal(left(), 1);
});

test('after a pause in the middle of the song it goes on, and the battle is as low as it was', async () => {
  const { context, audio, sung } = await opened(), left = share(audio), world = createWorld(7, { seed: 3 });
  audio.update(world, HERE, 1 / 60);
  audio.play({ type: 'plea', place: 'ship' }, HERE);
  await new Promise((done) => setTimeout(done, 5));
  audio.play(SUNG, HERE);
  for (let t = 0; t < FIRST + 5; t++) { audio.update(world, HERE, 1 / 60); context.tick(1); }
  audio.update(world, HERE, 1 / 60);
  const before = left();
  for (let t = 0; t < 40; t++) { audio.hold(); context.tick(1); }
  audio.hold();
  audio.update(world, HERE, 1 / 60);
  context.tick(0.1);
  assert.ok(before < 0.2 && Math.abs(left() - before) < 0.03, `${before} ${left()}`);
  assert.equal(sung.length, 2);
  assert.ok(sung[1][1] > 5 && sung[1][1] < 6, `${sung[1]}`);
  audio.dispose();
  context.tick(0.1);
  assert.equal(left(), 1, 'nor does the next world inherit it');
});

test('only the first round of the ark takes the hearing', async () => {
  const { context, audio } = await opened(), world = createWorld(7, { seed: 3 }), blow = { type: 'explosion', source: 'ark', owner: 'strike', x: 0, y: -4000, radius: 850, big: true };
  audio.resume();
  let deaf = 0;
  audio.debug.E.deafen = () => deaf++;
  callFleet(world);
  for (let i = 0; i < 2; i++) {
    audio.update(world, HERE, 1 / 60);
    audio.play(blow, HERE);
    assert.equal(deaf, 1);
    context.tick(20);
  }
  audio.dispose();
});
