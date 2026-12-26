// Wrecks left by kills.
import { VISUALS } from '../../config/index.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { flashShare, newPose } from './pose.js';

const CORPSE = VISUALS.corpses;

/** Share 0..1 of the fall at share u of its time; a giant first buckles onto its knees (to `buckle` of the way), hangs there, then goes down. */
const goingDown = (u, buckle = 0) => (buckle ? buckle * smoothstep(0, 0.35, u) + (1 - buckle) * smoothstep(0.5, 1, u) ** 1.6 : smoothstep(0, 1, u));

/** Pooled wrecks; onDown(wreck) as a giant's hits the ground: killed units fold up, drop, burn out, smoulder and sink; big ones split apart. */
export function createCorpses(max, life, onDown) {
  const pool = [];
  let next = 0;
  /** Slot to recycle in a full pool: the oldest, passing over a giant that is still going down. */
  function oldest() {
    let slot = next;
    for (let i = 0; i < max && pool[slot].active && pool[slot].timing.keep; i++) slot = (slot + 1) % max;
    next = (slot + 1) % max;
    return slot;
  }
  return {
    /** Starts a wreck from a unit's last pose. o: {batch, pose, mh, ground, drop, tilt, breaks, lifeScale} and its own timings (VISUALS.corpses). */
    add(o) {
      let c;
      if (pool.length < max) pool.push((c = { pose: newPose() }));
      else c = pool[oldest()];
      Object.assign(c.pose, o.pose);
      c.batch = o.batch;
      c.key = o.key;
      c.timing = o.collapse ? { ...CORPSE, ...o } : CORPSE;
      c.age = 0;
      c.life = life * (o.lifeScale ?? 1);
      c.y0 = o.pose.y;
      c.vy = 0;
      c.ground = o.ground;
      c.rest = o.ground - o.drop * o.pose.sy * o.mh;
      c.height = o.pose.sy * o.mh;
      c.roll = (Math.random() * 2 - 1) * o.tilt;
      c.pitch = (Math.random() - 0.5) * o.tilt * 0.5;
      c.roll0 = o.pose.roll;
      c.pitch0 = o.pose.pitch;
      c.breaks = o.breaks || 0;
      c.glow0 = o.pose.glow;
      c.seed = Math.random() * 100;
      c.active = true;
    },
    /** Advances and draws every wreck into its batch. */
    sync(dt, time) {
      for (const c of pool) {
        if (!c.active) continue;
        const before = c.age;
        c.age += dt;
        if (c.age >= c.life) { c.active = false; continue; }
        const T = c.timing;
        if (T.buckle && before < T.collapse && c.age >= T.collapse) onDown(c);
        const o = c.pose, k = goingDown(c.age / T.collapse, T.buckle);
        if (c.y0 > c.rest + c.height) { // a flier still falling
          c.vy += CORPSE.fall.gravity * dt;
          c.y0 = Math.max(c.rest, c.y0 - c.vy * dt);
          o.y = c.y0;
          o.pitch += dt * CORPSE.fall.spin;
          o.fold = CORPSE.fall.fold;
        } else {
          o.y = lerp(c.y0, c.rest, k) - c.height * smoothstep(c.life - T.sink, c.life, c.age);
          o.fold = k * T.foldTo;
          o.roll = lerp(c.roll0, c.roll, k);
          o.pitch = lerp(c.pitch0, c.pitch, k);
        }
        o.brk = c.breaks * smoothstep(0, T.breakTime, c.age);
        o.atk = CORPSE.droop * k;
        o.amp = 0;
        o.stun = 0;
        o.flash = c.age < CORPSE.flash ? flashShare(c.height / 2) : 0;
        o.char = smoothstep(0, T.charTime, c.age);
        const out = clamp(1 - c.age / T.glowOut, 0, 1);
        o.glow = c.glow0 * out * (Math.sin(time * CORPSE.flicker.rate + c.seed) > 0.3 - out ? 1 : CORPSE.flicker.low);
        c.batch.push(o);
      }
    },
  };
}
