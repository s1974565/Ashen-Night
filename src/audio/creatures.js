// The swarm: a skitter/buzz texture that thickens with how many are near (not one sound per bug), a distinct voice
// for each type, attack tells that warn before they land, the footfalls of the giants as sub-bass quakes, and death crunches.
import { ENEMIES } from '../config/index.js';
import { clamp } from '../core/math.js';
import { createAttacks } from './creatures/attacks.js';
import { createDeaths } from './creatures/deaths.js';
import { createGiants } from './creatures/giants.js';
import { createHums } from './creatures/hums.js';
import { createSwarm } from './creatures/swarm.js';
import { placedVoices, playScore } from './playback.js';

export { CREATURE_SAMPLES } from './creatures/samples.js';

/**
 * @param {{E: object, S: object}} ctx engine and SOUND
 */
export function createCreatures({ E, S }) {
  const C = S.creatures;
  const at = placedVoices(E, S, { lag: true, er: 0.4 });
  const swarm = createSwarm({ E, S, at }), hums = createHums({ E, S });
  const giants = createGiants({ E, S, at });
  const deaths = createDeaths({ E, S, at, giants }), attacks = createAttacks({ E, S, at, giants });

  /** One pass over the enemies: swarm beds, idle calls, giants' steps, what hums where it stands; returns threat 0..1. */
  function update(world) {
    deaths.flush();
    const { L } = E;
    let threat = 0;
    for (const e of world.enemies) {
      if (e.dead) continue;
      const dx = e.x - L.x, dy = e.y - L.y, d = Math.hypot(dx, dy) || 1;
      const def = ENEMIES[e.type];
      if (d < C.threatRadius && !def?.flat) threat += (def ? def.radius / C.threatRef : 1) * (1 - d / C.threatRadius);
      giants.walk(e);
      if (d > C.hearRadius) continue;
      swarm.hear(e, dx, dy, d);
      hums.hear(e, d);
    }
    swarm.tend();
    hums.tend();
    return clamp(threat / C.threatFull, 0, 1);
  }

  /** The ground on that side starts to drum, louder until the swarm breaks through it, then dies down under the crowd. */
  function drum(ev) {
    const { loud, rate } = ev.horde ? C.hordeRumble : C.assaultRumble, len = ev.t + ev.pour;
    const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges.huge, prio: 4, len, er: 0.6, wet: 1.2, track: true, occlusion: false });
    if (v) E.sample(v, 'stampede', v.t, { gain: loud, rate, loop: true, dur: len, fadeIn: ev.t, fadeOut: ev.pour, vary: 0 });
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
      spawn(ev) {
        const v = at(ev.x, ev.y, 'small', 1, 1);
        if (v) E.sample(v, 'burrow', v.t, { gain: C.spawn });
      },
      assault(ev) {
        if (ev.phase === 'warn') return drum(ev);
        const v = at(ev.x, ev.y, 'huge', 4, 3, { er: 0.8, wet: 1.3 });
        if (!v) return;
        E.sample(v, 'subThump', v.t, { gain: C.assaultBreak, rate: 0.6 });
        E.sample(v, 'debrisRain', v.t, { gain: C.assaultBreak, rate: 0.6 });
      },
      summon(ev) {
        const G = C.giants[ev.enemy], v = at(ev.x, ev.y, G ? G.range : 'medium', 3, 2.5);
        if (!v) return;
        playScore(E, v, G ? G.summon : [['broodGurgle', 0, C.summon]]);
        for (let k = 0; k < 3; k++) E.sample(v, 'burrow', v.t + 0.15 + k * 0.12, { gain: C.spawn * 0.8 });
      },
      ...deaths.on,
      ...attacks.on,
      ...giants.on,
    },
  };
}
