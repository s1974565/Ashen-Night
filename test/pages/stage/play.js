// Scenarios that show a world as it is, or play it.
import { sendCarrier } from '../../../src/sim/carriers.ts';
import { killEnemy } from '../../../src/sim/combat.ts';
import { BREACH, CONVOY, ENEMIES, STRIKES, STRUCTURES, WEAPONS, TURRETS } from '../../../src/config/index.ts';
import { fillMagazine } from '../../../src/sim/player/guns.ts';
import { query, number } from '../../lib/scene.js';
import { NORTH, SOUTH } from './director.js';

const PACK = ['mite', 'mite', 'mite', 'mite', 'leaper', 'beetle', 'spitter', 'bomber', 'charger', 'flyer'];
const FIELD = 1.2; // radians: how wide the pack stands in front of the player

function pack({ enemy, p }, count, near, deep) {
  for (let i = 0; i < count; i++) {
    const a = NORTH + (Math.random() - 0.5) * FIELD, d = near + Math.sqrt(Math.random()) * deep;
    enemy(PACK[i % PACK.length], [p.x + Math.cos(a) * d, p.y + Math.sin(a) * d]);
  }
}

/** Calls ?strike= onto the point ?dist= ahead, toward the nearest machine. */
function callStrike(S, id) {
  const { world, p } = S, e = nearest(world), a = e ? Math.atan2(e.y - p.y, e.x - p.x) : NORTH, dist = number('dist', 380);
  const x = p.x + Math.cos(a) * dist, y = p.y + Math.sin(a) * dist;
  world.beacons.push({ id, x, y, tx: x, ty: y, dirX: Math.cos(a + FIELD), dirY: Math.sin(a + FIELD), landed: true, timer: STRIKES[id].delay, t: 0 });
  S.target = { x, y };
}

export function nearest({ enemies, player: p }) {
  let best = null, least = Infinity;
  for (const e of enemies) {
    const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (!e.dead && d < least) { least = d; best = e; }
  }
  return best;
}

