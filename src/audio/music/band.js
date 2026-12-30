// Who plays: notes and hits on the sampled instruments, the layers of every beat, and the stingers.
import { mtof } from './instruments.js';

const RATE = { pluck: 220, string: 220, horn: 110, bell: 880, felt: 220 }; // Hz the pitched instruments are rendered at
const ARP = [0, 1, 2, 1];

/**
 * m, the score that is on: {kind, pad, I (intensity), target, heat, boss, ...} (music.js).
 * @param {{E: object, M: object}} ctx engine and SOUND.music
 */
export function createBand({ E, M }) {
  const note = (bus, name, at, midi, gain, dur) => {
    const v = { out: bus, srcs: [], end: 0 };
    const fadeOut = dur ? Math.min(0.2, dur * 0.4) : undefined;
    return E.sample(v, name, at, { rate: mtof(midi) / RATE[name], gain, vary: 0.002, dur, fadeOut });
  };
  const hit = (bus, name, at, gain, rate = 1) => E.sample({ out: bus, srcs: [], end: 0 }, name, at, { gain, rate, vary: 0.01 });
  const bell = (b, t, gain) => note(b, 'bell', t, M.bells[Math.floor(Math.random() * M.bells.length)], gain);

  /** The layers of a fight that the intensity has switched on, on sixteenth `s` of `bar`; change: a new chord begins. */
  function layers(m, t, s, bar, six, chord, change) {
    const { I, boss } = m, { bus: b } = m.pad, L = M.layers, G = M.gain;
    if (I > L.pulse && (s % 2 === 0 || I > L.hats)) {
      const arp = chord[1 + ARP[Math.floor(s / 2) % 4]] - 12;
      note(b, 'pluck', t, arp, G.pluck * (0.5 + 0.5 * I) * (s % 4 === 0 ? 1 : 0.7));
    }
    const taikoHit = s === 0 || s === 8 || (boss && (s === 4 || s === 12)) || (I > L.drive && (s === 6 || s === 14));
    if (I > L.taiko && taikoHit) {
      hit(b, 'taiko', t, G.taiko * (0.6 + 0.4 * I) * (s === 0 ? 1 : 0.8));
      if (s === 0) hit(b, 'kick', t, G.kick * I);
    }
    if (I > L.hats && s % 2 === 1) hit(b, 'hat', t + (s % 4 === 3 ? six * M.swing : 0), G.hat * I * (0.6 + 0.4 * Math.random()));
    if (I > L.fills && bar % 4 === 3 && s >= 12) hit(b, 'taiko', t, G.taiko * 0.7 * I, 1.2 + (s - 12) * 0.08);
    if (I > L.snare && (s === 4 || s === 12)) hit(b, 'snare', t, G.snare * I);
    if (I > L.strings && s % 2 === 0) note(b, 'string', t, chord[0] + (s % 8 === 4 ? 7 : 0), G.string * I, six * 1.8);
    if (I > L.horns && change) note(b, 'horn', t, chord[0] + 12, G.horn * I);
    if (I > L.horns && s === 0 && bar % 2 === 0) hit(b, 'anvil', t, G.anvil * I, boss ? 0.8 : 1);
    if (boss && change && bar % 8 === 0) hit(b, 'gong', t, G.gong);
  }

  /** One sixteenth of the quiet piece that follows a battle (SOUND.music.after). */
  function quiet(m, t, step, six) {
    const { bars, gain: G, left } = M.after, s = step % 16, bar = Math.floor(step / 16), { chord, tune } = bars[bar % bars.length], b = m.pad.bus;
    const late = () => t + Math.random() * 0.018, alone = Math.floor(bar / bars.length) % 2 === 1; // nobody plays like a clock
    if (s === 0) {
      m.pad.setChord(chord, t);
      note(b, 'string', t, chord[0], G.string, six * 15);
      note(b, 'string', t + six * 0.5, chord[2] - 12, G.string * 0.7, six * 14);
      if (alone && bar % 2 === 1) bell(b, t + six * 8, G.bell);
    }
    const hand = left.indexOf(s);
    if (hand >= 0) note(b, 'felt', late(), [chord[0], chord[0] + 7, chord[1] - 12, chord[2] - 12][hand], G.left * (hand ? 0.75 : 1));
    if (!alone) for (const [at, midi, k] of tune) if (at === s) note(b, 'felt', late(), midi, G.felt * k);
  }

  /** One sixteenth, `six` s long: chord changes, bells in the calm, then the layers. */
  function beat(m, t, step, six) {
    if (m.kind === 'after') { quiet(m, t, step, six); return; }
    const s = step % 16, bar = Math.floor(step / 16), b = m.pad.bus;
    const prog = m.boss ? M.bossChords : M.chords;
    const chord = prog[Math.floor(bar / M.barsPerChord) % prog.length];
    const change = s === 0 && bar % M.barsPerChord === 0;
    if (change) m.pad.setChord(chord, t);
    if (m.I < M.calm && s === 0 && bar % 2 === 0 && Math.random() < 0.75) {
      bell(b, t, M.gain.bell);
      if (Math.random() < 0.4) bell(b, t + six * 6, M.gain.bell * 0.6);
    }
    if (m.kind !== 'story') layers(m, t, s, bar, six, chord, change);
    else if (change && Math.random() < 0.6) note(b, 'string', t, chord[1] - 12, M.gain.string * 0.5, six * 16 * M.barsPerChord * 0.9);
  }

  /** n quickening, rising taiko beats within `secs`. */
  function drumRun(b, t, n, secs) {
    for (let i = 0; i < n; i++) hit(b, 'taiko', t + secs * (1 - (1 - i / n) ** 1.6), M.gain.taiko * (0.5 + i * 0.1), 1 + i * 0.03);
  }

  /** What each stinger plays into bus `b` at time `t`, and what it does to the score `m`. */
  const stings = {
    wave(m, b, t) {
      drumRun(b, t, 6, 0.5);
      hit(b, 'braam', t + 0.45, M.gain.braam * 0.5, 1.2);
      m.heat = Math.min(1, m.heat + M.heat.wave);
    },
    horde(m, b, t) {
      drumRun(b, t, 8, 0.8);
      hit(b, 'gong', t + 0.05, M.gain.gong);
      hit(b, 'braam', t + 0.9, M.gain.braam);
      m.heat = 1;
    },
    surge(m, b, t) { drumRun(b, t, 4, 0.4); }, // like a wave, but shorter and without the horn blast
    boss(m, b, t) {
      hit(b, 'braam', t, M.gain.braam);
      hit(b, 'gong', t + 0.05, M.gain.gong);
      m.boss = true;
      m.heat = 1;
    },
    won(m, b, t) {
      m.target = m.heat = 0;
      m.I = Math.min(m.I, M.calm); // the fight is over: drop the drums, let the chord ring
      m.boss = false;
      [62, 66, 69, 74].forEach((n, i) => note(b, 'bell', t + i * 0.14, n + 12, M.gain.bell * 1.4));
      [50, 57, 62, 66].forEach((n) => note(b, 'string', t, n, M.gain.string * 0.7, 2.8));
    },
    down(m, b, t) {
      hit(b, 'fallCluster', t, M.gain.cluster);
      hit(b, 'gong', t, M.gain.gong * 0.6, 0.7);
      m.heat = 0;
    },
  };

  return { beat, sting: (m, kind, t) => stings[kind]?.(m, m.pad.bus, t) };
}
