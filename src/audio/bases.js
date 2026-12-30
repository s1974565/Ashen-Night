// What the swarm holds (sim/director/bases.js, furnaces.js): the roar of the furnaces and how one chokes out, the screen over a large
// base's core tearing open, the energy shield over it (struck, leaned on, bursting), a base that wakes, sends its own and falls, the
// heavier the larger it is. The screens of its gates are in gates.js.
import { addBurst, addGrains, addModes, addThump, ad, Biquad, brownGen, scatter, wander } from './dsp.js';
import { TAU, lerp } from '../core/math.js';
import { placedVoices, playScore } from './playback.js';
import { LOW, mono } from './synth.js';

/** Generated samples for this module. */
export const BASE_SAMPLES = {
  // a furnace burning: a deep draught through its chimney, flames that flutter in it, embers cracking
  furnaceRoar: { ...LOW, seconds: 5, loop: 0.4, peak: 0.85, make([d], sr, rnd) {
    const brown = brownGen(rnd), deep = new Biquad(sr).set('lp', 150, 0.8);
    const flames = new Biquad(sr).set('bp', 380, 0.7), air = new Biquad(sr).set('bp', 1100, 0.8);
    const draught = wander(rnd, sr, 1.6), flutter = wander(rnd, sr, 9);
    let pipe = 0;
    for (let i = 0; i < d.length; i++) {
      const w = rnd(), pull = 0.65 + 0.7 * draught(), lick = 0.5 + flutter();
      pipe += TAU * (54 + 3 * pull) / sr;
      d[i] = deep.run(brown()) * 0.8 * pull + flames.run(w) * 1.5 * pull * lick
        + air.run(w) * 0.4 * lick * lick + (Math.sin(pipe) + Math.sin(pipe * 2) * 0.45) * 0.1 * pull;
    }
    addGrains(d, sr, rnd, 80, 0, 5, 1, () => ({
      type: 'bp', f: rnd.range(900, 3600), q: 1.4, attack: 0.0003, decay: rnd.range(0.002, 0.007), gain: 0.08 + 0.55 * rnd.next01() ** 3,
    }));
  } },
  // it goes out: the fire gutters in ever weaker gulps while the pressure leaves it in a hiss that falls, then the iron ticks as it cools
  furnaceChoke: mono(3.6, 2, (d, sr, rnd) => {
    addThump(d, sr, 0, { f: 105, f2: 36, glide: 0.09, decay: 0.3, gain: 0.8, drive: 1.6 });
    for (let k = 0, t = 0; k < 7; k++, t += 0.13 + k * 0.055) {
      const left = 1 - k / 7.5;
      addBurst(d, sr, t, { type: 'lp', f: 900 * left + 160, f2: 130, attack: 0.02, decay: 0.05 + 0.03 * left, gain: 1.6 * left, gen: rnd, drive: 1.4 });
      addThump(d, sr, t, { f: 90, f2: 48, glide: 0.04, attack: 0.012, decay: 0.07, gain: 0.45 * left });
    }
    const steam = new Biquad(sr), draught = wander(rnd, sr, 5);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, fall = Math.exp(-t * 1.35);
      if ((i & 31) === 0) steam.set('bp', 420 + 5200 * fall, 0.9);
      ph += TAU * (30 + 130 * fall) / sr;
      d[i] += steam.run(rnd()) * 2.6 * ad(t, 0.1, 0.95) * (0.6 + 0.4 * draught()) + Math.sin(ph) * ad(t, 0.05, 0.6) * 0.35;
    }
    scatter(rnd, 9, 1.1, 3.3, 1.2, (t, k, u) => {
      addModes(d, sr, t, [[rnd.range(1500, 2600), 0.03, 0.14 * (1 - 0.6 * u)], [rnd.range(3400, 4800), 0.015, 0.06]]);
    });
  }),
  // the screen over a core tears: a rip that runs up through it, it gives way, and what is left of the field drains into the ground
  screenTear: mono(2.8, 1, (d, sr, rnd) => {
    const RIP = 0.6, cloth = new Biquad(sr), sway = wander(rnd, sr, 24);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, u = Math.min(1, t / RIP), torn = Math.max(0, t - RIP);
      if ((i & 31) === 0) cloth.set('bp', 500 + 2300 * u * u, 1.3);
      ph += (torn ? 45 + 330 * Math.exp(-torn * 3) : 90 + 285 * u * u) / sr;
      const field = Math.sin(TAU * ph) * 0.45 + Math.sin(TAU * ph * 1.5) * 0.25, teeth = Math.sin(TAU * ph * 0.5) > 0.2 ? 1 : 0.25;
      d[i] = torn ? field * Math.exp(-torn / 0.5) : (cloth.run(rnd()) * teeth * (0.6 + 0.8 * sway()) * 3 + field * 0.5) * u;
    }
    addBurst(d, sr, RIP, { type: 'hp', f: 1500, attack: 0.0005, decay: 0.05, gain: 1, gen: rnd, drive: 2 });
    addThump(d, sr, RIP, { f: 130, f2: 36, glide: 0.08, decay: 0.38, gain: 1.1, drive: 1.6 });
    addGrains(d, sr, rnd, 70, RIP, 2.5, 1.8, (u) => ({ type: 'bp', f: rnd.range(1500, 5200), q: 2, attack: 0.0002, decay: 0.003, gain: (1 - u) * 0.55 }));
  }),
};

/**
 * @param {{E: object, S: object}} ctx engine and SOUND
 */
export function createBases({ E, S }) {
  const B = S.bases;
  const at = placedVoices(E, S, { lag: true, er: 1, wet: 1.4 });

  /** A row {score, range, prio, len} of SOUND.bases heard from where `ev` happened. */
  const tell = ({ score, range, prio, len }, ev, how) => playScore(E, at(ev.x, ev.y, range, prio, len), score, how);
  const bySize = (row) => (ev) => tell(row, ev, B.sizes[ev.size]);

  return {
    on: {
      furnaceDown(ev) {
        tell(B.furnaceDown, ev, ev.left ? undefined : B.lastFurnace);
        if (ev.takes) tell(B.shieldBlow, ev);
      },
      coreBared: (ev) => tell(B.coreBared, ev),
      shieldDown: (ev) => tell(B.shieldDown, ev),
      shieldTouch: (ev) => tell(B.shieldTouch, ev),
      /** A zap where it was hit, the louder the harder; what the player shoots at it is never lost in the noise. */
      shieldWear(ev) {
        const { gain, full, others } = B.shieldWear, mine = ev.owner === 'player';
        tell(B.shieldWear, ev, { gain: (mine ? 1 : others) * lerp(...gain, Math.min(1, ev.amount / full)), rate: 0.7 + 0.3 * ev.left });
      },
      baseAlert: bySize(B.alert),
      raid: bySize(B.raid),
      nestStirs: (ev) => tell(B.stirs, ev),
      nestPours: (ev) => tell(B.pours, ev),
      baseDown: bySize(B.down),
    },
  };
}
