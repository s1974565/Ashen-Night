// The carriers (sim/carriers.js) with what hangs under them.
import { ALLIES, VISUALS } from '../../config/index.js';
import { carrierAt, loaded } from '../../core/carrier.js';
import { shipOver } from '../../core/ship.js';
import { newPose, resetPose } from './pose.js';

const V = VISUALS.carrier;
const at = {};

/** batches: carrier, and allies by type as [far, near] pairs. */
export function createCarriers({ carrier, allies }) {
  const pose = resetPose(newPose());

  function draw(c, ship) {
    carrierAt(c, ship, at);
    pose.x = at.x; pose.y = at.y; pose.z = at.z;
    pose.yaw = -at.yaw;
    pose.pitch = at.pitch;
    pose.roll = at.roll;
    pose.sx = pose.sy = pose.sz = V.scale;
    pose.glow = V.glow;
    carrier.push(pose);
    if (!loaded(c)) return;
    const load = allies[c.type][1];
    pose.sx = pose.sy = pose.sz = ALLIES[c.type].height / load.height;
    pose.glow = VISUALS.allies[c.type].glow;
    load.push(pose);
  }

  return { sync(world) { for (const c of world.carriers) draw(c, shipOver(world.arena)); } };
}
