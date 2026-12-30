// What the swarm throws at you: each attack has a tell that is heard before it lands.
import type { Bus, Placed, SoundContext } from '../types.ts';
import type { EventPayloads } from '../../sim/types.ts';
import { ENEMIES } from '../../config/index.ts';
import { lerp } from '../../core/math.ts';
import { THORN_CHARGE } from './samples.ts';

export function createAttacks({ E: engine, S: sound, at, giants }: SoundContext & { at: Placed; giants: ReturnType<typeof import('./giants.ts').createGiants> }) {
  const creatures = sound.creatures;

  /** Incoming falling whistle with a doppler-like fall, ending as the shell lands at (x, y) after `t` s. */
  function incoming(
    x: number, y: number, time: number,
    { f0 = 1900, f1 = 520, level = 1, color = 'sine', bus }: { f0?: number; f1?: number; level?: number; color?: OscillatorType; bus?: Bus } = {}
  ) {
    const gain = creatures.whistle * level;
    const length = Math.min(time, sound.strikes.whistle);
    const voice = engine.voice({ x, y, range: sound.ranges.large, prio: 4, bus, len: time + 0.2, at: engine.ac.currentTime + time - length, er: 0.2, occlusion: false });
    if (!voice) return;
    const end = voice.t + length;
    const tone = engine.tone(voice, voice.t, 0.05, { freq: f0, type: color, peak: gain, attack: length });
    tone.osc.frequency.cancelScheduledValues(voice.t);
    tone.osc.frequency.setValueAtTime(f0 * (0.97 + Math.random() * 0.06), voice.t);
    tone.osc.frequency.exponentialRampToValueAtTime(f1, end);
    engine.noise(voice, voice.t, 0.06, { color: 'pink', freq: 500, peak: gain * 1.6, attack: length, sweep: 6 }); // air rush
  }

  /** A mine's fuse: pairs of clacks, faster and higher until it blows. */
  function mineFuse(event: EventPayloads['fuse']) {
    const { gain, pairs, rate } = creatures.mineFuse, voice = at(event.x, event.y, 'medium', 4, event.t + 0.1);
    if (!voice) return;
    for (let stepIndex = 0; stepIndex < pairs; stepIndex++) {
      const fraction = stepIndex / pairs;
      engine.sample(voice, 'mineTick', voice.t + event.t * (1 - (1 - fraction) ** 1.6), { gain, rate: lerp(rate[0], rate[1], fraction), vary: 0 });
    }
  }

  /** A bomber about to burst: thin ticks that hurry under a rising whine. */
  function bomberFuse(event: EventPayloads['fuse']) {
    const delay = event.t || 1, voice = at(event.x, event.y, 'medium', 4, delay + 0.2);
    if (!voice) return;
    for (let stepIndex = 0; stepIndex < creatures.fuseTicks; stepIndex++) engine.sample(
      voice, 'fuseTick', voice.t + delay * (1 - (1 - stepIndex / creatures.fuseTicks) ** 1.8),
      { gain: creatures.fuse }
    );
    engine.tone(voice, voice.t, 0.05, { freq: 700, type: 'sawtooth', peak: creatures.fuse * 0.15, attack: delay, slide: 3.4 });
    engine.noise(voice, voice.t, 0.05, { freq: 4000, type: 'highpass', peak: creatures.fuse * 0.3, attack: delay });
  }

  return {
    incoming,
    on: {
      leap(event: EventPayloads['leap']) {
        const voice = at(event.x, event.y, 'medium', 3, 0.8);
        if (voice) engine.sample(voice, 'leaperShriek', voice.t, { gain: creatures.leap });
      },
      enemyShot(event: EventPayloads['enemyShot']) {
        if (event.enemy === 'spitter') {
          const voice = at(event.x, event.y, 'medium', 2, 0.8);
          if (voice) engine.sample(voice, 'spitLaunch', voice.t, { gain: creatures.spit });
        } else if (event.enemy === 'mortar' || (event.lob && creatures.giants[event.enemy as keyof typeof creatures.giants])) {
          const { range = 'large', lobRate = 1 } = creatures.giants[event.enemy as keyof typeof creatures.giants] ?? {}, voice = at(event.x, event.y, range, 3, 1.2, { er: 0.9 }); // a giant's from as far as its steps
          if (voice) engine.sample(voice, 'mortarThoomp', voice.t, { gain: creatures.mortar, rate: lobRate });
        } else if (event.enemy === 'thorn') {
          const voice = at(event.x, event.y, 'medium', 2.5, 0.3, { er: 0.5 });
          if (voice) engine.sample(voice, 'thornShot', voice.t, { gain: creatures.thorn.shot });
        } else {
          const voice = at(event.x, event.y, 'medium', 2.5, 0.6, { er: 0.5 });
          if (voice) engine.sample(voice, 'reaverBolt', voice.t, { gain: creatures.bolt });
        }
      },
      fuse: (event: EventPayloads['fuse']) => (event.enemy === 'mine' ? mineFuse : bomberFuse)(event),
      charge(event: EventPayloads['charge']) {
        if (event.phase === 'windup') {
          const voice = at(event.x, event.y, 'large', 4, 1.6);
          if (voice) engine.sample(voice, 'chargerBellow', voice.t, { gain: creatures.bellow });
        } else if (event.enemy === 'thorn') {
          const voice = at(event.x, event.y, 'large', 4, 1);
          if (voice) engine.sample(voice, 'thornCharge', voice.t, { gain: creatures.thorn.charge, rate: THORN_CHARGE / ENEMIES.thorn.aim, vary: 0 });
        } else if (event.phase === 'dash') {
          const voice = engine.voice({ x: event.x, y: event.y, range: sound.ranges.large, prio: 4, len: 1, er: 0.6, track: true });
          if (!voice) return;
          engine.sample(voice, 'stampede', voice.t, { gain: creatures.stampede, loop: true, dur: ENEMIES.charger.dashTime, fadeOut: 0.15 });
          engine.sample(voice, 'subThump', voice.t, { gain: creatures.stampede * 0.6, rate: 0.7 });
        } else {
          const voice = at(event.x, event.y, 'small', 1, 0.3);
          if (voice) engine.sample(voice, 'beetleClick', voice.t, { gain: 0.3, rate: 0.7, dur: 0.2 });
        }
      },
      telegraph(event: EventPayloads['telegraph']) {
        const time = event.t || 1;
        if (event.source === 'slam' || event.source === 'quake') giants.slam(event, time);
        else if (event.source === 'beam' || event.source === 'sweep') giants.beam(event, time);
        else if (creatures.incoming[event.source as keyof typeof creatures.incoming]) incoming(event.x, event.y, time, creatures.incoming[event.source as keyof typeof creatures.incoming]);
      },
    },
  };
}
