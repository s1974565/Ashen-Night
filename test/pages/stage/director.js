// What a scenario directs with: actors, timed events, labels and the camera. Positions are map coordinates; the view looks north.
import { spawnEnemy } from '../../../src/sim/enemies.js';
import { spawnAlly } from '../../../src/sim/allies.js';
import { wreckObstacle } from '../../../src/sim/combat.js';
import { damageObstacle, heightAt } from '../../../src/sim/terrain.js';
import { ENEMIES } from '../../../src/config/index.js';

export const NORTH = -Math.PI / 2, SOUTH = Math.PI / 2;
const EYE = 58; // about the height of the mech's cockpit
const FLIGHT = 60;

/** duration: seconds the scenario runs, for events counted back from its end. */
export function createDirector(world, duration) {
  const p = world.player, map = world.map, schedule = [], routines = [];
  const S = {
    world, p, duration,
    labels: [],
    view: { yaw: NORTH, pitch: -0.06, reduceShake: true },
    camera: null, // { pos, look } in three.js space; null = the player's own view
    live: false, // true: the simulation runs; false: things only drift along their velocity, `drift` times as fast
    drift: 1,
    fire: false, // in a live scenario the player shoots at the nearest machine
    target: null, // { x, y } the player of a live scenario turns to instead

    at: (t, fn) => schedule.push([t, fn]),
    send: (type, x, y, more) => world.events.emit(type, { x, y, ...more }),
    sendAt: (t, type, x, y, more) => S.at(t, () => S.send(type, x, y, more)),
    /** fn(time, dt) in every step. */
    each: (fn) => routines.push(fn),
    play(time, dt) {
      for (let i = 0; i < schedule.length;) {
        if (schedule[i][0] > time) i++;
        else schedule.splice(i, 1)[0][1]();
      }
      for (const fn of routines) fn(time, dt);
    },

    /** The point `far` units in front of the player and `side` to the right. */
    ahead: (far, side = 0) => [p.x + side, p.y - far],
    enemy(type, [x, y], more) {
      const e = spawnEnemy(world, type, x, y), def = ENEMIES[type];
      return Object.assign(e, { facing: SOUTH + 0.6, state: def.static ? 'idle' : 'move', z: def.flying ? FLIGHT : 0 }, more);
    },
    ally: (type, [x, y], more) => Object.assign(spawnAlly(world, type, x, y, { mode: 'hold' }), { facing: SOUTH, aim: SOUTH, fireT: 5 }, more),
    boom(x, y, radius, source = 'barrage') {
      S.send('explosion', x, y, { radius, big: radius > 100, source });
      world.decals.push({ x, y, r: radius * 0.5 });
    },
    /** Breaks an obstacle; topple: { dir, len } to say where it falls. */
    collapse(o, topple) {
      if (!damageObstacle(map, o, Infinity, { source: 'raw' })) return;
      if (topple) o.topple = topple;
      wreckObstacle(world, o, 'test');
    },
    /** target: anything with x and y (it may move), h: height above the ground. */
    label: (text, target, h = 0) => S.labels.push({ text, target, h }),

    /** A free camera at the player's place, without the cockpit. */
    watch(pitch = -0.1, { eye = EYE, x = p.x, y = p.y, yaw = NORTH } = {}) {
      Object.assign(p, { x, y });
      const h = heightAt(map, x, y) + eye;
      S.look([x, h, y], [x + Math.cos(yaw) * Math.cos(pitch), h + Math.sin(pitch), y + Math.sin(yaw) * Math.cos(pitch)]);
    },
    look(pos, look) {
      S.camera = { pos, look };
      p.mode = 'dropping';
    },
  };
  return S;
}
