// The building sites of the power complex (world.works): hammers on steel, the crackle of welding, bulldozers that growl and beep as they back off, and the siren once the wall is broken. All but the siren, and what tells that something is finished, is heard only while it is still.
import type { Loop, VoiceSpec, SoundContext } from './types.ts';
import type { EventPayloads, World } from '../sim/types.ts';
import type { Point } from '../core/math.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addModes, addThump, Biquad, onePole, wander } from './dsp.ts';
import { TAU, clamp, lerp } from '../core/math.ts';
import { mono } from './synth.ts';
import { placedVoices } from './playback.ts';

export const WORKS_SAMPLES: Recipes = {
  // a sledge on a beam as thick as a man
  hammerSteel: mono(0.7, 5, (samples, sampleRate, random) => {
    const factor = random.range(0.92, 1.08);
    addThump(samples, sampleRate, 0, { f: 150 * factor, f2: 78, glide: 0.014, attack: 0.0008, decay: 0.055, gain: 1.1, drive: 2 });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 620 * factor, q: 0.6, attack: 0.0006, decay: 0.018, gain: 2.6, gen: random });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 1900, q: 0.7, attack: 0.0004, decay: 0.005, gain: 0.8, gen: random });
    addModes(samples, sampleRate, 0, [[183 * factor, 0.05, 0.4], [297 * factor, 0.034, 0.28], [518 * factor, 0.02, 0.16]]); // too thick to ring
  }),
  weldArc: { sr: 32000, seconds: 3, loop: 0.2, peak: 0.7, make([samples], sampleRate, random) {
    const hiss = new Biquad(sampleRate).set('bp', 5200, 0.8), low = onePole(sampleRate, 260), burst = wander(random, sampleRate, 9);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, hum = Math.sign(Math.sin(TAU * 100 * time)) * 0.12, factor = burst() > 0.25 ? 1 : 0.15;
      samples[index] = (hiss.run(random()) * 0.7 + low(hum) * 0.9) * factor;
    }
    addGrains(
      samples, sampleRate, random, 260, 0, 3, 1,
      () => ({ type: 'bp', f: random.range(2500, 8000), q: 1.4, attack: 0.0003, decay: random.range(0.001, 0.004), gain: random.range(0.2, 1) })
    );
  } },
  trackClatter: { sr: 32000, seconds: 2.4, loop: 0.15, peak: 0.7, make([samples], sampleRate, random) {
    for (let time = 0.02; time < 2.3; time += random.range(0.11, 0.14)) addModes(
      samples, sampleRate, time,
      [[random.range(420, 620), 0.03, 0.4], [random.range(1500, 2300), 0.02, 0.2], [random.range(140, 190), 0.05, 0.5]]
    );
    for (const time of [0.5, 1.7]) addModes(samples, sampleRate, time, [[random.range(2100, 2500), 0.12, 0.08]]); // a dry roller
  } },
  backingBeep: mono(0.5, 1, (samples, sampleRate) => {
    for (let index = 0; index < samples.length; index++) { const time = index / sampleRate; samples[index] = Math.sin(TAU * 1240 * time + 0.8 * Math.sin(TAU * 2480 * time)) * Math.min(1, time * 200) * (time < 0.36 ? 1 : Math.max(0, 1 - (time - 0.36) * 40)); }
  }),
  // a siren on a roof, wound up by hand once and kept going: it climbs, holds, sinks, and climbs again
  airSiren: { sr: 32000, seconds: 7, loop: 0.3, peak: 0.85, make([samples], sampleRate, random) {
    const horn = new Biquad(sampleRate).set('bp', 900, 0.7), air = wander(random, sampleRate, 4);
    let phase = 0;
    for (let index = 0; index < samples.length; index++) {
      const fraction = index / samples.length, frequency = lerp(330, 560, (0.5 - 0.5 * Math.cos(TAU * fraction)) ** 0.7);
      phase = (phase + frequency / sampleRate) % 1;
      const saw = phase < 0.42 ? 1 : -0.7, sub = Math.sin(TAU * phase * 2) * 0.25;
      samples[index] = horn.run(saw + sub) * (0.86 + 0.14 * air());
    }
  } },
};

