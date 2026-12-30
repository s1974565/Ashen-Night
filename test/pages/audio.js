// Dev harness: renders the sound bank, single events, scenes and gunfights offline and measures them (test/pages/audio/).
// Bundled by test/dev-audio.mjs and run in headless Chromium. Not shipped.
import { createAudio } from '../../src/audio/index.ts';
import { SAMPLES } from '../../src/audio/samples.ts';
import { makeSampleMap } from '../fixtures/sample-map.js';
import { finalizeMap } from '../../src/sim/terrain.ts';
import { SR } from './audio/analysis.js';
import { bankReport, eventReport } from './audio/events.js';
import { sceneReport } from './audio/scenes.js';
import { gunReport } from './audio/guns.js';
import { fakeWorld } from './audio/stage.js';

Object.assign(window, { bankReport, eventReport, sceneReport, gunReport });

/** The real interface still works the way main.js uses it (play before resume, volumes, music). */
window.apiCheck = async () => {
  const ctx = new OfflineAudioContext(2, SR * 2, SR);
  const a = createAudio({ context: ctx });
  a.setVolume({ master: 0.5, music: 0.2, sfx: 0.9, ambience: 0.3, reduceShake: true, fov: 80 });
  a.play({ type: 'ui' });
  a.startMusic('story');
  a.stopMusic();
  a.startMusic('combat');
  return { volume: a.volume, voices: a.debug.voices };
};

/** Real-time run (a live AudioContext, idle warm-up, intervals): a few seconds of a fight driven by timers. */
window.liveCheck = async () => {
  const map = makeSampleMap();
  try { finalizeMap(map); } catch { /* occlusion off */ }
  const audio = createAudio();
  audio.resume();
  audio.startMusic('combat');
  const world = fakeWorld(map);
  for (let i = 0; i < 120; i++) world.enemies.push({ type: 'mite', x: world.player.x + 300 + i, y: world.player.y + (i % 9) * 30 });
  const t0 = performance.now();
  let frames = 0, maxVoices = 0, worst = 0, first = 0, d0 = 0;
  await new Promise((done) => {
    const tick = () => {
      const s = performance.now();
      const l = { x: world.player.x, y: world.player.y, yaw: frames * 0.01 };
      if (frames % 2 === 0) audio.play({ type: 'shot', mode: 'mech', side: 1 }, l);
      if (frames % 40 === 0) audio.play({ type: 'explosion', x: world.player.x + 200, y: world.player.y, radius: 120, big: true }, l);
      if (frames % 3 === 0) audio.play({ type: 'kill', x: world.player.x + 300, y: world.player.y, enemy: 'mite', radius: 13 }, l);
      audio.update(world, l, 1 / 60);
      if (frames === 0) first = performance.now() - s;
      else if (d0 && d0 === audio.debug.bank.size) worst = Math.max(worst, performance.now() - s); // after the warm-up finished
      d0 = audio.debug.bank.size === Object.keys(SAMPLES).length ? audio.debug.bank.size : 0;
      maxVoices = Math.max(maxVoices, audio.debug.voices);
      if (++frames < 300) setTimeout(tick, 16); else done();
    };
    tick();
  });
  const d = audio.debug;
  const res = { frames, ms: Math.round(performance.now() - t0), state: d.ac.state, time: +d.ac.currentTime.toFixed(2), maxVoices, firstFrameMs: +first.toFixed(0), worstWarmFrameMs: +worst.toFixed(1), samplesReady: d.bank.size, env: d.space.env };
  audio.dispose();
  return res;
};
