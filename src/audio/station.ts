// The supply station and the dome over it: its generator hums where it stands, power rises through the hull as the player drives in, and it runs down
// when the supplies are gone. The run-down also ends a turret.
import type { Range, Score, Loop, SoundContext } from './types.ts';
import type { EventPayloads, World } from '../sim/types.ts';
import type { Point } from '../core/math.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addThump, addModes, Biquad, ad } from './dsp.ts';
import { TAU, lerp } from '../core/math.ts';
import { LOW, mono } from './synth.ts';

/** Generated samples for this module. */
export const STATION_SAMPLES: Recipes = {
  // a generator and a charging coil, warm and steady, breathing once in a while
  stationHum: { ...LOW, seconds: 4, loop: 0.4, peak: 0.7, make([samples], sampleRate, random) {
    const fan = new Biquad(sampleRate).set('bp', 480, 1.2);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, breath = 0.75 + 0.25 * Math.sin(TAU * 0.5 * time);
      samples[index] = Math.sin(TAU * 98 * time) * 0.45 + Math.sin(TAU * 98.6 * time) * 0.3 + Math.sin(TAU * 196 * time) * 0.22 * breath
        + Math.sin(TAU * 392 * time) * 0.08 * breath + Math.sin(TAU * 588 * time) * 0.035 + fan.run(random()) * 0.18;
    }
  } },
  // couplings lock on, the charge sweeps up and settles on a bright chord
  powerUp: mono(1.7, 1, (samples, sampleRate, random) => {
    for (const [time, levelGain] of [[0, 0.7], [0.09, 0.5]]) {
      addModes(samples, sampleRate, time, [[310, 0.03, 0.5 * levelGain], [870, 0.02, 0.4 * levelGain], [2100, 0.01, 0.25 * levelGain]]);
      addThump(samples, sampleRate, time, { f: 180, f2: 80, glide: 0.012, decay: 0.05, gain: 0.8 * levelGain });
    }
    const lp = new Biquad(sampleRate);
    let phase = 0;
    for (let index = Math.floor(0.1 * sampleRate); index < 0.8 * sampleRate; index++) {
      const fraction = (index / sampleRate - 0.1) / 0.7;
      if ((index & 31) === 0) lp.set('lp', 350 + 2600 * fraction * fraction, 1.2);
      phase = (phase + (98 + 294 * fraction * fraction) / sampleRate) % 1;
      samples[index] += lp.run(2 * phase - 1) * 0.42 * Math.sin(Math.PI * Math.min(1, fraction * 0.9 + 0.06)) ** 0.7;
    }
    [392, 587, 784, 1175].forEach((frequency, index) => addModes(samples, sampleRate, 0.62 + index * 0.045, [[frequency, 0.42, 0.3 - index * 0.04], [frequency * 2.01, 0.16, 0.07]]));
    addGrains(samples, sampleRate, random, 14, 0.5, 1.2, 1.3, (fraction) => ({ type: 'hp', f: 4200, attack: 0.0002, decay: 0.0018, gain: (1 - fraction) * 0.14 }));
  }),
  // a relay drops out and the generator runs down
  powerDown: mono(1.6, 1, (samples, sampleRate, random) => {
    addModes(samples, sampleRate, 0, [[420, 0.025, 0.5], [1300, 0.012, 0.35]]);
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 2500, attack: 0.0003, decay: 0.004, gain: 0.35, gen: random });
    const fan = new Biquad(sampleRate).set('bp', 700, 1.2);
    let phase = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, pickup = Math.exp(-time * 2.4);
      phase += TAU * 392 * pickup / sampleRate;
      samples[index] += (Math.sin(phase) * 0.4 + Math.sin(phase * 0.5) * 0.4 + Math.sin(phase * 2) * 0.12 + fan.run(random()) * 0.3 * pickup) * ad(time, 0.01, 0.5);
    }
  }),
};

