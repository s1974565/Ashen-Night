// The place: looping beds (wind, howl, rain, rain on roofs and metal, rain on the canopy, city hum, industrial drone,
// crickets, ash crackle, forest, water) mixed from biome, weather, time of day, zone and what is near the
// listener, cross-faded as they move; plus spot sounds at a distance (sirens, crows, owls, a bell, far battles,
// steam, iron that settles) so the world goes on beyond the arena. All but the weather, the water and the trees is heard only while
// it is still (still.ts).
import type { Pair, Bed, Space, SoundContext } from './types.ts';
import type { Recipe, Recipes } from './synth.ts';
import type { RandomSource } from './dsp.ts';
import { addBurst, addGrains, addDrop, addModes, addThump, pinkGen, brownGen, Biquad, wander, scatter, onePole } from './dsp.ts';
import { OPENING } from '../config/fleet/opening.ts';
import { clamp, lerp, smoothstep, TAU } from '../core/math.ts';
import { between, heightOf, nearGround } from './playback.ts';
import { LOW } from './synth.ts';

const stereo = (seconds: number, render: (data: Float32Array, rate: number, random: RandomSource, channel: number) => void, extra: Partial<Recipe> = {}): Recipe => ({
  seconds, channels: 2, loop: 0.4, peak: 0.85, ...extra,
  make: (channels, sampleRate, random) => channels.forEach((samples, ch) => render(samples, sampleRate, random, ch)),
});