export const PLAY = {
  /** Terrain, sky, weather and props from the player's place. */
  look: { map: 'sample', seconds: 0.4 },
  /** The real fight: ?enemies=, ?strike=, ?dist=, ?pitch=, ?fire=0, ?mode=pilot, ?gun= (WEAPONS). */
  sim: {
    map: '1', seconds: 2,
    run(S) {
      Object.assign(S, { live: true, fire: query.get('fire') !== '0' });
      S.view.pitch = number('pitch', -0.08);
      S.world.weapon = WEAPONS[query.get('gun')] ?? S.world.weapon;
      fillMagazine(S.world, S.p);
      pack(S, number('enemies', 40), 300, 400);
      if (query.has('strike')) S.at(0.2, () => callStrike(S, query.get('strike')));
    },
  },
  /** Machines around the player and a turret against the swarm: ?troopers=, ?launchers=, ?enemies=, ?turret=gun|rocket, ?overcharge=1, ?strike=, ?high= looks from above. */
  battle: {
    map: '1', seconds: 3,
    run(S) {
      const { world, p, ahead } = S;
      Object.assign(S, { live: true, fire: query.get('fire') !== '0' });
      S.view.pitch = number('pitch', -0.05);
      pack(S, number('enemies', 60), 330, 420);
      const stand = (type, n, far) => { for (let i = 0; i < n; i++) S.ally(type, ahead(far + (i % 2) * 40, (i - (n - 1) / 2) * 52)); };
      stand('trooper', number('troopers', 10), 110);
      stand('launcher', number('launchers', 3), 60);
      const [x, y] = ahead(150, number('side', 130)), kind = query.get('turret') || 'gun', def = TURRETS[kind === 'gun' ? 'gun' : 'rocket'];
      world.sentries.push({ id: 900, x, y, kind, aim: NORTH, life: def.life, maxLife: def.life, cd: 0, spin: 0, firing: false, kills: 0, target: null, def });
      if (query.has('strike')) S.at(0.2, () => callStrike(S, query.get('strike')));
      if (query.get('overcharge')) S.each(() => { p.overcharge = 10; });
      if (query.has('high')) S.look([p.x + 150, number('high'), p.y + 120], [p.x + 20, 10, p.y - 260]);
    },
  },
  /** Allies who carry guns against one that shows them a single soft spot, from the side: ?boss=colossus|massif, ?type=trooper, ?n=, ?far=, ?off= (how far beside the line of fire the view is). */
  softspot: {
    map: 'flat', seconds: 3,
    run(S) {
      const type = query.get('boss') || 'colossus', def = ENEMIES[type], far = number('far', 380), n = number('n', 10), off = number('off', far + def.height * 0.6);
      Object.assign(S, { live: true, fire: false });
      const e = S.enemy(type, S.ahead(far), { facing: SOUTH }), [x, y] = [e.x, e.y];
      for (let i = 0; i < n; i++) S.ally(query.get('type') || 'trooper', S.ahead(-10 + (i % 2) * 30, (i - (n - 1) / 2) * 30), { facing: NORTH, aim: NORTH });
      S.each(() => { // it stands still and does nothing; nobody else comes
        Object.assign(e, { x, y, vx: 0, vy: 0, facing: SOUTH, hp: e.maxHp, cds: { slam: 99, beam: 99, barrage: 99, summon: 99 } });
        S.world.enemies = S.world.enemies.filter((o) => o === e);
      });
      S.look([S.p.x + off, def.height * 0.45, S.p.y - far * 0.5], [S.p.x, def.height * 0.42, S.p.y - far * 0.5]);
    },
  },
  /** The player's rounds off the shell of a colossus ?far= ahead, from the seat; ?pitch= (0.6: at its eye). */
  bounce: {
    map: 'flat', seconds: 1.2,
    run(S) {
      const far = number('far', 500), e = S.enemy('colossus', S.ahead(far), { facing: SOUTH }), [x, y] = [e.x, e.y];
      Object.assign(S, { live: true, fire: true });
      S.view.pitch = number('pitch', 0.2);
      S.each(() => {
        Object.assign(e, { x, y, vx: 0, vy: 0, facing: SOUTH, hp: e.maxHp, cds: { slam: 99, beam: 99, barrage: 99, summon: 99 } });
        S.world.enemies = S.world.enemies.filter((o) => o === e);
      });
    },
  },
  /** The push of a breakthrough from above, ?walls= of them broken: ?high=, ?back= behind the newest camp. */
  push: {
    map: '6', seconds: 24,
    run(S) {
      const { world, p } = S;
      Object.assign(S, { live: true, fire: false });
      for (let i = 0; i < number('walls', 0); i++) S.at(0.1 + i * 0.1, () => world.breach.lines[i].gates[0].furnaces.forEach((f) => killEnemy(world, f, 'player')));
      S.each(() => { p.hp = p.maxHp; });
      const walls = number('walls', 0), { x, y } = walls ? world.breach.lines[walls - 1].gates[0] : BREACH.start;
      S.look([x + number('side', 120), number('high', 330), y + number('back', 420)], [x, 0, y - number('ahead', 200)]);
    },
  },
  /** A carrier bringing a tank to a place ?far= ahead. */
  carrier: {
    map: '1', seconds: 6,
    run(S) {
      Object.assign(S, { live: true, fire: false });
      const [x, y] = S.ahead(number('far', 520), 60);
      S.at(0, () => sendCarrier(S.world, 'tank', x, y, NORTH, 'hold'));
      S.each(() => { S.p.hp = S.p.maxHp; });
      if (query.has('high')) S.look([x + 420, number('high'), y + 420], [x, 120, y]);
      else S.watch(number('up', 0.12));
    },
  },
  /** Machines and turrets raising their guns at one ?enemy= ?far= ahead, seen from the side: ?ally=, ?turret=gun|rocket|light, ?near=. */
  gunnery: {
    map: '1', seconds: 5,
    run(S) {
      const { world, ahead } = S, ally = query.get('ally') || 'tank', kind = query.get('turret');
      Object.assign(S, { live: true, fire: false });
      const [x, y] = ahead(160, 0), e = S.enemy(query.get('enemy') || 'colossus', ahead(160 + number('far', 620), 40));
      if (kind) {
        const def = TURRETS[kind === 'rocket' ? 'rocket' : 'gun'];
        world.sentries.push({ id: 900, x, y, kind, town: kind === 'light', aim: NORTH, life: 99, maxLife: 99, ammo: 900, maxAmmo: 900, look: 0, cd: 0, spin: 0, firing: false, kills: 0, target: null, def });
      } else Object.assign(S.ally(ally, [x, y]), { mode: 'hold' });
      S.each(() => { S.p.hp = S.p.maxHp; if (e) e.hp = e.maxHp; });
      const near = number('near', 150);
      S.look([x + near, number('high', 60), y + near * 0.5], [x, number('at', 50), y - near * 0.4]);
    },
  },
  horde: {
    map: '1', seconds: 1,
    run(S) {
      Object.assign(S, { live: true, fire: true });
      pack(S, 600, 500, 900);
      S.enemy('reaver', S.ahead(900, -300));
      S.enemy('colossus', S.ahead(1500, 200));
    },
  },
  /** Every structure whole and nearly lost, a convoy with a lost truck, the wreck of the story. */
  things: {
    run(S) {
      const { world, ahead } = S;
      Object.keys(STRUCTURES).filter((kind) => kind !== 'truck').forEach((kind, i) => {
        for (const [far, left] of [[420, 1], [700, 0.2]]) {
          const [x, y] = ahead(far, (i - 1) * 260);
          world.structures.push({ kind, name: '', x, y, radius: STRUCTURES[kind].radius, hp: 100 * left, maxHp: 100, flash: 0 });
          S.label(`${kind} ${left * 100} %`, { x, y });
        }
      });
      for (let n = 0; n < 3; n++) {
        const [x, y] = ahead(220, (n - 1) * 130);
        const hull = n < CONVOY.armored.count ? CONVOY.armored.hull : CONVOY.hull;
        world.trucks.push({ kind: 'truck', x, y, hull, radius: STRUCTURES.truck.radius, hp: 800, maxHp: 800, state: n === 2 ? 'lost' : 'driving', heading: NORTH, v: 0, flash: 0, n });
      }
      const [x, y] = ahead(200, 330);
      world.wreck = { x, y, t: 1 };
      S.watch(-0.12, { eye: 110 });
    },
  },
  /** A new mech falling, seen from above. */
  drop: {
    map: '1', seconds: 1,
    run({ world, p }) {
      p.mode = 'dropping';
      world.respawn = { x: p.x, y: p.y, t: 2, total: 3 };
    },
  },
};
