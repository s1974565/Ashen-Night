// Scenarios for the gigantic enemy (산괴) and the swarm bases. The world stands still but for what the scenario moves.
import { ENEMIES, GIANT as VISITS } from '../../../src/config/index.js';
import { killEnemy } from '../../../src/sim/combat.js';
import { wearShield } from '../../../src/sim/shields.js';
import { heightAt } from '../../../src/sim/terrain.js';
import { query, number } from '../../lib/scene.js';
import { SOUTH, NORTH } from './director.js';
import { faceShip } from './ship.js';

const VOLLEYS = VISITS.volley.kinds;
const EYE = 44; // the player's eye in the mech

/** The giant `far` ahead (?far=), turned by ?face= from facing the player, walking unless it does something. */
function giant(S, far, more = {}) {
  const facing = SOUTH + number('face', 0.55), speed = more.state && more.state !== 'move' ? 0 : ENEMIES.massif.speed;
  const [x, y] = S.ahead(far, number('side', 0)), travel = speed * S.duration;
  const e = S.enemy('massif', [x - Math.cos(facing) * travel, y - Math.sin(facing) * travel], { facing, vx: Math.cos(facing) * speed, vy: Math.sin(facing) * speed, ...more });
  S.world.boss = e;
  return e;
}

/** Looks at the giant from the mech's eye height, the head tilted so that its middle is in view. */
function lookUp(S, far) {
  const { x, y } = S.p, at = number('at', 420);
  S.look([x, number('eye', EYE), y], [x + number('side', 0) * 0.7, at, y - far]);
}

/** Where the foot that a slam rears comes down: the front left one. */
const footOf = ({ x, y, facing }) => ({ x: x + Math.cos(facing) * 205 + Math.sin(facing) * 225, y: y + Math.sin(facing) * 205 - Math.cos(facing) * 225 });

/** The telegraph and the hazard the simulation would show for an attack state. */
function attack(S, e, far) {
  const def = ENEMIES.massif, { x, y } = S.p;
  const hazards = {
    slam: () => ({ kind: 'circle', ...footOf(e), r: def.slam.radius, t: def.slam.windup - S.duration, total: def.slam.windup, source: 'slam', big: true }),
    beam: () => ({ kind: 'line', x: e.x, y: e.y, x2: x + 160, y2: y - 420, w: def.beam.width, t: 0, total: def.beam.windup, active: 1, firing: true, spot: { x: x + 160, y: y - 420, z: 0 }, source: 'beam', owner: e }),
  };
  if (hazards[e.state]) S.world.hazards.push(hazards[e.state]());
  if (e.state === 'volley') {
    e.state = 'move'; // it lobs while it walks
    const source = query.get('kind') || 'spore', { r } = VOLLEYS[source];
    for (let i = 0; i < 14; i++) {
      const t = 0.3 + i * 0.16, tx = x + Math.cos(i * 2.4) * 110 * i ** 0.5, ty = y - 260 + Math.sin(i * 2.4) * 110 * i ** 0.5;
      S.world.hazards.push({ kind: 'circle', x: tx, y: ty, r, t, total: t + 2.4, ox: e.x, oy: e.y, oz: def.height * def.lobFrom, source });
      S.sendAt(S.duration * (i / 14), 'enemyShot', e.x, e.y, { z: def.height * def.lobFrom, enemy: 'massif', lob: true, tx, ty, source });
    }
  }
  if (e.state === 'summon') S.sendAt(0.2, 'summon', e.x, e.y, { enemy: 'massif' });
}

/** Bases as the simulation will describe them (world.bases). */
function base(S, id, [x, y], state = 'active') {
  const core = S.enemy('nest', [x, y]);
  for (const s of [1, -1]) S.enemy('mortar', [x + Math.cos(s) * 235, y + Math.sin(s) * 235], { facing: SOUTH });
  const b = { id, name: '북쪽 거점', x, y, r: 260, core, state, raidT: 20 };
  (S.world.bases ??= []).push(b);
  return b;
}