/** Generated samples for this module. */
export const AMBIENCE_SAMPLES: Recipes = {
  windBed: stereo(9, (samples, sampleRate, random) => {
    const pink = pinkGen(random), brown = brownGen(random);
    const b1 = new Biquad(sampleRate), b2 = new Biquad(sampleRate), lo = new Biquad(sampleRate).set('lp', 140, 0.6);
    const c1 = wander(random, sampleRate, 0.25), c2 = wander(random, sampleRate, 0.4), gust = wander(random, sampleRate, 0.18);
    for (let index = 0; index < samples.length; index++) {
      if ((index & 63) === 0) { b1.set('bp', 220 + 500 * c1(), 1.2); b2.set('bp', 600 + 900 * c2(), 1.8); }
      else { c1(); c2(); }
      const pinkSample = pink(), levelGain = 0.35 + 0.9 * gust() ** 1.5;
      samples[index] = (b1.run(pinkSample) * 1.2 + b2.run(pinkSample) * 0.6) * levelGain + lo.run(brown()) * 0.5 * (0.6 + 0.4 * levelGain);
    }
  }, LOW),
  windHowl: stereo(9, (samples, sampleRate, random) => {
    const pink = pinkGen(random), bs = [0, 1, 2].map(() => new Biquad(sampleRate)), cs = [0.2, 0.31, 0.43].map((radius) => wander(random, sampleRate, radius)), gust = wander(random, sampleRate, 0.15);
    const base = [random.range(480, 620), random.range(800, 1000), random.range(1200, 1500)];
    for (let index = 0; index < samples.length; index++) {
      const pinkSample = pink();
      let y = 0;
      for (let stepIndex = 0; stepIndex < 3; stepIndex++) {
        const modulation = cs[stepIndex]();
        if ((index & 63) === 0) bs[stepIndex].set('bp', base[stepIndex] * (0.85 + 0.3 * modulation), 18);
        y += bs[stepIndex].run(pinkSample) * (0.4 + 0.6 * modulation);
      }
      samples[index] = y * (0.3 + gust() ** 2 * 1.4);
    }
  }, LOW),
  rainBed: stereo(6, (samples, sampleRate, random) => {
    const pink = pinkGen(random), hp = new Biquad(sampleRate).set('hp', 1100, 0.6), lp = new Biquad(sampleRate).set('lp', 9000, 0.6);
    for (let index = 0; index < samples.length; index++) samples[index] = lp.run(hp.run(pink())) * 0.6;
    addGrains(samples, sampleRate, random, 3600, 0, 6, 1, () => ({
      type: 'hp', f: random.range(2000, 7000), attack: 0.0002, decay: random.range(0.0005, 0.002), gain: random.range(0.03, 0.3),
    }));
  }),
  // rain drumming on roofs, gutters and car bodies
  rainMetal: stereo(6, (samples, sampleRate, random) => {
    scatter(random, 520, 0, 6, 1, (atTime) => addModes(samples, sampleRate, atTime, [[random.range(1800, 6500), random.range(0.008, 0.04), random.range(0.02, 0.15)]]));
    addGrains(samples, sampleRate, random, 900, 0, 6, 1, () => ({ type: 'bp', f: random.range(350, 900), q: 3, attack: 0.0004, decay: 0.006, gain: random.range(0.05, 0.3) }));
  }),
  // big drops on the cockpit glass, right at your ears
  canopyRain: stereo(5, (samples, sampleRate, random) => {
    scatter(random, 260, 0, 5, 1, (atTime) => {
      const levelGain = random.range(0.15, 0.8) ** 1.5;
      addModes(samples, sampleRate, atTime, [[random.range(1500, 3200), 0.006, levelGain * 0.6]]);
      addDrop(samples, sampleRate, atTime, { f: random.range(500, 900), gain: levelGain * 0.4 });
    });
  }),
  cityHum: stereo(9, (samples, sampleRate, random) => {
    const brown = brownGen(random), lp = new Biquad(sampleRate).set('lp', 380, 0.6), motion = wander(random, sampleRate, 0.2), bp = new Biquad(sampleRate).set('bp', 1700, 4);
    for (let index = 0; index < samples.length; index++) {
      const atTime = index / sampleRate;
      const mains = Math.sin(TAU * 50 * atTime) * 0.08 + Math.sin(TAU * 100 * atTime) * 0.05 + Math.sin(TAU * 150 * atTime) * 0.03;
      samples[index] = lp.run(brown()) * (0.6 + 0.6 * motion()) + mains + bp.run(random()) * 0.03;
    }
  }, LOW),
  industrialDrone: stereo(8, (samples, sampleRate, random) => {
    const vent = new Biquad(sampleRate).set('bp', 800, 0.8), brown = brownGen(random), lo = new Biquad(sampleRate).set('lp', 90, 0.8);
    for (let index = 0; index < samples.length; index++) {
      const atTime = index / sampleRate, pump = Math.exp(-((atTime % 1.25) * 9));
      samples[index] = Math.sin(TAU * 55 * atTime) * 0.18 + Math.sin(TAU * 110.4 * atTime) * 0.12 + Math.sin(TAU * 165.9 * atTime) * 0.06 * (0.6 + 0.4 * Math.sin(TAU * 0.3 * atTime))
        + vent.run(random()) * 0.15 + lo.run(brown()) * pump * 1.2;
    }
    scatter(random, 10, 0, 8, 1, (atTime) => addModes(samples, sampleRate, atTime, [[random.range(300, 900), 0.2, 0.06], [random.range(1200, 2200), 0.1, 0.03]])); // far clanks
  }, LOW),
  crickets: stereo(6, (samples, sampleRate, random) => {
    for (let group = 0; group < 6; group++) {
      const frequency = random.range(3800, 5200), period = random.range(0.7, 1.6), pulses = 3 + Math.floor(random.next01() * 3);
      const rate = random.range(20, 30), amplitude = random.range(0.05, 0.3);
      for (let t0 = random.range(0, period); t0 < 6; t0 += period * random.range(0.93, 1.07)) {
        for (let index = 0; index < pulses; index++) {
          const i0 = Math.floor((t0 + index / rate) * sampleRate), count = Math.floor(0.018 * sampleRate);
          for (let stepIndex = 0; stepIndex < count && i0 + stepIndex < samples.length; stepIndex++) samples[i0 + stepIndex] += Math.sin(TAU * frequency * stepIndex / sampleRate) * Math.sin(Math.PI * stepIndex / count) * amplitude;
        }
      }
    }
  }, { peak: 0.55 }),
  ashCrackle: stereo(6, (samples, sampleRate, random) => {
    const lp = new Biquad(sampleRate).set('lp', 400, 0.6), brown = brownGen(random), flutter = wander(random, sampleRate, 0.5);
    for (let index = 0; index < samples.length; index++) samples[index] = lp.run(brown()) * 0.25 * flutter();
    addGrains(samples, sampleRate, random, 380, 0, 6, 1, () => ({
      type: random.next01() < 0.6 ? 'hp' : 'bp', f: random.range(1500, 6000), q: 1.2, attack: 0.0002,
      decay: random.range(0.0008, 0.004), gain: random.range(0.05, 0.7) ** 2,
    }));
  }),
  forestBed: stereo(9, (samples, sampleRate, random) => {
    const hp = new Biquad(sampleRate).set('hp', 2200, 0.6), lp = new Biquad(sampleRate).set('lp', 8000, 0.6), gust = wander(random, sampleRate, 0.3), flick = onePole(sampleRate, 25);
    for (let index = 0; index < samples.length; index++) {
      const levelGain = gust() ** 1.6;
      samples[index] = lp.run(hp.run(random())) * (0.15 + 0.9 * levelGain) * (0.6 + 0.8 * Math.abs(flick(random())));
    }
  }, LOW),
  // water that runs: a broad soft rush, no single drop in it (they pop)
  waterBed: stereo(9, (samples, sampleRate, random) => {
    const pink = pinkGen(random), low = new Biquad(sampleRate).set('lp', 900, 0.5), high = new Biquad(sampleRate).set('hp', 160, 0.5), wash = wander(random, sampleRate, 0.5);
    for (let index = 0; index < samples.length; index++) samples[index] = low.run(high.run(pink())) * (0.8 + 0.4 * wash());
  }, { ...LOW, peak: 0.4 }),
  // iron that cools, or takes a load: a dull knock or two inside it. Nothing that sticks and slips, which has a throat
  ironSettle: { ...LOW, seconds: 0.8, variants: 5, make([samples], sampleRate, random) {
    const factor = random.range(0.88, 1.12), knocks = [[0, 1], [random.range(0.12, 0.3), random.range(0.2, 0.5)]];
    for (const [at, levelGain] of knocks) {
      addThump(samples, sampleRate, at, { f: 120 * factor, f2: 64, glide: 0.02, attack: 0.002, decay: 0.09, gain: levelGain });
      addModes(samples, sampleRate, at, [[164 * factor, 0.07, 0.3 * levelGain], [271 * factor, 0.045, 0.2 * levelGain], [447 * factor, 0.025, 0.1 * levelGain]]);
      addBurst(samples, sampleRate, at, { type: 'bp', f: 480 * factor, q: 0.6, attack: 0.001, decay: 0.02, gain: 0.8 * levelGain, gen: random });
    }
  } },
  crowCaw: { seconds: 1.4, variants: 4, make([samples], sampleRate, random) {
    const caws = 1 + Math.floor(random.next01() * 3);
    for (let index = 0; index < caws; index++) {
      const t0 = index * random.range(0.32, 0.42), f0 = random.range(420, 540), count = Math.floor(0.25 * sampleRate), i0 = Math.floor(t0 * sampleRate);
      const f1 = new Biquad(sampleRate).set('bp', 1300, 3), f2 = new Biquad(sampleRate).set('bp', 2600, 4);
      let phase = 0;
      for (let stepIndex = 0; stepIndex < count && i0 + stepIndex < samples.length; stepIndex++) {
        const fraction = stepIndex / count;
        phase = (phase + f0 * (1 - 0.15 * fraction) / sampleRate) % 1;
        const source = (2 * phase - 1) + random() * 0.6;
        samples[i0 + stepIndex] += (f1.run(source) + f2.run(source) * 0.6) * Math.sin(Math.PI * fraction) ** 0.6;
      }
    }
  } },
  owlHoot: { seconds: 1.6, variants: 2, make([samples], sampleRate, random) {
    for (const [t0, length, frequency] of [[0, 0.32, 380], [0.5, 0.18, 360], [0.75, 0.5, 372]]) {
      const i0 = Math.floor(t0 * sampleRate), count = Math.floor(length * sampleRate), factor = random.range(0.95, 1.05);
      for (let index = 0; index < count; index++) samples[i0 + index] += (Math.sin(TAU * frequency * factor * index / sampleRate) + random() * 0.05) * Math.sin(Math.PI * index / count) ** 1.5;
    }
  } },
  birdChirp: { seconds: 0.6, variants: 4, make([samples], sampleRate, random) {
    const notes = 2 + Math.floor(random.next01() * 4);
    for (let index = 0; index < notes; index++) {
      const i0 = Math.floor(index * random.range(0.07, 0.11) * sampleRate), count = Math.floor(0.05 * sampleRate), f0 = random.range(3000, 5000), f1 = f0 * random.range(0.7, 1.4);
      let phase = 0;
      for (let stepIndex = 0; stepIndex < count && i0 + stepIndex < samples.length; stepIndex++) { phase += TAU * (f0 + (f1 - f0) * stepIndex / count) / sampleRate; samples[i0 + stepIndex] += Math.sin(phase) * Math.sin(Math.PI * stepIndex / count); }
    }
  } },
  // a church bell: inharmonic partials (hum, prime, tierce, quint, nominal) with long decays
  bellToll: { seconds: 7, make([samples], sampleRate) {
    const fundamental = 196;
    addModes(samples, sampleRate, 0, [
      [fundamental * 0.5, 4, 0.3], [fundamental, 3, 0.5], [fundamental * 1.19, 2.5, 0.35], [fundamental * 1.5, 2, 0.25], [fundamental * 2, 1.8, 0.4], [fundamental * 2.52, 1.2, 0.2], [fundamental * 3.01, 0.9, 0.15],
    ]);
  } },
  steamBurst: { seconds: 2.8, variants: 2, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 2200, attack: 0.25, decay: 0.5, gain: 0.8, gen: random });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 700, q: 1, attack: 0.3, decay: 0.4, gain: 0.3, gen: random });
  } },
};