export function createStation({ E: engine, S: sound }: SoundContext) {
  const station = sound.station;
  const hums = new Map<World['pickups'][number], Loop | null>(); // station (a pickup of world.pickups) -> loop

  function update(world: World) {
    const now = engine.ac.currentTime;
    for (const pickup of world.pickups) {
      if (pickup.kind !== 'resupply') continue;
      if (!engine.alive(hums.get(pickup))) {
        const place = { x: pickup.x, y: pickup.y, range: sound.ranges.small, prio: 2, level: station.hum, er: 0.3 };
        hums.set(pickup, engine.loop('stationHum', place, { fadeIn: station.fadeIn }));
      }
      hums.get(pickup)?.src.playbackRate.setTargetAtTime(world.player.atStation ? station.busyRate : 1, now, station.busyTime); // it works harder while it serves
    }
    for (const [pickup, handle] of hums) if (!world.pickups.includes(pickup)) { engine.stopLoop(handle, station.fadeOut); hums.delete(pickup); }
  }

  const runDown = (event: Point, gain: number, rate: number) => {
    const voice = engine.voice({ x: event.x, y: event.y, range: sound.ranges.small, prio: 2, len: 1.6, er: 0.3 });
    if (voice) engine.sample(voice, 'powerDown', voice.t, { gain, rate });
  };

  const placed = (event: Point, priority: number, length: number, range: Range = 'medium') => engine.voice({ x: event.x, y: event.y, range: sound.ranges[range], prio: priority, len: length, er: 0.4 });

  /** steps: [sample, s after, gain, rate]. */
  const wakes = (event: Point, steps: Score, priority = 4, range?: Range) => {
    const voice = placed(event, priority, 2.6, range);
    if (voice) for (const [name, after, gain, rate] of steps) engine.sample(voice, name, voice.t + after, { gain, rate });
  };

  const rises = (event: Point) => {
    const voice = placed(event, 4, 1.5);
    if (voice) engine.sample(voice, 'shieldUp', voice.t, { gain: station.dome.up });
  };

  return {
    update,
    clear() { for (const handle of hums.values()) engine.stopLoop(handle, station.fadeOut); hums.clear(); },
    on: {
      resupplied() {
        const voice = engine.voice({ prio: 5, len: 1.7 });
        if (voice) engine.sample(voice, 'powerUp', voice.t, { gain: station.powerUp, vary: 0 });
      },
      domeUp: rises,
      domeHit(event: EventPayloads['domeHit']) {
        const voice = placed(event, 2, 0.7);
        if (voice) engine.sample(
          voice, 'shieldDeflect', voice.t,
          { gain: lerp(...station.dome.hit, Math.min(1, event.amount / station.dome.full)), rate: 0.75 + 0.25 * event.left }
        ); // deeper as it wears out
      },
      domeDown(event: EventPayloads['domeDown']) {
        const voice = placed(event, 6, 2, 'large'), { down } = station.dome;
        if (!voice) return;
        engine.sample(voice, 'shieldDeflect', voice.t, { gain: down, rate: 0.45 });
        engine.sample(voice, 'blastCrack', voice.t, { gain: down * 0.6, rate: 1.2 });
        engine.sample(voice, 'powerDown', voice.t + 0.05, { gain: down });
      },
      supplyEnd: (event: EventPayloads['supplyEnd']) => runDown(event, station.powerDown, 1),
      sentryEnd: (event: EventPayloads['sentryEnd']) => runDown(event, station.turretDown, station.turretRate),
      gunEmpty: (event: EventPayloads['gunEmpty']) => runDown(event, station.turretDown, station.turretRate),
      gunRefilled: (event: EventPayloads['gunRefilled']) => wakes(event, station.wake.gun),
      // an old position of the canyon: the main switch, then one after another
      positionOn: (event: EventPayloads['positionOn']) => wakes(event, station.wake.main, 6, 'large'),
      positionWakes: (event: EventPayloads['positionWakes']) => wakes(event, event.gun ? station.wake.gun : station.wake.machine),
    },
  };
}
