// Scenarios for machines, allies and their wrecks (render/units.js).
import { ALLIES, ENEMIES, STRIKES } from '../../../src/config/index.js';
import { killEnemy, damageAlly } from '../../../src/sim/combat.js';
import { query, number, list } from '../../lib/scene.js';
import { SOUTH } from './director.js';

const FACING = SOUTH + 0.7;
const SPRAWL = { massif: 1.3, colossus: 1.7, flyer: 1.4, nest: 1.4 }; // how much wider than their radius the models are
const footprint = (type) => ENEMIES[type].radius * (SPRAWL[type] ?? 1.25);

/** Machines side by side `far` in front of the player, walking toward the camera. */
function row(S, types, far, { walk = 30, ...more } = {}) {
  let side = -types.reduce((sum, t) => sum + footprint(t) + 10, 0);
  return types.map((type) => {
    side += footprint(type) + 10;
    const e = S.enemy(type, S.ahead(far, side), { vy: ENEMIES[type].static ? 0 : walk, ...more });
    S.label(type, e);
    side += footprint(type) + 10;
    return e;
  });
}

/** A row seen from close by; ?zoom=2 stands twice as far away, ?face= turns the machines. */
function close(types, zoom = 1) {
  return {
    run(S) {
      const { x, y } = S.p, z = zoom * number('zoom', 1);
      row(S, types, 150 * z, { walk: number('walk', 25), facing: SOUTH + number('face', 0.7) });
      S.look([x, 26 * z, y - 40 * z], [x, 12 * z, y - 150 * z]);
    },
  };
}

// one of each stance: [type, what it does, units/s]
const SQUAD = [
  ['trooper', 'walk', 40], ['trooper', 'run', 150], ['launcher', 'walk', 60], ['trooper', 'fire', 0], ['trooper', 'backpedal', 60],
  ['launcher', 'fire', 0], ['trooper', 'idle', 0], ['walker', 'walk', 60], ['proxy', 'run', 170], ['proxy', 'fire', 0],
];

/** A squad doing everything at once, each in a circle of its own; `spread` sets them further apart. */
function squad(S, far, spread) {
  S.drift = 0;
  SQUAD.forEach(([type, act, speed], i) => {
    const a = S.ally(type, S.ahead(far + Math.floor(i / 5) * 60 * spread, ((i % 5) - 2) * 45 * spread), { aim: SOUTH + 0.6, fireT: 9, pose: speed > 90 ? 'run' : speed ? 'walk' : 'idle' });
    const back = act === 'backpedal', r = (14 + speed / 4) * spread, cx = a.x, cy = a.y;
    S.label(`${type}:${act}`, a);
    S.each((time, dt) => {
      if (act === 'fire' || back) Object.assign(a, { fireT: time % 0.083, pose: 'shoot' });
      if (!speed) return;
      const angle = i + (time * speed * (back ? -1 : 1)) / r, x = cx + Math.cos(angle) * r, y = cy + Math.sin(angle) * r;
      Object.assign(a, { vx: (x - a.x) / dt, vy: (y - a.y) / dt, x, y });
      a.facing = Math.atan2(a.vy, a.vx);
      if (back) a.aim = a.facing + Math.PI;
    });
  });
}

const gunDef = STRIKES.sentry, rocketDef = STRIKES.rocketSentry;
/** A turret that fires all the time ({spin, firing} as the simulation sets them), or stands still. */
function sentry(S, kind, at, aim, fires = false) {
  const [x, y] = S.ahead(...at), s = { id: S.world.sentries.length + 900, x, y, kind, aim, life: 20, maxLife: 40, spin: fires ? 1 : 0, firing: fires, kills: 0, def: kind === 'gun' ? gunDef : rocketDef };
  S.world.sentries.push(s);
  if (fires) S.each((time, dt) => { if (time % (1 / 45) < dt) S.world.events.emit('sentryShot', { id: s.id, x, y, aim, kind, spin: 1 }); });
  return s;
}