export function createWorksSounds({ E: engine, S: sound, still }: SoundContext & { still: ReturnType<typeof import('./still.ts').createStill> }) {
  const worksMix = sound.works, at = placedVoices(engine, sound, { er: 0.8, wet: 0.9 }), loops = new Map<string, Loop & { kept?: boolean }>(); // key -> handle
  let nextBlow = 0, siren = 0, beeps = new WeakMap<NonNullable<World['works']>['dozers'][number], number>();
  const far = (point: Point) => Math.hypot(point.x - engine.L.x, point.y - engine.L.y);

  /** Keep loop `key` going at p, or start it; `level` and `rate` follow. */
  function keep(key: string, name: string, point: Point, settings: VoiceSpec & { level: number }, rate = 1) {
    let handle = loops.get(key) ?? null;
    if (!engine.alive(handle)) {
      handle = engine.loop(name, { x: point.x, y: point.y, prio: 2, er: 0.6, ...settings });
      if (!handle) return;
      loops.set(key, handle);
    }
    Object.assign(handle.v, { x: point.x, y: point.y, level: settings.level });
    handle.src.playbackRate.setTargetAtTime(rate, engine.ac.currentTime, 0.3);
    handle.kept = true;
  }

  return {
    on: {
      worksStep(event: EventPayloads['worksStep']) {
        const voice = at(event.x, event.y, 'medium', 4, 2);
        if (voice) for (const [name, after, gain, rate] of worksMix.step) engine.sample(voice, name, voice.t + after, { gain, rate });
      },
      siren(event: EventPayloads['siren']) { siren = engine.ac.currentTime + event.t; },
    },
    update(world: World) {
      const { works, people } = world, now = engine.ac.currentTime;
      if (!works) return;
      for (const handle of loops.values()) handle.kept = false;
      const quiet = still.share();
      const hands = !quiet || !people ? [] : people.list.filter((person) => person.state === 'work' && person.pose > 2 && !person.v && far(person) < worksMix.hear).sort((left, right) => far(left) - far(right));
      hands.filter((person) => person.pose === 4).slice(0, worksMix.weld.most).forEach((person, index) => keep(
        `weld${index}`, 'weldArc', person, { range: sound.ranges.small, level: worksMix.weld.level * quiet }
      ));
      const smiths = hands.filter((person) => person.pose === 3);
      if (smiths.length && now >= nextBlow) {
        nextBlow = now + worksMix.hammer.every / clamp(smiths.length, 1, 4) * (0.5 + Math.random());
        const person = smiths[Math.floor(Math.random() * Math.min(5, smiths.length))], voice = at(person.x, person.y, 'small', 2, 0.8);
        if (voice) engine.sample(voice, 'hammerSteel', voice.t, { gain: worksMix.hammer.level * quiet * (0.6 + Math.random() * 0.5), vary: 0.12 });
      }
      works.dozers.forEach((dozer, index) => {
        if (!quiet || works.stopped || far(dozer) > sound.ranges.medium) return;
        const moves = Math.min(1, dozer.v / 30);
        keep(
          `dozer${index}`, 'truckEngine', dozer,
          { range: sound.ranges.medium, level: worksMix.dozer.engine * quiet },
          worksMix.dozer.rate * (0.85 + 0.3 * moves + (dozer.back ? 0 : 0.1))
        );
        if (moves > 0.1) keep(`track${index}`, 'trackClatter', dozer, { range: sound.ranges.small, level: worksMix.dozer.tracks * moves * quiet }, 0.7 + 0.5 * moves);
        if (dozer.back && dozer.v > 2 && now >= (beeps.get(dozer) ?? 0)) {
          beeps.set(dozer, now + worksMix.dozer.beepEvery);
          const voice = at(dozer.x, dozer.y, 'small', 1, 0.6);
          if (voice) engine.sample(voice, 'backingBeep', voice.t, { gain: worksMix.dozer.beep * quiet, vary: 0 });
        }
      });
      if (now < siren) keep('siren', 'airSiren', world.structures[0], { range: sound.ranges.huge, level: worksMix.siren, prio: 5, h: 90 });
      for (const [key, handle] of loops) if (!handle.kept) { engine.stopLoop(handle, key === 'siren' ? 2.5 : 0.5); loops.delete(key); }
    },
    clear() {
      for (const handle of loops.values()) engine.stopLoop(handle, 0.3);
      loops.clear();
      beeps = new WeakMap();
      nextBlow = siren = 0;
    },
  };
}
// The siren on the roof of the station (sim/director/objectives.ts, sim/ward.ts): when its barricades have given way, and when a strike is on its way down to people. Its sound is that of the power complex (works.ts).

export function createSiren({ E: engine, S: sound }: SoundContext) {
  const siren = sound.siren;
  let loop: Loop | null = null, from: (Point & { until: number }) | null = null;
  const wail = ({ x, y }: Point, seconds: number) => { from = { x, y, until: Math.max(from?.until ?? 0, engine.ac.currentTime + seconds) }; };
  function stop(fade: number) {
    if (loop) engine.stopLoop(loop, fade);
    loop = null;
  }
  return {
    on: {
      stationBroken: (event: EventPayloads['stationBroken']) => wail(event, siren.broken),
      strikeSirens: (event: EventPayloads['strikeSirens']) => wail(event, siren.strike),
    },
    update() {
      if (!from || engine.ac.currentTime > from.until) return stop(1.5);
      if (!engine.alive(loop)) loop = engine.loop('airSiren', { x: from.x, y: from.y, range: sound.ranges.huge, prio: 4, level: siren.level, er: 0.6 }, { fadeIn: 0.5 });
      if (loop) Object.assign(loop.v, { x: from.x, y: from.y });
    },
    clear() { stop(0.3); from = null; },
  };
}
