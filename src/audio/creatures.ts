// The swarm: a skitter/buzz texture that thickens with how many are near (not one sound per bug), a distinct voice
// for each type, attack tells that warn before they land, the footfalls of the giants as sub-bass quakes, and death crunches.
import type { EventPayloads, World } from '../sim/types.ts';
import type { SoundContext } from './types.ts';
import { ENEMIES } from '../config/index.ts';
import { clamp } from '../core/math.ts';
import { createAttacks } from './creatures/attacks.ts';
import { createDeaths } from './creatures/deaths.ts';
import { createGiants } from './creatures/giants.ts';
import { createHums } from './creatures/hums.ts';
import { createSwarm } from './creatures/swarm.ts';
import { placedVoices, playScore } from './playback.ts';

export { CREATURE_SAMPLES } from './creatures/samples.ts';

export function createCreatures({ E: engine, S: sound }: SoundContext) {
  const creatures = sound.creatures;
  const reach = Math.max(creatures.hearRadius, creatures.threatRadius);
  const at = placedVoices(engine, sound, { lag: true, er: 0.4 });
  const context = { E: engine, S: sound, at };
  const swarm = createSwarm(context), hums = createHums(context);
  const giants = createGiants(context);
  const deaths = createDeaths({ ...context, giants }), attacks = createAttacks({ ...context, giants });

  /** One pass over the enemies: swarm beds, idle calls, giants' steps, what hums where it stands; returns threat 0..1. */
  function update(world: World) {
    deaths.flush();
    const { L: listener } = engine;
    let threat = 0;
    for (const enemy of world.enemies) {
      if (enemy.dead) continue;
      const dx = enemy.x - listener.x, dy = enemy.y - listener.y;
      // Outside both radii only giant strides matter. Keep exact distances at both boundaries.
      const distance = Math.abs(dx) > reach || Math.abs(dy) > reach ? Infinity : Math.hypot(dx, dy) || 1;
      if (distance < creatures.threatRadius) {
        const definition = ENEMIES[enemy.type];
        if (!definition?.flat) threat += (definition ? definition.radius / creatures.threatRef : 1) * (1 - distance / creatures.threatRadius);
      }
      giants.walk(enemy);
      if (distance > creatures.hearRadius) continue;
      swarm.hear(enemy, dx, dy, distance);
      hums.hear(enemy, distance);
    }
    swarm.tend();
    hums.tend();
    return clamp(threat / creatures.threatFull, 0, 1);
  }

  /** The ground on that side starts to drum, louder until the swarm breaks through it, then dies down under the crowd. */
  function drum(event: EventPayloads['assault']) {
    const { loud, rate } = event.horde ? creatures.hordeRumble : creatures.assaultRumble, length = event.t + event.pour;
    const voice = engine.voice({ x: event.x, y: event.y, range: sound.ranges.huge, prio: 4, len: length, er: 0.6, wet: 1.2, track: true, occlusion: false });
    if (voice) engine.sample(voice, 'stampede', voice.t, { gain: loud, rate, loop: true, dur: length, fadeIn: event.t, fadeOut: event.pour, vary: 0 });
  }

  return {
    update,
    incoming: attacks.incoming,
    clear() {
      swarm.clear();
      hums.clear();
      deaths.clear();
    },
    on: {
      spawn(event: EventPayloads['spawn']) {
        const voice = at(event.x, event.y, 'small', 1, 1);
        if (voice) engine.sample(voice, 'burrow', voice.t, { gain: creatures.spawn });
      },
      assault(event: EventPayloads['assault']) {
        if (event.phase === 'warn') return drum(event);
        const voice = at(event.x, event.y, 'huge', 4, 3, { er: 0.8, wet: 1.3 });
        if (!voice) return;
        engine.sample(voice, 'subThump', voice.t, { gain: creatures.assaultBreak, rate: 0.6 });
        engine.sample(voice, 'debrisRain', voice.t, { gain: creatures.assaultBreak, rate: 0.6 });
      },
      summon(event: EventPayloads['summon']) {
        const giant = creatures.giants[event.enemy as keyof typeof creatures.giants], voice = at(event.x, event.y, giant ? giant.range : 'medium', 3, 2.5);
        if (!voice) return;
        playScore(engine, voice, giant ? giant.summon : [['broodGurgle', 0, creatures.summon]]);
        for (let stepIndex = 0; stepIndex < 3; stepIndex++) engine.sample(voice, 'burrow', voice.t + 0.15 + stepIndex * 0.12, { gain: creatures.spawn * 0.8 });
      },
      ...deaths.on,
      ...attacks.on,
      ...giants.on,
    },
  };
}