export const UNITS = {
  lineup: {
    run(S) {
      const { x, y } = S.p;
      row(S, ['mite', 'leaper', 'beetle', 'spitter', 'bomber', 'charger', 'flyer', 'reaver'], 320);
      row(S, ['mortar', 'brood', 'nest', 'colossus'], 640, { walk: 15 });
      const [mx, my] = S.ahead(330, 330), mech = { kind: 'mech', x: mx, y: my, life: Infinity };
      S.world.pickups.push(mech);
      S.label('mech', mech, 70);
      ['trooper', 'launcher', 'walker', 'proxy'].forEach((type, i) => S.ally(type, S.ahead(300, -400 + i * 36)));
      if (query.has('side')) S.look([x - 60, 40, y - 100], [x - 60, 60, y - 500]); // at eye level, for silhouettes
      else S.look([x, 120, y + 40], [x, 40, y - 450]);
    },
  },
  close1: close(['mite', 'leaper', 'beetle', 'bomber']),
  close2: close(['spitter', 'charger', 'flyer']),
  close3: close(['reaver', 'mortar', 'brood'], 1.8),
  close4: close(['nest', 'colossus'], 3.2),
  /** ?types=mite,nest */
  close: close(list('types')),
  states: {
    run(S) {
      const { x, y } = S.p, states = { charger: 'windup', bomber: 'fuse', spitter: 'fire', leaper: 'windup', beetle: 'stun', reaver: 'charge', mite: 'flash' };
      Object.entries(states).forEach(([type, state], i) => {
        const e = S.enemy(type, S.ahead(260, -300 + i * 100), { facing: FACING });
        if (state === 'stun' || state === 'flash') S.each(() => Object.assign(e, state === 'stun' ? { stun: 3 } : { flash: 0.1 }));
        else Object.assign(e, { state, st: 1 });
        S.label(`${type}:${state}`, e);
      });
      S.look([x, 70, y - 60], [x, 20, y - 260]);
    },
  },
  deaths: {
    seconds: 2,
    run(S) {
      const { x, y } = S.p;
      row(S, ['mite', 'leaper', 'beetle', 'spitter', 'charger', 'flyer', 'reaver', 'brood'], 300, { walk: 0 })
        .forEach((e, i) => S.at(S.duration * (0.05 + 0.11 * i), () => killEnemy(S.world, e, 'player')));
      S.look([x, 110, y - 40], [x, 10, y - 330]);
    },
  },
  /** Allied machines shot down one after another, and a turret running out. */
  losses: {
    seconds: 2,
    run(S) {
      const { x, y } = S.p;
      Object.keys(ALLIES).forEach((type, i) => {
        const a = S.ally(type, S.ahead(200, -70 + i * 38), { facing: FACING, aim: FACING, fireT: 9 });
        S.label(type, a);
        S.at(S.duration * (0.05 + 0.25 * i), () => damageAlly(S.world, a, 1e6));
      });
      S.look([x, 50, y - 70], [x, 8, y - 215]);
    },
  },
  bigdeath: {
    seconds: 2,
    run(S) {
      const { x, y } = S.p;
      for (const [type, at] of [['colossus', [600, 0]], ['nest', [400, -300]], ['mortar', [380, 250]]]) {
        const e = S.enemy(type, S.ahead(...at));
        S.at(0.05, () => killEnemy(S.world, e, 'strike'));
      }
      S.look([x, 160, y + 80], [x, 60, y - 520]);
    },
  },
  allies: {
    run(S) {
      const { x, y } = S.p;
      S.drift = 0.1;
      ['trooper', 'launcher', 'walker', 'proxy', 'trooper', 'launcher'].forEach((type, i) => {
        const walks = i === 0 || i === 2, fires = i % 2 === 1;
        const a = S.ally(type, S.ahead(160, -150 + i * 60), { facing: FACING, aim: FACING, vx: walks ? 20 : 0, vy: walks ? 70 : 0 });
        S.each(() => { a.fireT = fires ? 0.02 : 5; });
        S.label(type + (fires ? ':fire' : walks ? ':walk' : ''), a);
      });
      sentry(S, 'gun', [280, -120], 1.2);
      sentry(S, 'rocket', [290, 60], 2.3);
      const [px, py] = S.ahead(260, 180);
      S.world.pickups.push({ kind: 'resupply', x: px, y: py, life: 20, maxLife: 30, def: STRIKES.resupply });
      S.look([x, 45, y - 40], [x, 15, y - 220]);
    },
  },
  /** Every allied machine from close by, seen from the front, or with ?face=3.4 from behind; ?far= sets the distance, ?act=fire|walk, ?types=proxy */
  robots: {
    run(S) {
      const { x, y } = S.p, types = query.has('types') ? list('types') : Object.keys(ALLIES), far = number('far', 80), act = query.get('act');
      const facing = SOUTH + number('face', 0.6), speed = act === 'walk' ? 60 : 0, gap = 32;
      types.forEach((type, i) => {
        const [ax, ay] = S.ahead(200, (i - (types.length - 1) / 2) * gap), vx = Math.cos(facing) * speed, vy = Math.sin(facing) * speed;
        const a = S.ally(type, [ax - vx * S.duration, ay - vy * S.duration], { facing, aim: facing, vx, vy, fireT: 9 });
        if (act === 'fire') S.each((time) => Object.assign(a, { fireT: time % 0.083, pose: 'shoot' }));
        S.label(type, a);
      });
      S.look([x, 22 + far * 0.12, y - 200 + far], [x, 17, y - 200]);
    },
  },
  /** A turret from close by: ?kind=gun|rocket, ?face=, ?far=, ?act=fire. */
  turret: {
    run(S) {
      const { x, y } = S.p, far = number('far', 75);
      sentry(S, query.get('kind') || 'gun', [120, 0], SOUTH + number('face', 0.7), query.get('act') === 'fire');
      S.look([x, 26 + far * 0.15, y - 120 + far], [x, 15, y - 120]);
    },
  },
  /** An opened supply station: ?life= seconds left. */
  station: {
    run(S) {
      const { x, y } = S.p, far = number('far', 190), [px, py] = S.ahead(200);
      const k = { id: 1, kind: 'resupply', x: px, y: py, life: number('life', 20), maxLife: 30, def: STRIKES.resupply };
      S.world.pickups.push(k);
      S.each((time, dt) => { k.life -= dt; });
      ['trooper', 'launcher'].forEach((type, i) => S.ally(type, S.ahead(200, -60 + i * 110)));
      S.look([x, number('high', 45), y - 200 + far], [x, 22, y - 200]);
    },
  },
  /** Machines at real speeds: walking, running, firing, backing away. ?zoom= */
  squad: {
    run(S) {
      const { x, y } = S.p, z = number('zoom', 1);
      squad(S, 150, 1.3);
      S.look([x - 40 + 30 * z, 20 + 12 * z, y - 150 + 130 * z], [x - 20 + 20 * z, 12, y - 170]);
    },
  },
  /** The same squad from the cockpit, or with ?mode=pilot from among them. */
  cockpit: {
    run(S) {
      squad(S, 130, 1.3);
      S.view.pitch = number('pitch', -0.12);
    },
  },
  /** The player's mech walking, seen from above: its shadow-only body should cast a walking mech's shadow. */
  selfshadow: {
    run(S) {
      const { x, y } = S.p;
      S.look([x + 120, 150, y + 160], [x, 0, y]);
      S.p.vx = 60;
    },
  },
};
