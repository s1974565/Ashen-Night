// The air-raid sirens of the fortress town (SOUND.raid): machines, not voices. In each two rotors on one shaft chop the air, twelve ports beside ten: a minor third that climbs and sinks with the motor.
// Two of them stand far apart and never run quite alike, so they beat; the hills give both back. They sound only when the swarm comes as a mass, never under the song of the last night, and the radio
// pushes them aside (bus 'alarm').
import { Biquad, pinkGen, sat, wander } from './dsp.js';
import { RAMPART } from '../config/index.js';
import { lerp, TAU } from '../core/math.js';
import { LOW } from './synth.js';

/** What passes a port that opens and shuts, ph 0..1 of its turn: open for less than half of it, with slanted edges. */
const port = (ph, edge) => Math.max(-1, Math.min(1, (0.21 - Math.abs(ph - 0.5)) / edge));

/**
 * One siren for `seconds`: `power` [[from s, on 0|1], ...] of its motor, `up` and `down`: time constants of its run, `top`: turns a second at full speed.
 * Its loudness goes with the speed of the rotor, and so does how much of the edge of its tone one hears: a growl at first, then a howl of iron.
 */
function sirenInto(d, sr, rnd, { power, up, down, top }) {
  const rotors = [[12, 1], [10, 0.92]].map(([ports, level]) => ({ ports, level, ph: rnd.range(0, ports), cut: Array.from({ length: ports }, () => rnd.range(0.86, 1.06)) }));
  const pink = pinkGen(rnd), draught = new Biquad(sr).set('bp', 700, 0.5), bell = new Biquad(sr).set('hp', 130, 0.7), body = new Biquad(sr).set('bp', 520, 0.55), dull = new Biquad(sr), wind = wander(rnd, sr, 0.8), belt = wander(rnd, sr, 2.5);
  let speed = 0, k = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    while (power[k + 1]?.[0] <= t) k++;
    speed += (power[k][1] - speed) / ((power[k][1] ? up : down) * sr);
    const turn = (top * speed * (1 + 0.004 * (belt() - 0.5))) / sr, edge = lerp(0.18, 0.045, speed);
    if ((i & 63) === 0) dull.set('lp', 700 + 5200 * speed * speed, 0.6);
    let x = 0, open = 0;
    for (const r of rotors) {
      r.ph = (r.ph + turn * r.ports) % r.ports;
      const n = Math.floor(r.ph), a = port(r.ph - n, edge) * r.cut[n];
      x += a * r.level;
      open += a > 0 ? 0.5 : 0;
    }
    x += draught.run(pink()) * (0.25 + open) * 0.9;
    const y = dull.run(bell.run(x));
    d[i] = sat((y * 0.75 + body.run(y) * 0.4) * (0.8 + 0.4 * wind()), 1.4) * speed ** 1.15;
  }
}

const siren = (seconds, o) => ({ ...LOW, seconds, variants: 1, peak: 0.85, fadeOut: 0.6, make([d], sr, rnd) { sirenInto(d, sr, rnd, o); } });

/** Generated samples for this module. */
export const RAID_SAMPLES = {
  // the motor on and off: three times it howls up and sinks, each time as long as the last
  raidWave: siren(20.5, { power: [0, 1, 2].flatMap((n) => [[6 * n, 1], [6 * n + 3.2, 0]]), up: 1.15, down: 3.4, top: 38 }),
  // one short call
  raidShort: siren(9.5, { power: [[0, 1], [3.8, 0]], up: 1.1, down: 2, top: 38 }),
};

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createRaid({ E, S }) {
  const R = S.raid;
  let world = null, sounding = [], hosts = false; // hosts: the giants of the last night have been called out

  function hush(fade) {
    for (const v of sounding) E.release(v, E.ac.currentTime, fade);
    sounding = [];
  }

  /** Both sirens, and what the hills give back of them. */
  function wail(name, seconds) {
    if (!world?.map.anchors.rampart) return;
    hush(0.3);
    const [mx, my] = RAMPART.middle, start = E.ac.currentTime;
    for (const { at: [side, r], after, rate, level, cut } of R.from) {
      const x = mx * world.arena.w + Math.sin(side) * r, y = my * world.arena.h - Math.cos(side) * r;
      const v = E.voice({ x, y, h: R.height, range: R.range, prio: R.prio, len: seconds / rate, at: start + after, level, bus: 'alarm', occlusion: false, er: 0.3, wet: 0.9 });
      if (!v) continue;
      E.sample(v, name, v.t, { gain: R.gain, rate, vary: 0, gainVary: 0, ...(cut && { lp: cut }) });
      sounding.push(v);
    }
  }

  return {
    update(w) { world = w; },
    clear() { hush(0.3); world = null; hosts = false; },
    on: {
      surge: () => wail(...R.mass),
      wallBreaks: ({ n }) => { if (n === 1) wail(...R.breach); },
      onHorizon({ as }) {
        if (hosts || as !== 'herd' || !world?.finale) return;
        hosts = true;
        wail(...R.mass);
      },
      lullaby: () => hush(1),
    },
  };
}
