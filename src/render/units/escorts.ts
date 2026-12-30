// The flying escorts (sim/wing.ts): on their way from the ship, around the player and back.
import type { Motion } from '../../core/curve.ts';
import type { World, Craft } from '../../sim/types.ts';
import type { Batch } from './batches.ts';
import { STRIKE_RULES, VISUALS } from '../../config/index.ts';
import { TAU, angleDiff, approach, clamp, smoothstep } from '../../core/math.ts';
import { escortAt } from '../../core/flight/ship.ts';
import { newPose, resetPose } from './pose.ts';

const escortsLook = VISUALS.escorts, { arrive: ARRIVE } = STRIKE_RULES.wing;
const at = {} as Motion;

/** How much it looks along its aim and no longer along its course (0..1). */
const aiming = (craft: Craft) => (craft.phase === 'arrive' ? smoothstep(escortsLook.turnIn, 1, craft.t / ARRIVE) : craft.phase === 'leave' && craft.t > 0 ? 1 - smoothstep(0, 1, craft.t) : 1);

const lean = (speed: number) => clamp((speed / escortsLook.full) * escortsLook.lean, -escortsLook.most, escortsLook.most);

export function createEscorts(batch: Batch) {
  const pose = newPose(), raised = new WeakMap<Craft, number>(); // craft -> how far its gun is down (radians)

  function draw(ship: World['ship'], craft: Craft, time: number, dt: number) {
    if (!escortAt(ship, craft, at)) return;
    resetPose(pose);
    const course = Math.atan2(at.dz, at.dx), angle = course + angleDiff(course, craft.aim) * aiming(craft), cos = Math.cos(angle), sin = Math.sin(angle);
    const jolt = craft.firing ? Math.random() * escortsLook.jolt : 0;
    pose.x = at.x - cos * jolt; pose.z = at.z - sin * jolt;
    pose.y = at.y + escortsLook.bob[0] * Math.sin((time * escortsLook.bob[1] + craft.id * 0.37) * TAU);
    pose.sx = pose.sy = pose.sz = escortsLook.scale;
    pose.yaw = -angle;
    pose.pitch = -lean(at.dx * cos + at.dz * sin); // nose down the way it goes
    pose.roll = lean(at.dz * cos - at.dx * sin);
    pose.twist = (time * escortsLook.rotor + craft.id) % TAU;
    const was = raised.get(craft) ?? 0, tilt = was + ((craft.target ? craft.pitch || 0 : 0) - was) * approach(escortsLook.raise, dt);
    raised.set(craft, tilt);
    pose.tilt = tilt - pose.pitch;
    pose.glow = escortsLook.glow;
    batch.push(pose);
  }

  return {
    sync(world: World, time: number, dt: number) {
      if (!world.wings.length) return;
      const { ship } = world;
      for (const wing of world.wings) for (const craft of wing.craft) draw(ship, craft, time, dt);
    },
  };
}