export const GIANT = {
  /** ?far=300|1200|2500, ?face=, ?act=slam|beam|summon|volley (?kind= of GIANT.volley), ?with= colossi walk ahead of it, with mites. */
  massif: {
    seconds: 3,
    run(S) {
      const far = number('far', 900), act = query.get('act');
      if (act === 'slam' && !query.has('t')) S.duration = ENEMIES.massif.slam.windup * 0.75; // the leg stands high
      const e = giant(S, far, act ? { state: act } : {});
      if (act) attack(S, e, far);
      if (query.has('with')) {
        for (let i = 0; i < number('with'); i++) S.enemy('colossus', S.ahead(far * (0.8 - (i >> 1) * 0.12), (i % 2 ? -1 : 1) * (400 + (i >> 1) * 260)), { vy: 46 });
        for (let i = 0; i < 40; i++) S.enemy('mite', S.ahead(far * 0.5 + (i % 8) * 24, -200 + (i >> 3) * 50 + (i % 3) * 9), { vy: 90 });
      }
      lookUp(S, far);
    },
  },
  /** From the cockpit. */
  massifview: {
    seconds: 3,
    run(S) {
      giant(S, number('far', 1200), { state: query.get('act') || 'move' });
      S.view.pitch = number('pitch', 0.12);
    },
  },
  /** ?after= s since it was killed. */
  massifdeath: {
    seconds: 1,
    run(S) {
      const far = number('far', 1100), after = number('after', 4);
      S.duration = after + 0.5;
      const e = giant(S, far);
      S.at(0.5, () => killEnemy(S.world, e, 'player'));
      lookUp(S, far);
    },
  },
  /** On the horizon, seen from the cockpit: ?far=. */
  horizon: {
    seconds: 6,
    run(S) {
      const e = giant(S, number('far', 6600), { state: 'move', abroad: true });
      S.world.giant = { state: 'coming', enemy: e };
      S.look([S.p.x, EYE, S.p.y], [S.p.x, EYE + 60, S.p.y - 600]);
    },
  },
  /** ?t= s since the night was won (render/dawn.js), a giant in the distance. ?pass=1: those seconds go by, for a contact sheet; ?ship=1: the view turns to the ship. */
  dawn: {
    seconds: 1,
    run(S) {
      const dawn = (S.world.dawn = { t: number('t', 10), left: 3, quiet: 0 });
      if (query.has('pass')) S.each((time) => { dawn.t = time; });
      if (query.has('ship')) { faceShip(S); return; }
      const e = giant(S, number('far', 1700), { facing: NORTH + 0.8 });
      S.p.aim = Math.atan2(e.y - S.p.y, e.x - S.p.x);
    },
  },
  /** ?far=, ?state=active|quiet|done, ?high= the camera's height; ?after= s since it fell. */
  base: {
    seconds: 3,
    run(S) {
      const far = number('far', 620), b = base(S, 1, S.ahead(far), query.get('state') || 'active');
      if (query.has('after')) {
        S.duration = number('after') + 0.5;
        S.at(0.5, () => {
          killEnemy(S.world, b.core, 'player');
          b.state = 'done';
          S.send('baseDown', b.x, b.y, { id: 1, name: b.name, r: b.r, salvage: 25, score: 400 });
        });
      }
      S.look([S.p.x, number('high', EYE), S.p.y], [S.p.x, number('at', 60), S.p.y - far]);
    },
  },
  /** The shield of the last night's base under fire: ?far= units south of it, ?high= over the ground there, ?left= of its strength, ?after= s since it burst. */
  shield: {
    map: 6, seconds: 2,
    run(S) {
      const { world } = S, base = world.bases.find((b) => b.shield), { shield, x, y } = base, far = number('far', 1140), after = number('after', 0);
      const g = heightAt(world.map, x, y + far), hit = (amount, a, up) => {
        const out = Math.cos(up);
        if (base.shield) wearShield(world, base, amount, x + Math.cos(a) * out * shield.r, y + Math.sin(a) * out * shield.r, shield.ground + Math.sin(up) * shield.h);
      };
      shield.hp *= number('left', 1);
      for (let t = 0; t < S.duration; t += 0.07) S.at(t, () => hit(10, SOUTH + 0.2 + Math.sin(t * 5) * 0.06, 0.15));
      S.at(S.duration - 0.25, () => hit(800, SOUTH - 0.4, 0.6));
      if (after) {
        S.duration = after + 1;
        S.at(1, () => hit(Infinity, SOUTH, 0.4));
      }
      S.look([x + number('side', 0), g + number('high', EYE), y + far], [x, g + number('at', 90), y]);
    },
  },
};
