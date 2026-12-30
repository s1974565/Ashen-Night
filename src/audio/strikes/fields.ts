// Fields that last: a positioned loop for every active one (the lance's follows it), how each begins and how it ends.
import type { Loop, Placed, SoundContext } from '../types.ts';
import type { Field, EventPayloads } from '../../sim/types.ts';
import { STRIKES } from '../../config/index.ts';

export function createFields({ E: engine, S: sound, at }: SoundContext & { at: Placed }) {
  const strikeSettings = sound.strikes;
  const loops = new Map<Field, Loop | null>(); // field -> loop handle, null for a kind that has none

  return {
    /** Every frame, with world.fields. */
    follow(fields: Field[]) {
      for (const field of fields) {
        let handle = loops.get(field);
        if (handle === undefined || (handle && !engine.alive(handle))) {
          const fieldLoop = strikeSettings.fieldLoops[field.def.kind];
          handle = null;
          if (fieldLoop) {
            const [name, level, range] = fieldLoop;
            handle = engine.loop(name, { x: field.x, y: field.y, range: sound.ranges[range], prio: 3, bus: 'strikes', level, er: 0.5 }, { fadeIn: 0.6 });
          }
          if (handle || !fieldLoop) loops.set(field, handle); // a loop the pool refused is retried next frame
        }
        if (handle) { handle.v.x = field.x; handle.v.y = field.y; }
      }
      for (const [field, handle] of loops) {
        if (fields.includes(field)) continue;
        engine.stopLoop(handle, 1.2);
        loops.delete(field);
      }
    },
    clear() {
      for (const handle of loops.values()) engine.stopLoop(handle, 0.5);
      loops.clear();
    },
    on: {
      field(event: EventPayloads['field']) {
        const definition = STRIKES[event.id];
        if (!definition) return;
        const voice = at(event.x, event.y, 'large', 4, 3, { lag: true, er: 0.8 });
        if (!voice) return;
        if (definition.kind === 'fire') {
          engine.sample(voice, 'fireball', voice.t, { gain: strikeSettings.napalm });
          engine.sample(voice, 'subThump', voice.t, { gain: strikeSettings.napalm * 0.6, rate: 0.8 });
        } else if (definition.kind === 'lance') {
          engine.sample(voice, 'railCrack', voice.t, { gain: strikeSettings.rail.gain * 0.6, rate: 0.7 });
          engine.duck(sound.duck.rail, 0.5, 1.5, 'strikes');
        }
      },
      fieldEnd(event: EventPayloads['fieldEnd']) {
        const definition = STRIKES[event.id];
        const voice = at(event.x, event.y, 'medium', 2, 1.2);
        if (!voice || !definition) return;
        if (definition.kind === 'fire') engine.noise(voice, voice.t, 0.9, { freq: 3000, type: 'highpass', peak: strikeSettings.napalm * 0.3, attack: 0.05 });
        else engine.tone(voice, voice.t, 0.7, { freq: 440, type: 'triangle', peak: 0.05, slide: 0.4 });
      },
    },
  };
}
