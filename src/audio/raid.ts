// The air-raid sirens of the fortress town (SOUND.raid): machines, not voices. In each two rotors on one shaft chop the air, twelve ports beside ten: a minor third that climbs and sinks with the motor.
// Two of them stand far apart and never run quite alike, so they beat; the hills give both back. They sound only when the swarm comes as a mass, never under the song of the last night, and the radio
// pushes them aside (bus 'alarm').
import type { Voice, SoundContext } from './types.ts';
import type { Recipe, Recipes } from './synth.ts';
import type { RandomSource } from './dsp.ts';
import type { EventPayloads, World } from '../sim/types.ts';
import { Biquad, pinkGen, sat, wander } from './dsp.ts';
import { RAMPART } from '../config/index.ts';
import { lerp } from '../core/math.ts';
import { LOW } from './synth.ts';

/** What passes a port that opens and shuts, ph 0..1 of its turn: open for less than half of it, with slanted edges. */
const port = (phase: number, edge: number) => Math.max(-1, Math.min(1, (0.21 - Math.abs(phase - 0.5)) / edge));

/**
 * One siren for `seconds`: `power` [[from s, on 0|1], ...] of its motor, `up` and `down`: time constants of its run, `top`: turns a second at full speed.
 * Its loudness goes with the speed of the rotor, and so does how much of the edge of its tone one hears: a growl at first, then a howl of iron.
 */
type SirenSettings = { power: number[][]; up: number; down: number; top: number };
function sirenInto(samples: Float32Array, sampleRate: number, random: RandomSource, { power, up, down, top }: SirenSettings) {
  const rotors = [[12, 1], [10, 0.92]].map(([ports, level]) => ({ ports, level, ph: random.range(0, ports), cut: Array.from({ length: ports }, () => random.range(0.86, 1.06)) }));
  const pink = pinkGen(random), draught = new Biquad(sampleRate).set('bp', 700, 0.5), bell = new Biquad(sampleRate).set('hp', 130, 0.7), body = new Biquad(sampleRate).set('bp', 520, 0.55), dull = new Biquad(sampleRate), wind = wander(random, sampleRate, 0.8), belt = wander(random, sampleRate, 2.5);
  let speed = 0, stepIndex = 0;
  for (let frame = 0; frame < samples.length; frame++) {
    const time = frame / sampleRate;
    while (power[stepIndex + 1]?.[0] <= time) stepIndex++;
    speed += (power[stepIndex][1] - speed) / ((power[stepIndex][1] ? up : down) * sampleRate);
    const turn = (top * speed * (1 + 0.004 * (belt() - 0.5))) / sampleRate, edge = lerp(0.18, 0.045, speed);
    if ((frame & 63) === 0) dull.set('lp', 700 + 5200 * speed * speed, 0.6);
    let x = 0, open = 0;
    for (const rotor of rotors) {
      rotor.ph = (rotor.ph + turn * rotor.ports) % rotor.ports;
      const count = Math.floor(rotor.ph), pulse = port(rotor.ph - count, edge) * rotor.cut[count];
      x += pulse * rotor.level;
      open += pulse > 0 ? 0.5 : 0;
    }
    x += draught.run(pink()) * (0.25 + open) * 0.9;
    const y = dull.run(bell.run(x));
    samples[frame] = sat((y * 0.75 + body.run(y) * 0.4) * (0.8 + 0.4 * wind()), 1.4) * speed ** 1.15;
  }
}

const siren = (seconds: number, options: SirenSettings): Recipe => ({
  ...LOW, seconds, variants: 1, peak: 0.85, fadeOut: 0.6,
  make([samples], sampleRate, random) { sirenInto(samples, sampleRate, random, options); }
});

/** Generated samples for this module. */
export const RAID_SAMPLES: Recipes = {
  // the motor on and off: three times it howls up and sinks, each time as long as the last
  raidWave: siren(20.5, { power: [0, 1, 2].flatMap((stepIndex) => [[6 * stepIndex, 1], [6 * stepIndex + 3.2, 0]]), up: 1.15, down: 3.4, top: 38 }),
  // one short call
  raidShort: siren(9.5, { power: [[0, 1], [3.8, 0]], up: 1.1, down: 2, top: 38 }),
};

export function createRaid({ E: engine, S: sound }: SoundContext) {
  const raid = sound.raid;
  let world: World | null = null, sounding: Voice[] = [], hosts = false; // hosts: the giants of the last night have been called out

  function hush(fade: number) {
    for (const voice of sounding) engine.release(voice, engine.ac.currentTime, fade);
    sounding = [];
  }

  /** Both sirens, and what the hills give back of them. */
  function wail(name: string, seconds: number) {
    if (!world?.map.anchors.rampart) return;
    hush(0.3);
    const [mx, my] = RAMPART.middle, start = engine.ac.currentTime;
    for (const { at: [side, radius], after, rate, level, cut } of raid.from as readonly (typeof raid.from[number] & { cut?: number })[]) {
      const x = mx * world.arena.w + Math.sin(side) * radius, y = my * world.arena.h - Math.cos(side) * radius;
      const voice = engine.voice({
        x, y, h: raid.height, range: raid.range, prio: raid.prio, len: seconds / rate, at: start + after, level,
        bus: 'alarm', occlusion: false, er: 0.3, wet: 0.9
      });
      if (!voice) continue;
      engine.sample(voice, name, voice.t, { gain: raid.gain, rate, vary: 0, gainVary: 0, ...(cut && { lp: cut }) });
      sounding.push(voice);
    }
  }

  return {
    update(scene: World) { world = scene; },
    clear() { hush(0.3); world = null; hosts = false; },
    on: {
      surge: () => wail(...raid.mass),
      wallBreaks: ({ n: stepIndex }: EventPayloads['wallBreaks']) => { if (stepIndex === 1) wail(...raid.breach); },
      onHorizon({ as }: EventPayloads['onHorizon']) {
        if (hosts || as !== 'herd' || !world?.finale) return;
        hosts = true;
        wail(...raid.mass);
      },
      lullaby: () => hush(1),
    },
  };
}
