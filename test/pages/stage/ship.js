// Scenarios that look at 등대 and at what comes down from it, from the player's own cockpit.
import { PLAYER } from '../../../src/config/index.js';
import { launchStrike, updateCallInput } from '../../../src/sim/calls.js';
import { emptyInput } from '../../../src/sim/world.js';
import { shipOver } from '../../../src/core/ship.js';
import { query, number } from '../../lib/scene.js';

/** Turns the player to the ship: ?up= degrees above its keel, ?side= degrees beside it. */
export function faceShip({ p, view, world }) {
  const s = shipOver(world.arena), rad = Math.PI / 180;
  view.yaw = Math.atan2(s.z - p.y, s.x - p.x) + number('side', 0) * rad;
  view.pitch = Math.atan2(s.y, Math.hypot(s.x - p.x, s.z - p.y)) + number('up', 0) * rad;
}

export const SHIP_VIEWS = {
  /** The ship from the player's place. */
  ship: { map: 'sample', seconds: 1, run: faceShip },
  /** ?strike= (or reinforce) lands ?dist= ahead, thrown across the view toward the right; the view looks ?up= degrees above the ship. */
  fall: {
    map: 'sample', seconds: 3,
    run(S) {
      const { world, p, view } = S, id = query.get('strike') || 'barrage', dist = number('dist', 420);
      S.live = true;
      faceShip(S);
      const cx = Math.cos(view.yaw), sy = Math.sin(view.yaw), x = p.x + cx * dist, y = p.y + sy * dist;
      S.at(0, () => {
        if (id !== 'reinforce') { launchStrike(world, id, x, y, -sy, cx); return; }
        p.mode = 'dropping';
        world.respawn = { x, y, t: PLAYER.reinforce.delay, total: PLAYER.reinforce.delay };
      });
    },
  },
  /** The player throws the beacon of ?strike= (one with planes) ?dist= ahead, at ?yaw= degrees. */
  runs: {
    mission: 1, seconds: 9,
    run(S) {
      const { world, p, view } = S, yaw = number('yaw', -90) * (Math.PI / 180), dist = number('dist', 500);
      S.live = true;
      Object.assign(view, { yaw, pitch: 0.15 });
      S.at(0, () => {
        world.call.ready = query.get('strike') || 'airstrike';
        updateCallInput(world, { ...emptyInput(), throwPressed: true, ax: p.x + Math.cos(yaw) * dist, ay: p.y + Math.sin(yaw) * dist }, 0);
      });
    },
  },
};
