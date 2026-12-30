// The supply station and the dome over it: its generator hums where it stands, power rises through the hull as the player drives in, and it runs down
// when the supplies are gone. The run-down also ends a turret.
import { addBurst, addGrains, addThump, addModes, Biquad, ad } from './dsp.js';
import { TAU, lerp } from '../core/math.js';
import { LOW, mono } from './synth.js';

/** Generated samples for this module. */
export const STATION_SAMPLES = {
  // a generator and a charging coil, warm and steady, breathing once in a while
  stationHum: { ...LOW, seconds: 4, loop: 0.4, peak: 0.7, make([d], sr, rnd) {
    const fan = new Biquad(sr).set('bp', 480, 1.2);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, breath = 0.75 + 0.25 * Math.sin(TAU * 0.5 * t);
      d[i] = Math.sin(TAU * 98 * t) * 0.45 + Math.sin(TAU * 98.6 * t) * 0.3 + Math.sin(TAU * 196 * t) * 0.22 * breath
        + Math.sin(TAU * 392 * t) * 0.08 * breath + Math.sin(TAU * 588 * t) * 0.035 + fan.run(rnd()) * 0.18;
    }
  } },
  // couplings lock on, the charge sweeps up and settles on a bright chord
  powerUp: mono(1.7, 1, (d, sr, rnd) => {
    for (const [t, g] of [[0, 0.7], [0.09, 0.5]]) {
      addModes(d, sr, t, [[310, 0.03, 0.5 * g], [870, 0.02, 0.4 * g], [2100, 0.01, 0.25 * g]]);
      addThump(d, sr, t, { f: 180, f2: 80, glide: 0.012, decay: 0.05, gain: 0.8 * g });
    }
    const lp = new Biquad(sr);
    let ph = 0;
    for (let i = Math.floor(0.1 * sr); i < 0.8 * sr; i++) {
      const u = (i / sr - 0.1) / 0.7;
      if ((i & 31) === 0) lp.set('lp', 350 + 2600 * u * u, 1.2);
      ph = (ph + (98 + 294 * u * u) / sr) % 1;
      d[i] += lp.run(2 * ph - 1) * 0.42 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.06)) ** 0.7;
    }
    [392, 587, 784, 1175].forEach((f, i) => addModes(d, sr, 0.62 + i * 0.045, [[f, 0.42, 0.3 - i * 0.04], [f * 2.01, 0.16, 0.07]]));
    addGrains(d, sr, rnd, 14, 0.5, 1.2, 1.3, (u) => ({ type: 'hp', f: 4200, attack: 0.0002, decay: 0.0018, gain: (1 - u) * 0.14 }));
  }),
  // a relay drops out and the generator runs down
  powerDown: mono(1.6, 1, (d, sr, rnd) => {
    addModes(d, sr, 0, [[420, 0.025, 0.5], [1300, 0.012, 0.35]]);
    addBurst(d, sr, 0, { type: 'hp', f: 2500, attack: 0.0003, decay: 0.004, gain: 0.35, gen: rnd });
    const fan = new Biquad(sr).set('bp', 700, 1.2);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, k = Math.exp(-t * 2.4);
      ph += TAU * 392 * k / sr;
      d[i] += (Math.sin(ph) * 0.4 + Math.sin(ph * 0.5) * 0.4 + Math.sin(ph * 2) * 0.12 + fan.run(rnd()) * 0.3 * k) * ad(t, 0.01, 0.5);
    }
  }),
};

/**
 * @param {{E: object, S: object}} ctx engine and SOUND
 */
export function createStation({ E, S }) {
  const B = S.station;
  const hums = new Map(); // station (a pickup of world.pickups) -> loop

  function update(world) {
    const now = E.ac.currentTime;
    for (const k of world.pickups) {
      if (k.kind !== 'resupply') continue;
      if (!E.alive(hums.get(k))) {
        const place = { x: k.x, y: k.y, range: S.ranges.small, prio: 2, level: B.hum, er: 0.3 };
        hums.set(k, E.loop('stationHum', place, { fadeIn: B.fadeIn }));
      }
      hums.get(k)?.src.playbackRate.setTargetAtTime(world.player.atStation ? B.busyRate : 1, now, B.busyTime); // it works harder while it serves
    }
    for (const [k, h] of hums) if (!world.pickups.includes(k)) { E.stopLoop(h, B.fadeOut); hums.delete(k); }
  }

  const runDown = (ev, gain, rate) => {
    const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges.small, prio: 2, len: 1.6, er: 0.3 });
    if (v) E.sample(v, 'powerDown', v.t, { gain, rate });
  };

  const placed = (ev, prio, len, range = 'medium') => E.voice({ x: ev.x, y: ev.y, range: S.ranges[range], prio, len, er: 0.4 });

  /** steps: [sample, s after, gain, rate]. */
  const wakes = (ev, steps, prio = 4, range) => {
    const v = placed(ev, prio, 2.6, range);
    if (v) for (const [name, after, gain, rate] of steps) E.sample(v, name, v.t + after, { gain, rate });
  };

  const rises = (ev) => {
    const v = placed(ev, 4, 1.5);
    if (v) E.sample(v, 'shieldUp', v.t, { gain: B.dome.up });
  };

  return {
    update,
    clear() { for (const h of hums.values()) E.stopLoop(h, B.fadeOut); hums.clear(); },
    on: {
      resupplied() {
        const v = E.voice({ prio: 5, len: 1.7 });
        if (v) E.sample(v, 'powerUp', v.t, { gain: B.powerUp, vary: 0 });
      },
      domeUp: rises,
      domeHit(ev) {
        const v = placed(ev, 2, 0.7);
        if (v) E.sample(v, 'shieldDeflect', v.t, { gain: lerp(...B.dome.hit, Math.min(1, ev.amount / B.dome.full)), rate: 0.75 + 0.25 * ev.left }); // deeper as it wears out
      },
      domeDown(ev) {
        const v = placed(ev, 6, 2, 'large'), { down } = B.dome;
        if (!v) return;
        E.sample(v, 'shieldDeflect', v.t, { gain: down, rate: 0.45 });
        E.sample(v, 'blastCrack', v.t, { gain: down * 0.6, rate: 1.2 });
        E.sample(v, 'powerDown', v.t + 0.05, { gain: down });
      },
      supplyEnd: (ev) => runDown(ev, B.powerDown, 1),
      sentryEnd: (ev) => runDown(ev, B.turretDown, B.turretRate),
      gunEmpty: (ev) => runDown(ev, B.turretDown, B.turretRate),
      gunRefilled: (ev) => wakes(ev, B.wake.gun),
      // an old position of the canyon: the main switch, then one after another
      positionOn: (ev) => wakes(ev, B.wake.main, 6, 'large'),
      positionWakes: (ev) => wakes(ev, ev.gun ? B.wake.gun : B.wake.machine),
    },
  };
}