export function createAmbience({ E: engine, S: sound, space, still }: SoundContext & { space: Space; still: ReturnType<typeof import('./still.ts').createStill> }) {
  const ambience = sound.ambience;
  type Levels = Record<string, number>;
  type Spot = {
    sample: string | readonly string[]; dist: Pair; rate?: Pair; gain: number; perMin: number;
    dur?: number; wet?: number; fadeIn?: number; after?: boolean;
    biomes?: readonly string[]; zones?: readonly string[]; times?: readonly string[]; notWeathers?: readonly string[];
  };
  const biome: Record<string, Levels> = ambience.biome, zone: Record<string, Levels> = ambience.zone;
  const weather: Record<string, { add: Levels; mul: Levels }> = ambience.weather, time: Record<string, Levels> = ambience.time;
  const high: Levels = ambience.above.high, bedNames: Record<string, string> = ambience.beds;
  const spotSounds: Record<string, Spot> = ambience.spots;
  const beds = new Map<string, { h: Bed; quiet: number }>(); // bed key -> {h, quietAt}
  const level: Record<string, number> = {};
  let nextAt = 0, cockpit = true, active = false;

  /** Bed levels for the listener's current place. */
  function targets(spaceState: Space['state'], after: boolean) {
    for (const key in ambience.beds) level[key] = 0;
    const add = (tbl: Record<string, number>, factor = 1) => { if (tbl) for (const layer in tbl) level[layer] = (level[layer] || 0) + tbl[layer] * factor; };
    add(biome[spaceState.biome] || ambience.biome.ashplain);
    if (spaceState.zoneKind) add(zone[spaceState.zoneKind]);
    const wx = weather[spaceState.weather];
    if (wx) {
      add(wx.add, 0.4 + 0.6 * spaceState.intensity);
      for (const layer in wx.mul) level[layer] *= wx.mul[layer];
    }
    for (const bedKey in time[spaceState.time] || {}) level[bedKey] *= time[spaceState.time][bedKey];
    if (after) add(ambience.after);
    const wet = spaceState.weather === 'rain' || spaceState.weather === 'storm';
    if (wet) level.rainMetal = (level.rain || 0) * clamp(spaceState.roofs * ambience.roofGain + ambience.rainMetalBase, 0, 1);
    level.canopy = wet && cockpit ? (level.rain || 0) * ambience.canopy : 0;
    level.water = Math.max(level.water || 0, spaceState.water * ambience.waterNear);
    level.forest = (level.forest || 0) + spaceState.trees * ambience.treesGain;
    level.city = (level.city || 0) + (['metro', 'township'].includes(spaceState.biome) ? spaceState.density * ambience.densityHum : 0);
    const up = heightOf(engine), { wet: drops, rests } = ambience.above, { low, half } = OPENING.clouds;
    const down = nearGround(engine, sound), under = 1 - smoothstep(low.at - half, low.at, up), foot = 1 - smoothstep(...rests, up);
    for (const bedKey in level) level[bedKey] *= (drops as readonly string[]).includes(bedKey) ? lerp(high[bedKey] ?? 0, 1, foot) * under : lerp(high[bedKey] ?? 0, 1, down);
    const windK = ambience.windFloor + clamp(spaceState.wind / ambience.windRef, 0, 1) * (1 - ambience.windFloor);
    level.wind *= windK * (cockpit ? 1 : ambience.exposed);
    level.howl *= windK;
    return level;
  }

  function apply(spaceState: Space['state'], delta: number, after: boolean) {
    const now = engine.ac.currentTime, quiet = still.share();
    targets(spaceState, after);
    for (const key in ambience.beds) {
      const idle = (ambience.idle as readonly string[]).includes(key), levelGain = level[key] * ambience.gain * (idle ? quiet : 1);
      let bed = beds.get(key);
      if (levelGain > ambience.minGain && !bed) {
        const handle = engine.bed(bedNames[key], { gain: 0 });
        if (handle) { bed = { h: handle, quiet: 0 }; beds.set(key, bed); }
      }
      if (!bed) continue;
      bed.h.g.gain.setTargetAtTime(levelGain, now, idle && quiet < 1 ? ambience.every : ambience.fade);
      bed.quiet = levelGain > ambience.minGain ? 0 : bed.quiet + delta;
      if (bed.quiet > ambience.dropAfter) { bed.h.stop(1); beds.delete(key); }
    }
  }

  function spots(spaceState: Space['state'], delta: number, after: boolean, won: boolean) {
    const quiet = still.share();
    if (!quiet) return;
    for (const name in ambience.spots) {
      const spot = spotSounds[name];
      if ((spot.after && !after) || (spot.after === false && won)) continue;
      if (spot.biomes && !spot.biomes.includes(spaceState.biome) && !(spot.zones && spot.zones.includes(spaceState.zoneKind!))) continue;
      if (spot.times && !spot.times.includes(spaceState.time)) continue;
      if (spot.notWeathers && spot.notWeathers.includes(spaceState.weather)) continue;
      if (Math.random() > (spot.perMin / 60) * delta) continue;
      const angle = Math.random() * TAU, dist = between(spot.dist);
      const voice = engine.voice({ x: engine.L.x + Math.cos(angle) * dist, y: engine.L.y + Math.sin(angle) * dist, range: sound.ranges.sky, prio: 0.3, bus: 'amb',
        len: spot.dur || 4, wet: spot.wet ?? 1.4, er: 0.2, occlusion: false, level: quiet });
      if (!voice) continue;
      const { gain, dur: duration, fadeIn, rate = [0.9, 1.1] } = spot;
      for (const sampleName of typeof spot.sample === 'string' ? [spot.sample] : spot.sample) {
        engine.sample(voice, sampleName, voice.t, { gain, rate: between(rate), dur: duration, fadeOut: duration ? 1 : undefined, fadeIn });
      }
    }
  }

  return {
    /** Per-frame: re-mix beds a few times a second, roll the dice for spot sounds. inMech: the cockpit shell is around us; won: nothing can lose the night any more; after: and all is quiet. */
    update(delta: number, inMech: boolean, after = false, won = after) {
      active = true;
      cockpit = inMech;
      const spaceState = space.state;
      if (engine.ac.currentTime >= nextAt) {
        nextAt = engine.ac.currentTime + ambience.every;
        apply(spaceState, ambience.every, after);
      }
      if (nearGround(engine, sound)) spots(spaceState, delta, after, won);
    },
    /** Fade every bed out (mission end, menus). */
    clear(fade = 2) {
      if (!active) return;
      active = false;
      for (const bed of beds.values()) bed.h.stop(fade);
      beds.clear();
    },
  };
}
