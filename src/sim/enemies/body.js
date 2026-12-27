// The body of one machine: how it is made and the small questions every part of the swarm asks about it.
import { ENEMIES, ENEMY_AI as AI } from '../../config/index.js';
import { objDist } from '../../core/geom.js';
import { TAU, angleDiff, clamp, dist2 } from '../../core/math.js';
import { resolveObstacles } from '../terrain.js';

export const roll = (world, [a, b]) => world.rng.range(a, b);
export const radiusOf = (t) => t.radius ?? AI.allyRadius;
export const restState = (def) => (def.static ? 'idle' : 'move');
export const airborne = (e, def) => !def.flying && e.z > 0;
export const isBig = (def) => def.radius >= AI.bigRadius;

/** A machine `reach` from the obstacle the player stands on, and not far from the player: close enough to climb at it. */
export const climbs = (p, e, reach) => !!p.perch && dist2(e.x, e.y, p.x, p.y) < (reach + p.radius + AI.climbReach) ** 2
  && objDist(p.perch, e.x, e.y) < reach;

export function setState(e, state, t = 0) {
  e.state = state;
  e.st = t;
  e.stT = t;
}

export function turnToward(e, ang, step) {
  e.facing += clamp(angleDiff(e.facing, ang), -step, step);
}

/** What is left of a small group at the player's setting: never nobody. */
export const handful = (world, n) => Math.max(1, Math.round(n * world.swarm));

/** Machines the field still has room for (performance budget). */
export const roomLeft = (world) => Math.max(0, Math.round(AI.maxAlive * Math.min(1, world.swarm)) - world.enemies.length);

/**
 * Spawn one machine of `type` at (x, y). opts: {emerge (s climbing out of the ground: no moves, no contact),
 * flank (+1 / -1: arcs around its target from that side), march (in step with its pack until it is close),
 * post (the base it stands guard at: it does nothing until that wakes), abroad (beyond the border, on its way in),
 * worth (× what its kill pays: where the player has set fewer to come, each counts for more, so that a night pays the same; and
 * the `worth` of the mission)}.
 */
export function spawnEnemy(world, type, x, y, { emerge = 0, flank = 0, march = false, post = null, abroad = false, worth } = {}) {
  const def = ENEMIES[type];
  const rng = world.rng;
  const hp = def.hp * world.diff.enemyHp * (def.boss ? world.bossHpMult : 1);
  const e = {
    id: world.nextId++, type, x, y, z: def.flying ? roll(world, def.altitude) : 0,
    vx: 0, vy: 0, kx: 0, ky: 0, facing: rng.next() * TAU, hp, maxHp: hp,
    // s it is still bare (a resonance field) and on fire, s since the last bite, how hard; its fire (combat/burning.js), how often that
    // still leaps on and s until it does
    dead: false, spent: false, flash: 0, slow: 1, stun: 0, stunned: false, bare: 0, burn: 0, burnT: 0, burnDps: 0,
    burnBy: null, burnLeaps: 0, burnNext: 0,
    blocked: null,
    state: restState(def), st: 0, stT: 0, cd: roll(world, AI.firstAttack), atkCd: 0,
    spawnT: def.spawnEvery ? def.spawnEvery * rng.next() : 0,
    target: null, tk: 'player', retarget: 0, dirX: 1, dirY: 0, tx: x, ty: y, sx: x, sy: y, airT: 0, shots: 0,
    orbit: rng.chance(0.5) ? 1 : -1, wob: rng.next() * 10, hits: def.dashDamage ? [] : null, cds: null,
    worth: def.static || def.boss ? 1 : worth ?? (world.mission.worth ?? 1) / Math.min(1, world.swarm),
    // of a base's core: how slowly it breeds, what, and whether furnaces keep a screen over it; of anyone: standing in a shield (sim/shields.js)
    flank, emerge, march, post, breed: 1, brood: null, screened: false, sheltered: false,
    // of the giant and who walks in with it: where it is, the site it stands at, slabs of its hull it has lost and armour levels gone with them
    abroad, siege: null, slabs: 0, shed: 0,
    foughtAt: -Infinity, // when the player last hit it (engage, combat/damage.js)
    cover: def.cover ? rng.chance(def.cover.chance) : false, coverT: 0, covered: false, cx: x, cy: y,
  };
  if (e.emerge > 0) setState(e, 'emerge', e.emerge);
  if (def.boss) e.cds = { ...AI.bossFirst };
  if (def.static) resolveObstacles(world.map, e, def.radius); // emplacements never sit inside a building
  world.enemies.push(e);
  if (isBig(def)) world.bigEnemies.push(e);
  world.events.emit('spawn', { x, y, enemy: type });
  return e;
}
