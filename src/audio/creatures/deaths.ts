// The swarm dying. Small deaths are pooled per frame: a strike that kills forty bugs sounds like forty, not one.
import type { EventPayloads } from '../../sim/types.ts';
import type { Placed, SoundContext } from '../types.ts';
import { ENEMIES } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';

export function createDeaths({ E: engine, S: sound, at, giants }: SoundContext & { at: Placed; giants: ReturnType<typeof import('./giants.ts').createGiants> }) {
  const creatures = sound.creatures;
  const pending: number[] = []; // x, y pairs of small deaths this frame
  let flushedAt = 0;

  /** Play the small deaths gathered since the last time: a few voices, louder and thicker with the count. */
  function flush() {
    const count = pending.length / 2;
    if (!count || engine.ac.currentTime - flushedAt < creatures.killGap) return;
    flushedAt = engine.ac.currentTime;
    const voices = Math.min(creatures.killVoices, count), mass = 1 + creatures.killMass * Math.log2(count);
    for (let stepIndex = 0; stepIndex < voices; stepIndex++) {
      const offset = 2 * Math.floor(Math.random() * count);
      const voice = at(pending[offset], pending[offset + 1], 'small', 1.5 + Math.min(2, count / 10), 0.6, { er: 0.2 });
      if (!voice) continue;
      engine.sample(voice, 'squish', voice.t + stepIndex * 0.012, { gain: creatures.kill * 0.8 * mass / Math.sqrt(voices), rate: 0.9 + Math.random() * 0.4 });
      if (stepIndex === 0 && count >= creatures.killWave) engine.sample(voice, 'crunchBig', voice.t, { gain: creatures.kill * 0.5 * Math.min(2, mass - 1), rate: 1.35 });
    }
    pending.length = 0;
  }

  /** One of size `r` that is heard by itself. */
  function crunch(event: EventPayloads['kill'], radius: number) {
    const big = radius >= creatures.bigKill;
    const voice = at(event.x, event.y, big ? 'large' : 'medium', big ? 4 : 2.5, 1.2, { er: big ? 0.6 : 0.2 });
    if (!voice) return;
    const rate = clamp(creatures.killRate / Math.sqrt(radius / 14), 0.55, 1.4);
    engine.sample(voice, 'crunchBig', voice.t, { gain: creatures.kill * (big ? 1.2 : 0.9), rate });
    if (big) engine.sample(voice, 'subThump', voice.t, { gain: creatures.kill * 0.7, rate: 0.7 });
  }

  function kill(event: EventPayloads['kill']) {
    const definition = ENEMIES[event.enemy], radius = event.radius || definition?.radius || 14, giant = creatures.giants[event.enemy as keyof typeof creatures.giants];
    if (giant) {
      if (giants.deed(event.x, event.y, 'sky', 9, giant.deathLen, giant.death)) engine.duck(sound.duck.huge, 1.5, 1.5);
      return;
    }
    if (definition?.flat) return; // a mine's end is its blast
    if (creatures.deaths[event.enemy as keyof typeof creatures.deaths]) {
      giants.deed(event.x, event.y, 'large', 4, 2.5, creatures.deaths[event.enemy as keyof typeof creatures.deaths]);
      return;
    }
    if (radius >= creatures.midKill) return crunch(event, radius);
    if (pending.length < creatures.killPool) pending.push(event.x, event.y);
    if (engine.ac.currentTime - flushedAt > creatures.killFlush) flush(); // no frame updates (tests, menus): play now
  }

  return { flush, clear() { pending.length = 0; }, on: { kill } };
}
