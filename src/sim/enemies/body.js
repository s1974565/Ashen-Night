// The body of one machine: how it is made and the small questions every part of the swarm asks about it.
import { ENEMIES, ENEMY_AI as AI, GIANT } from '../../config/index.js';
import { objDist } from '../../core/geom.js';
import { TAU, angleDiff, clamp, dist2 } from '../../core/math.js';
import { growScutes } from '../combat.js';
import { domeOver, outsideDomes } from '../domes.js';
import { sharedOut } from '../kinds.js';
import { lureOf } from '../lure.js';
import { overlapsObstacle, resolveObstacles } from '../terrain.js';
import { takeStance } from './stance.js';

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

/** × what the kill of one pays who sets off now (a colossus: without the worth of the mission): the more of them the player has set to come the less each counts, so that the same share of a night pays the same, whatever the setting; and the `worth` of the mission. */
export const worthNow = (world) => (world.mission.worth ?? 1) / world.swarm;

/** What is left of a small group of a `mix` (kinds.js) at the player's setting: never nobody. */
export const handful = (world, n, mix) => Math.max(1, Math.round(n * world.swarm * (mix ? sharedOut(world, mix).per : 1)));

/** How many machines the field takes at once at the player's setting, and how many more. */
export const fieldRoom = (world) => Math.round(AI.maxAlive * world.swarm);
export const roomLeft = (world) => Math.max(0, fieldRoom(world) - world.enemies.length);

/**
 * Spawn one machine of `type` at (x, y). opts: {emerge (s climbing out of the ground: no moves, no contact),
 * flank (+1 / -1: arcs around its target from that side), march (in step with its pack until it is close),
 * post (the base it stands guard at: it does nothing until that wakes), abroad (beyond the border, on its way in),
 * grudge (s it goes for the player, however far off), pay (× what its kill pays),
 * walked (it came on its own feet and was seen before: nothing announces it), from (the machine it comes out of),
 * asleep (it lies out there and is nobody's business yet: not among world.enemies until it is woken, `wake`),
 * worth (× what its kill pays, `worthNow` by default)}.
 */
export function spawnEnemy(world, type, x, y, { emerge = 0, flank = 0, march = false, post = null, abroad = false, walked = false, from = null, asleep = false, worth, grudge = 0, pay = 1 } = {}) {
  const def = ENEMIES[type];
  if (world.domes.length && !def.static && !(from && domeOver(world, from.x, from.y))) [x, y] = outsideDomes(world, x, y, def.radius);
  const rng = world.rng;
  const hp = def.hp * world.diff.enemyHp;
  const e = {
    id: world.nextId++, type, x, y, z: def.flying ? roll(world, def.altitude) : 0,
    vx: 0, vy: 0, kx: 0, ky: 0, facing: rng.next() * TAU, hp, maxHp: hp,
    guard: type === GIANT.enemy ? { left: GIANT.guard.burst, at: world.time } : null, // how much of its hull a blast can take now (combat/damage.js)
    dead: false, spent: false, flash: 0, slow: 1, rapt: 0, stun: 0, stunned: false, bare: 0, // bare: s its armour is still thinned (an EMP)
    felledBy: null, glanced: false, blocked: null, burns: null, through: null, batters: null, atWall: false, // who dealt the last blow, whether a round has bounced off it, what is in its way, what it has come to burn down (director/cutters.js), the hole in a wall it has to take (director/holdout.js), the way [x, y] to the wall it runs at, whether it leans on one (director/wallwear.js)
    told: null, // the hazard of the run it is about to make (enemies/runs.js)
    state: restState(def), st: 0, stT: 0, cd: roll(world, AI.firstAttack), atkCd: 0,
    spawnT: def.spawnEvery ? def.spawnEvery * rng.next() : 0,
    target: null, tk: 'player', grip: null, gripAt: 0, wall: null, sees: false, retarget: 0, dirX: 1, dirY: 0, tx: x, ty: y, sx: x, sy: y, airT: 0, shots: 0,
    orbit: rng.chance(0.5) ? 1 : -1, wob: rng.next() * 10, hits: def.dashDamage ? [] : null, cds: null,
    worth: def.static || type === GIANT.enemy ? 1 : def.boss ? 1 / world.swarm : (worth ?? worthNow(world)) * pay,
    lure: def.static || def.boss || post || grudge ? null : lureOf(world, x, y), // the old position that draws it (sim/lure.js)
    grudge: world.time + grudge, // until then it goes for the player and nobody else
    // of a base's core: how slowly it breeds, what, and whether furnaces keep a screen over it; of anyone: standing in a shield (sim/shields.js)
    flank, emerge, march, post, breed: 1, brood: null, screened: false, sheltered: false,
    within: domeOver(world, x, y), // the player's dome it is in (sim/domes.js)
    // of the giant and who walks in with it: where it is, the site it stands at, slabs of its hull it has lost
    scutes: growScutes(def, world.diff.enemyHp), // a nest's plates (combat/scutes.js)
    prowl: null, // the way it takes before it has seen anybody (director/nests.js, giant.js)
    abroad, walked, gait: 1, party: null, siege: null, after: null, minds: 0, site: null, row: null, headway: null, rests: 0, leant: -Infinity, waits: null, onGround: null, // whom it goes for, and how far it gets (stands.js)
    slabs: 0, stance: null, // how it holds itself, of those that are met by their shape (stance.js)
    whole: false, // it comes up out of the ground altogether, not from where half of it lay to be seen (rising.js)
    scales: false, // after a player up on a slope (movement.js)
    foughtAt: -Infinity, // when the player last hit it (engage, combat/damage.js)
    cover: def.cover ? rng.chance(def.cover.chance) : false, coverT: 0, covered: false, cx: x, cy: y,
  };
  if (e.emerge > 0) setState(e, 'emerge', e.emerge);
  if (def.boss) e.cds = { ...AI.bossFirst };
  if (def.static) resolveObstacles(world.map, e, def.radius); // emplacements never sit inside a building
  if (asleep) e.state = 'lie';
  takeStance(world, e);
  return asleep ? e : wake(world, e);
}

/** From now on it is one of the swarm on the field. */
export function wake(world, e) {
  world.enemies.push(e);
  if (isBig(ENEMIES[e.type])) world.bigEnemies.push(e);
  if (!e.walked) world.events.emit('spawn', { x: e.x, y: e.y, enemy: e.type });
  return e;
}

/** The same for what comes out of a shell or another machine, wherever that is: nobody comes out inside rock or a house. */
export function spawnBeside(world, type, x, y, opts) {
  if (!overlapsObstacle(world.map, x, y, 1)) spawnEnemy(world, type, x, y, opts);
}
