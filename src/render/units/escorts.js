// The flying escorts (sim/wing.js): on their way from the ship, around the player and back.
import { STRIKE_RULES, VISUALS } from '../../config/index.js';
import { TAU, angleDiff, approach, clamp, smoothstep } from '../../core/math.js';
import { escortAt, shipOver } from '../../core/ship.js';
import { newPose, resetPose } from './pose.js';

const V = VISUALS.escorts, { arrive: ARRIVE } = STRIKE_RULES.wing;
const at = {};

/** How much it looks along its aim and no longer along its course (0..1). */
const aiming = (c) => (c.phase === 'arrive' ? smoothstep(V.turnIn, 1, c.t / ARRIVE) : c.phase === 'leave' && c.t > 0 ? 1 - smoothstep(0, 1, c.t) : 1);

const lean = (speed) => clamp((speed / V.full) * V.lean, -V.most, V.most);

export function createEscorts(batch) {
  const pose = newPose(), raised = new WeakMap(); // craft -> how far its gun is down (radians)

  function draw(ship, c, time, dt) {
    if (!escortAt(ship, c, at)) return;
    resetPose(pose);
    const course = Math.atan2(at.dz, at.dx), a = course + angleDiff(course, c.aim) * aiming(c), cos = Math.cos(a), sin = Math.sin(a);
    const jolt = c.firing ? Math.random() * V.jolt : 0;
    pose.x = at.x - cos * jolt; pose.z = at.z - sin * jolt;
    pose.y = at.y + V.bob[0] * Math.sin((time * V.bob[1] + c.id * 0.37) * TAU);
    pose.sx = pose.sy = pose.sz = V.scale;
    pose.yaw = -a;
    pose.pitch = -lean(at.dx * cos + at.dz * sin); // nose down the way it goes
    pose.roll = lean(at.dz * cos - at.dx * sin);
    pose.twist = (time * V.rotor + c.id) % TAU;
    const was = raised.get(c) ?? 0, tilt = was + ((c.target ? c.pitch || 0 : 0) - was) * approach(V.raise, dt);
    raised.set(c, tilt);
    pose.tilt = tilt - pose.pitch;
    pose.glow = V.glow;
    batch.push(pose);
  }

  return {
    sync(world, time, dt) {
      if (!world.wings.length) return;
      const ship = shipOver(world.arena);
      for (const wing of world.wings) for (const c of wing.craft) draw(ship, c, time, dt);
    },
  };
}
