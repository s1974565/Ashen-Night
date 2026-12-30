// Inside the helmet: menu clicks, strike-code entry (rising beeps per arrow, the motif of the strike's job, fail buzz), squad and
// convoy notifications, the boss klaxon. Routed to the UI bus: never muffled, never reverberated.
import { addBurst, addModes, Biquad, ad } from './dsp.js';
import { mono } from './synth.js';
import { motifOf } from './motifs.js';
import { TAU } from '../core/math.js';

/** Generated samples for this module. */
export const UI_SAMPLES = {
  uiClick: mono(0.06, 1, (d, sr, rnd) => {
    addModes(d, sr, 0, [[1900, 0.008, 0.6], [3800, 0.004, 0.25]]);
    addBurst(d, sr, 0, { type: 'hp', f: 5000, attack: 0.0002, decay: 0.0015, gain: 0.4, gen: rnd });
  }),
  uiHover: mono(0.03, 1, (d, sr) => addModes(d, sr, 0, [[2600, 0.004, 0.4]])),
  uiChoice: mono(0.9, 1, (d, sr) => addModes(d, sr, 0, [[392, 0.35, 0.4], [784, 0.2, 0.15], [1176, 0.1, 0.06]])),
  // the strike-code input tone (pitched per arrow by playbackRate; base 880 Hz)
  codeBeep: mono(0.1, 1, (d, sr) => {
    const bp = new Biquad(sr).set('bp', 1800, 0.7);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      d[i] = (bp.run(Math.sign(Math.sin(TAU * 880 * t))) * 0.6 + Math.sin(TAU * 880 * t) * 0.4) * ad(t, 0.002, 0.03);
    }
    addModes(d, sr, 0, [[4000, 0.003, 0.3]]);
  }),
  codeOk: mono(0.6, 1, (d, sr) => {
    addModes(d, sr, 0, [[988, 0.08, 0.5], [1976, 0.05, 0.15]]);
    addModes(d, sr, 0.07, [[1318, 0.22, 0.5], [2637, 0.12, 0.15]]);
  }),
  codeFail: mono(0.3, 1, (d, sr) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, f = 220 * (1 - 0.3 * t / 0.3);
      d[i] = (((t * f) % 1) * 2 - 1) * ad(t, 0.004, 0.08);
    }
  }),
  notify: mono(0.5, 1, (d, sr) => {
    addModes(d, sr, 0, [[1320, 0.05, 0.4]]);
    addModes(d, sr, 0.09, [[1760, 0.08, 0.4]]);
  }),
  klaxon: mono(1.8, 1, (d, sr) => {
    const bp = new Biquad(sr).set('bp', 700, 1);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, on = (t % 0.6) < 0.45 ? 1 : 0, f = 330 + 110 * Math.min(1, (t % 0.6) / 0.1);
      ph = (ph + f / sr) % 1;
      d[i] = bp.run(ph * 2 - 1) * on * Math.min(1, t * 20);
    }
  }),
};

const DIR_STEP = { U: 0, R: -2, D: -5, L: -3 }; // semitones from the base beep

/**
 * @param {{E: object, S: object, music: object}} ctx
 */
export function createUi({ E, S, music }) {
  const U = S.ui;
  const play = (name, o = {}, len = 0.6) => {
    const v = E.voice({ bus: 'ui', prio: 5, len });
    if (v) E.sample(v, name, v.t + (o.delay || 0), { vary: 0, ...o });
    return v;
  };

  const won = () => {
    play('codeOk', { gain: U.won, rate: 0.75 });
    play('uiChoice', { gain: U.won, rate: 1.5, delay: 0.15 }, 1.2);
    music.sting('won');
  };

  return {
    on: {
      ui: () => play('uiClick', { gain: U.click }),
      hover: () => play('uiHover', { gain: U.hover }),
      choice: () => play('uiChoice', { gain: U.choice }, 1),
      codeKey: (ev) => play('codeBeep', { gain: U.code, rate: 2 ** ((DIR_STEP[ev.dir] + (ev.step || 0) * 1) / 12) }),
      codeOk: (ev) => play(motifOf(ev.id), { gain: U.code }, 1),
      codeFail: () => play('codeFail', { gain: U.code * 0.8 }),
      strikeDenied: () => { play('codeFail', { gain: U.code }); play('codeFail', { gain: U.code, rate: 0.72, delay: 0.24 }); },
      strikeAsk: () => { play('notify', { gain: U.notify, rate: 0.8 }); play('notify', { gain: U.notify, rate: 0.8, delay: 0.3 }); },
      codeCancel: () => play('codeBeep', { gain: U.code * 0.5, rate: 0.7 }),
      allySpawn: () => play('notify', { gain: U.notify, rate: 1.2 }),
      truck: () => play('notify', { gain: U.notify }),
      truckSafe: () => play('codeOk', { gain: U.notify, rate: 0.8 }),
      truckLost: () => play('codeFail', { gain: U.notify, rate: 0.7 }),
      reinforce: () => play('notify', { gain: U.notify, rate: 0.9 }),
      wave: (ev) => { if (ev.n) play('klaxon', { gain: U.klaxon * 0.5, dur: 0.6, fadeOut: 0.1 }, 0.8); },
      surge({ n }) { // without a number it is the mass of the first night, for which the sirens go (raid.js)
        if (n) play('klaxon', { ...U.surge, fadeOut: 0.12 });
        music.sting('surge');
      },
      assault(ev) {
        if (ev.phase !== 'warn') return;
        play('klaxon', { gain: U.klaxon }, 2);
        if (ev.horde) play('klaxon', { gain: U.klaxon, delay: 2 }, 4);
        music.sting(ev.horde ? 'horde' : 'wave');
      },
      fleetArrive: () => music.sting('won'),
      bossArrive: () => { play('klaxon', { gain: U.klaxon }, 2); music.sting('boss'); },
      nightWon: () => won(),
      missionWon: (ev) => { if (!ev.lifted) won(); }, // the night was won before the way home
      pilotDown: () => music.sting('down'),
    },
  };
}
