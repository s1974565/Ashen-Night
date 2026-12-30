// What is heard of the canyon under the ash (sim/director/signals.js, nests.js): the open wave that the calls for help come in on, hiss and crackle that grow toward the house they come from; and
// scutes that crack off.
import { TAU, clamp, lerp, smoothstep } from '../core/math.js';
import { addBurst, addGrains, addModes, Biquad, brownGen, wander } from './dsp.js';
import { placedVoices, playScore } from './playback.js';
import { LOW, mono } from './synth.js';

export const SIGNAL_SAMPLES = {
  // the open wave a call comes in on: hiss that swells and sinks, crackle, a carrier that whistles a little off its pitch
  signalWave: mono(3.2, 3, (d, sr, rnd) => {
    const hiss = new Biquad(sr).set('bp', 1900, 0.6), swell = wander(rnd, sr, 2.2), off = wander(rnd, sr, 0.9);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      ph += (640 + 260 * off()) / sr;
      d[i] = (hiss.run(rnd()) * (0.35 + 0.65 * swell()) + Math.sin(TAU * ph) * 0.035 * swell()) * smoothstep(0, 0.08, t) * (1 - smoothstep(2.6, 3.15, t));
    }
    addGrains(d, sr, rnd, 60, 0, 3, 1, () => ({ type: 'bp', f: rnd.range(900, 3200), q: 1.6, attack: 0.0004, decay: rnd.range(0.002, 0.014), gain: rnd.range(0.1, 0.7) }));
  }, { ...LOW, fadeOut: 0.1 }),
  // and what never quite leaves the radio until who calls is found
  signalHiss: { ...LOW, seconds: 4, loop: 0.3, make([d], sr, rnd) {
    const hiss = new Biquad(sr).set('bp', 1500, 0.5), swell = wander(rnd, sr, 0.8);
    for (let i = 0; i < d.length; i++) d[i] = hiss.run(rnd()) * (0.4 + 0.6 * swell());
    addGrains(d, sr, rnd, 46, 0, 3.95, 1, () => ({ type: 'bp', f: rnd.range(700, 2800), q: 1.8, attack: 0.0004, decay: rnd.range(0.002, 0.02), gain: rnd.range(0.15, 0.8) }));
  } },
  // it is over: a crack, and then nothing
  signalCut: mono(1.4, 1, (d, sr, rnd) => {
    addBurst(d, sr, 0.01, { type: 'bp', f: 1900, f2: 700, attack: 0.001, decay: 0.05, gain: 1, gen: rnd });
    addGrains(d, sr, rnd, 40, 0, 0.7, 1.8, (u) => ({ type: 'bp', f: rnd.range(700, 2600), q: 2, attack: 0.0006, decay: rnd.range(0.004, 0.02), gain: 0.5 * (1 - u) }));
  }, LOW),
  // chitin as thick as a wall splits
  scuteCrack: mono(1.6, 3, (d, sr, rnd) => {
    addBurst(d, sr, 0.01, { type: 'lp', f: 2600, f2: 260, attack: 0.001, decay: 0.1, gain: 1.5, gen: rnd, drive: 1.5 });
    addModes(d, sr, 0.01, [[rnd.range(150, 190), 0.16, 0.8], [rnd.range(360, 440), 0.08, 0.5], [rnd.range(820, 980), 0.03, 0.3]]);
    addGrains(d, sr, rnd, 34, 0.04, 1.3, 1.8, (u) => ({ type: 'bp', f: rnd.range(500, 2400), q: 2, attack: 0.0006, decay: rnd.range(0.006, 0.02), gain: 0.55 * (1 - u) }));
  }, LOW),
};

/**
 * There are no voices yet: the words stand in the radio lines. Whoever records them plays them in `signal` (ev.voice: whose, ev.clear: 0 far to 1 close by) and `ashVoice`, over
 * the wave.
 * @param {{E: object, S: object}} ctx engine and SOUND
 */
export function createSignals({ E, S }) {
  const C = S.signals, at = placedVoices(E, S, { er: 0.6, wet: 1.6, occlusion: false });
  const radio = (score, how) => playScore(E, E.voice({ prio: 7, len: 4, er: 0.2 }), score, { vary: 0.03, ...how });
  let hiss = null;
  const hush = () => { E.stopLoop(hiss, 0.05); hiss = null; };
  return {
    /** The hiss under everything grows toward the house. */
    update({ signal: s, player: p, opening }) {
      if (opening || !s || s.foundAt !== null) { if (hiss) hush(); return; }
      if (!E.alive(hiss)) hiss = E.loop('signalHiss', { prio: 5, level: 0 });
      const k = clamp(1 - Math.hypot(p.x - s.house.x, p.y - s.house.y) / C.hiss.reach, 0, 1);
      hiss?.v.spat.gain.setTargetAtTime(C.hiss.level * k ** C.hiss.bend, E.ac.currentTime, 0.3);
    },
    on: {
      signal: (ev) => radio([['signalWave', 0, lerp(...C.wave, ev.clear)]]),
      signalFound: () => radio([['signalCut', 0, C.cut]]),
      ashVoice: () => radio([['signalWave', 0, C.first]]),
      scuteOff: (ev) => playScore(E, at(ev.x, ev.y, 'large', 6, 3), C.scute),
    },
    clear: hush,
  };
}
