// The giants: every stride shakes the ground, the body creaks between, and each deed has a score of its own in SOUND.creatures.giants.
import type { Range, Score, Placed, SoundContext } from '../types.ts';
import type { Enemy, EventPayloads } from '../../sim/types.ts';
import { ENEMIES } from '../../config/index.ts';
import { smoothstep } from '../../core/math.ts';
import { between, playScore } from '../playback.ts';

export function createGiants({ E: engine, S: sound, at }: SoundContext & { at: Placed }) {
  const creatures = sound.creatures;
  type GiantCue = typeof creatures.giants[keyof typeof creatures.giants];
  const strides = new WeakMap<Enemy, { x: number; y: number; acc: number; creakAt: number }>(); // giant -> {x, y, acc, creakAt}
  let last: string | null = null; // type of the last one seen walking: some events do not say whose they are

  const soundsOf = (type: string | undefined) => creatures.giants[(type ?? last) as keyof typeof creatures.giants] ?? creatures.giants.colossus;

  /** A voice as long as the score of a deed, heard far and wide, with the score on it; null when the pool is full. */
  function deed(x: number, y: number, range: Range, priority: number, length: number, score: Score) {
    const soundVoice = at(x, y, range, priority, length, { er: 1, wet: 1.4 });
    if (soundVoice) playScore(engine, soundVoice, score);
    return soundVoice;
  }

  function step(enemy: Enemy, giant: GiantCue) {
    const soundVoice = at(enemy.x, enemy.y, giant.range, 6, giant.stepLen, { er: 0.8, wet: 1.3 });
    if (!soundVoice) return;
    playScore(engine, soundVoice, giant.step);
    const near = 1 - smoothstep(0, giant.quakeNear, soundVoice.dist);
    if (near > 0.3) engine.duck(1 - 0.5 * near, 0.1, 0.4);
  }

  return {
    deed,

    /** Every frame for each enemy: a giant's steps by the way it has come, and the creaks of its body. */
    walk(enemy: Enemy) {
      const giant = creatures.giants[enemy.type as keyof typeof creatures.giants];
      if (!giant) return;
      last = enemy.type;
      let stride = strides.get(enemy);
      if (!stride) { stride = { x: enemy.x, y: enemy.y, acc: 0, creakAt: 0 }; strides.set(enemy, stride); }
      stride.acc += Math.hypot(enemy.x - stride.x, enemy.y - stride.y);
      stride.x = enemy.x; stride.y = enemy.y;
      const now = engine.ac.currentTime;
      if (stride.acc > giant.stride) {
        stride.acc = 0;
        step(enemy, giant);
      }
      if (now > stride.creakAt) {
        const { gain, gap, rate } = giant.creak;
        stride.creakAt = now + gap[0] + Math.random() * (gap[1] - gap[0]);
        const soundVoice = at(enemy.x, enemy.y, 'large', 1, 2);
        if (soundVoice) engine.sample(soundVoice, 'creak', soundVoice.t, { gain, rate: between(rate) });
      }
    },

    /** Its foot or body comes down in `t` s. */
    slam(event: EventPayloads['telegraph'], time: number) {
      const giant = soundsOf(event.enemy), soundVoice = at(event.x, event.y, 'huge', 5, time + 1);
      if (!soundVoice) return;
      const [voice, gain, rate] = giant.slam;
      engine.sample(soundVoice, voice, soundVoice.t, { gain, rate, dur: time, fadeOut: 0.2 });
      engine.sample(soundVoice, 'creak', soundVoice.t, { gain: gain * 0.8, rate: giant.creak.rate[0] });
    },

    /** Its beam: `t` s of charging, then the burning. */
    beam(event: EventPayloads['telegraph'], time: number) {
      const type = event.enemy ?? last ?? 'colossus', { hum } = soundsOf(type), soundVoice = at(event.x, event.y, 'huge', 5, time + 5);
      if (!soundVoice) return;
      engine.tone(soundVoice, soundVoice.t, 0.08, { freq: hum * 1.6, type: 'sawtooth', peak: creatures.beam * 0.4, attack: time, slide: 8 });
      engine.sample(soundVoice, 'reaverCharge', soundVoice.t, { gain: creatures.beam, rate: 0.9 / time });
      const active = (ENEMIES[type][event.source as 'beam' | 'sweep'] ?? ENEMIES[type].beam)!.time;
      engine.noise(soundVoice, soundVoice.t + time, active, { color: 'pink', freq: 2200, type: 'bandpass', q: 0.6, peak: creatures.beam, attack: 0.05 });
      engine.tone(soundVoice, soundVoice.t + time, active, { freq: hum, type: 'sawtooth', peak: creatures.beam * 0.6, attack: 0.05 });
    },

    on: {
      bossArrive(event: EventPayloads['bossArrive']) {
        const giant = soundsOf(event.enemy);
        const soundVoice = event.x === undefined ? engine.voice({ prio: 8, len: giant.arriveLen })
          : at(event.x, event.y, 'sky', 8, giant.arriveLen, { er: 1, wet: 1.5, lag: false });
        if (!soundVoice) return;
        playScore(engine, soundVoice, giant.arrive);
        engine.duck(sound.duck.boss, 2.5, 2);
      },
      /** Before anybody sees it: everything falls silent, and the ground begins to tremble for `t` s. */
      giantStir({ t: time }: EventPayloads['giantStir']) {
        const soundVoice = engine.voice({ prio: 9, len: time + 1 });
        engine.duck(sound.duck.boss, time, 2);
        if (!soundVoice) return;
        engine.noise(soundVoice, soundVoice.t, time * 0.35, { color: 'brown', freq: 70, peak: 0.9, attack: time * 0.65 });
        for (const share of [0.3, 0.55, 0.75, 0.9]) engine.tone(
          soundVoice, soundVoice.t + time * share, 1.6,
          { freq: 34, type: 'sine', peak: 0.5 + share * 0.4, attack: 0.05, slide: 0.7 }
        ); // steps, far off
      },
      /** It gets up out of the ground, far off, for `t` s: the ground groans and its joints with it. */
      giantRises({ x, y, t: time }: EventPayloads['giantRises']) {
        const soundVoice = engine.voice({ x, y, range: sound.ranges.sky, prio: 8, len: time + 2, er: 1, wet: 1.6, occlusion: false });
        if (!soundVoice) return;
        engine.noise(soundVoice, soundVoice.t, time * 0.4, { color: 'brown', freq: 80, peak: 0.8, attack: time * 0.6 });
        for (const share of [0.08, 0.34, 0.6, 0.82]) engine.sample(soundVoice, 'creak', soundVoice.t + time * share, { gain: 0.9, rate: 0.2 + share * 0.08 });
        engine.sample(soundVoice, 'debrisRain', soundVoice.t + time * 0.3, { gain: 1, rate: 0.5 });
      },
      /** It shows on the horizon: its horn, twice; from then on its steps come nearer (walk). */
      titanWarn(event: EventPayloads['titanWarn']) {
        const giant = creatures.giants.massif;
        playScore(engine, engine.voice({ x: event.x, y: event.y, range: sound.ranges.sky, prio: 7, len: giant.warnLen, er: 1, wet: 1.6, occlusion: false }), giant.warn);
      },
      /** A slab of its hull breaks away. */
      giantHurt: (event: EventPayloads['giantHurt']) => deed(event.x, event.y, 'sky', 7, 6, (soundsOf(event.enemy) as typeof creatures.giants.massif).hurt),
    },
  };
}
