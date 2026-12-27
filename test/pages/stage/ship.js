// Scenarios that look at 등대 and at what comes down from it, from the player's own cockpit.
import { ENEMIES, PLAYER } from '../../../src/config/index.js';
import { launchStrike, updateCallInput } from '../../../src/sim/calls.js';
import { spawnBullet } from '../../../src/sim/combat.js';
import { heightAt } from '../../../src/sim/terrain.js';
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
  /**
   * ?strike= (or rockets: a salvo of the player's) comes down ?dist= ahead on flat ground, seen from the mech at play distance: on nothing, or on
   * a machine that stands there still (?on= its type). ?at= the height looked at.
   */
  salvo: {
    seconds: 3.2,
    run(S) {
      const { world, p } = S, id = query.get('strike') || 'barrage', dist = number('dist', 700), type = query.get('on'), [x, y] = S.ahead(dist);
      S.live = true;
      const e = type && S.enemy(type, [x, y], { stun: 60, hp: 1e7, maxHp: 1e7 }), eye = heightAt(world.map, p.x, p.y) + 58;
      S.look([p.x, eye, p.y], [p.x, eye + number('at', 60) - 58, p.y - dist]);
      p.mode = 'mech';
      if (id !== 'rockets') { S.at(0, () => launchStrike(world, id, x, y, number('dirx', 1), number('diry', 0))); return; }
      const { rockets: R } = PLAYER.mech, up = heightAt(world.map, x, y) + (e ? ENEMIES[type].height * number('high', 0.5) : 0);
      for (let i = 0; i < R.count; i++) S.at(0.2 + i * R.interval, () => {
        const [tx, ty] = S.ahead(dist, (i - R.count / 2) * 24), dx = tx - p.x, dy = ty - p.y, dz = up - eye, len = Math.hypot(dx, dy, dz), v = R.speed / len;
        spawnBullet(world, { x: p.x, y: p.y, z: eye, vx: dx * v, vy: dy * v, vz: dz * v, damage: R.damage, ap: R.ap, radius: R.radius, life: (len / R.speed) * 1.15,
          knock: R.knock, splash: R.splash, rocket: true, tx, ty });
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
