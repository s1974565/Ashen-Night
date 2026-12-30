// What the ground feels of the giants, read off the very poses that are drawn, so that dust, shake and picture agree:
//   footfall {x, y, r, enemy}   a foot of radius r came down          giantDown {x, y, r, enemy}   a wreck hit the ground
//   crumble {x, y, r, height, time}   a wreck begins to fall to ash, for so many s
import type { PoseEvent } from '../types.ts';
import type { Enemy } from '../../sim/types.ts';
import type { Track } from './track.ts';
import type { Corpse } from './corpses.ts';
import { ENEMIES, VISUALS } from '../../config/index.ts';
import { TAU } from '../../core/math.ts';

const PI = Math.PI;

/** Returns {events: this frame's, begin(), watch(unit, its track), fell(corpse), crumbles(corpse)}; the renderer hands the events on. */
export function createFootfalls() {
  const events: PoseEvent[] = [];
  return {
    events,
    begin() { events.length = 0; },
    /**
     * A giant (VISUALS.giants) walks: in each half of the cycle the legs of one phase come down, a full sweep ahead of where they stand in
     * the model (GLSL gaitFoot).
     */
    watch(enemy: Pick<Enemy, 'type' | 'x' | 'y' | 'facing'>, track: Track) {
      const giant = VISUALS.giants[enemy.type], half = Math.floor(track.phase / PI);
      const landed = track.half !== undefined && half !== track.half;
      track.half = half;
      if (!landed) return;
      const gain = track.pose.sx, cosine = Math.cos(enemy.facing || 0), sine = Math.sin(enemy.facing || 0);
      for (const [ahead, right, phase] of giant.feet) {
        if (Math.round((phase % TAU) / PI) !== half % 2) continue;
        const forward = (ahead + track.pose.amp) * gain, lateral = right * gain;
        events.push({ type: 'footfall', x: enemy.x + forward * cosine - lateral * sine, y: enemy.y + forward * sine + lateral * cosine, r: giant.foot.r * gain, enemy: enemy.type });
      }
    },
    fell({ pose, key }: Corpse) { events.push({ type: 'giantDown', x: pose.x, y: pose.z, r: ENEMIES[key].radius, enemy: key }); },
    crumbles({ pose, key, height, goes }: Corpse) { events.push({ type: 'crumble', x: pose.x, y: pose.z, r: ENEMIES[key].radius, height, time: goes }); },
  };
}
