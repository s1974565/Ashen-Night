// What the ground feels of the giants, read off the very poses that are drawn, so that dust, shake and picture agree:
//   footfall {x, y, r, enemy}   a foot of radius r came down          giantDown {x, y, r, enemy}   a wreck hit the ground
//   crumble {x, y, r, height, time}   a wreck begins to fall to ash, for so many s
import { ENEMIES, VISUALS } from '../../config/index.js';
import { TAU } from '../../core/math.js';

const PI = Math.PI;

/** Returns {events: this frame's, begin(), watch(unit, its track), fell(corpse), crumbles(corpse)}; the renderer hands the events on. */
export function createFootfalls() {
  const events = [];
  return {
    events,
    begin() { events.length = 0; },
    /**
     * A giant (VISUALS.giants) walks: in each half of the cycle the legs of one phase come down, a full sweep ahead of where they stand in
     * the model (GLSL gaitFoot).
     */
    watch(e, t) {
      const giant = VISUALS.giants[e.type], half = Math.floor(t.phase / PI);
      const landed = t.half !== undefined && half !== t.half;
      t.half = half;
      if (!landed) return;
      const k = t.pose.sx, c = Math.cos(e.facing || 0), s = Math.sin(e.facing || 0);
      for (const [ahead, right, phase] of giant.feet) {
        if (Math.round((phase % TAU) / PI) !== half % 2) continue;
        const a = (ahead + t.pose.amp) * k, b = right * k;
        events.push({ type: 'footfall', x: e.x + a * c - b * s, y: e.y + a * s + b * c, r: giant.foot.r * k, enemy: e.type });
      }
    },
    fell({ pose, key }) { events.push({ type: 'giantDown', x: pose.x, y: pose.z, r: ENEMIES[key].radius, enemy: key }); },
    crumbles({ pose, key, height, goes }) { events.push({ type: 'crumble', x: pose.x, y: pose.z, r: ENEMIES[key].radius, height, time: goes }); },
  };
}
