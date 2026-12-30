import type { Mix, EnemyType, EnemyDef, Player, SpawnOptions, Enemy, World } from '../types.ts';
import type { Point } from '../../core/math.ts';
// The body of one machine: how it is made and the small questions every part of the swarm asks about it.
import { ENEMIES, ENEMY_AI as AI, GIANT } from '../../config/index.ts';
import { objDist } from '../../core/geom.ts';
import { TAU, angleDiff, clamp, dist2 } from '../../core/math.ts';
import { growScutes } from '../combat.ts';
import { domeOver, outsideDomes } from '../domes.ts';
import { sharedOut } from '../kinds.ts';
import { lureOf } from '../lure.ts';
import { overlapsObstacle, resolveObstacles } from '../terrain.ts';
import { takeStance } from './stance.ts';

export const roll = (world: World, [minimum, maximum]: readonly number[]) => world.rng.range(minimum, maximum);
export const radiusOf = (target: Point & { radius?: number }) => target.radius ?? AI.allyRadius;
export const restState = (def: EnemyDef) => (def.static ? 'idle' : 'move');
export const airborne = (enemy: Enemy, def: EnemyDef) => !def.flying && enemy.z > 0;
export const isBig = (def: EnemyDef) => def.radius >= AI.bigRadius;

/** A machine `reach` from the obstacle the player stands on, and not far from the player: close enough to climb at it. */
export const climbs = (player: Player, enemy: Enemy, reach: number) => !!player.perch && dist2(enemy.x, enemy.y, player.x, player.y) < (reach + player.radius + AI.climbReach) ** 2
  && objDist(player.perch, enemy.x, enemy.y) < reach;

export function setState(enemy: Enemy, state: string, time = 0) {
  enemy.state = state;
  enemy.st = time;
  enemy.stT = time;
}

export function turnToward(enemy: Enemy, ang: number, step: number) {
  enemy.facing += clamp(angleDiff(enemy.facing, ang), -step, step);
}

/** × what the kill of one pays who sets off now (a colossus: without the worth of the mission): the more of them the player has set to come the less each counts, so that the same share of a night pays the same, whatever the setting; and the `worth` of the mission. */
export const worthNow = (world: World) => (world.mission.worth ?? 1) / world.swarm;

/** What is left of a small group of a `mix` (kinds.ts) at the player's setting: never nobody. */
export const handful = (world: World, count: number, mix?: Mix) => Math.max(1, Math.round(count * world.swarm * (mix ? sharedOut(world, mix).per : 1)));

/** How many machines the field takes at once at the player's setting, and how many more. */
export const fieldRoom = (world: World) => Math.round(AI.maxAlive * world.swarm);
export const roomLeft = (world: World) => Math.max(0, fieldRoom(world) - world.enemies.length);

/**
 * Spawn one machine of `type` at (x, y). opts: {emerge (s climbing out of the ground: no moves, no contact),
 * flank (+1 / -1: arcs around its target from that side), march (in step with its pack until it is close),
 * post (the base it stands guard at: it does nothing until that wakes), abroad (beyond the border, on its way in),
 * grudge (s it goes for the player, however far off), pay (× what its kill pays),
 * walked (it came on its own feet and was seen before: nothing announces it), from (the machine it comes out of),
 * asleep (it lies out there and is nobody's business yet: not among world.enemies until it is woken, `wake`),
 * worth (× what its kill pays, `worthNow` by default)}.
 */
export function spawnEnemy(
  world: World, type: EnemyType, worldX: number, worldY: number,
  { emerge = 0, flank = 0, march = false, post = null, abroad = false, walked = false, from = null, asleep = false, worth, grudge = 0, pay = 1 }: SpawnOptions = {}
): Enemy {
  const def = ENEMIES[type];
  if (world.domes.length && !def.static && !(from && domeOver(world, from.x, from.y))) [worldX, worldY] = outsideDomes(world, worldX, worldY, def.radius);
  const rng = world.rng;
  const hp = def.hp * world.diff.enemyHp;
  const enemy: Enemy = {
    id: world.nextId++, type, x: worldX, y: worldY, z: def.flying ? roll(world, def.altitude!) : 0,
    vx: 0, vy: 0, kx: 0, ky: 0, facing: rng.next() * TAU, hp, maxHp: hp,
    guard: type === GIANT.enemy ? { left: GIANT.guard.burst, at: world.time } : null, // how much of its hull a blast can take now (combat/damage.ts)
    dead: false, spent: false, flash: 0, slow: 1, rapt: 0, stun: 0, stunned: false, bare: 0, // bare: s its armour is still thinned (an EMP)
    felledBy: null, glanced: false, blocked: null, burns: null, through: null, batters: null, atWall: false, // who dealt the last blow, whether a round has bounced off it, what is in its way, what it has come to burn down (director/cutters.ts), the hole in a wall it has to take (director/holdout.ts), the way [x, y] to the wall it runs at, whether it leans on one (director/wallwear.ts)
    told: null, // the hazard of the run it is about to make (enemies/runs.ts)
    state: restState(def), st: 0, stT: 0, cd: roll(world, AI.firstAttack), atkCd: 0,
    spawnT: def.spawnEvery ? def.spawnEvery * rng.next() : 0,
    target: null, tk: 'player', grip: null, gripAt: 0, wall: null, sees: false, retarget: 0, dirX: 1, dirY: 0, tx: worldX, ty: worldY, sx: worldX, sy: worldY, airT: 0, shots: 0,
    orbit: rng.chance(0.5) ? 1 : -1, wob: rng.next() * 10, hits: def.dashDamage ? [] : null, cds: null,
    worth: def.static || type === GIANT.enemy ? 1 : def.boss ? 1 / world.swarm : (worth ?? worthNow(world)) * pay,
    lure: def.static || def.boss || post || grudge ? null : lureOf(world, worldX, worldY), // the old position that draws it (sim/lure.ts)
    grudge: world.time + grudge, // until then it goes for the player and nobody else
    // of a base's core: how slowly it breeds, what, and whether furnaces keep a screen over it; of anyone: standing in a shield (sim/shields.ts)
    flank, emerge, march, post, breed: 1, brood: null, screened: false, sheltered: false,
    within: domeOver(world, worldX, worldY), // the player's dome it is in (sim/domes.ts)
    // of the giant and who walks in with it: where it is, the site it stands at, slabs of its hull it has lost
    scutes: growScutes(def, world.diff.enemyHp), // a nest's plates (combat/scutes.ts)
    prowl: null, // the way it takes before it has seen anybody (director/nests.ts, director/giant.ts)
    abroad, walked, gait: 1, party: null, siege: null, after: null, minds: 0, site: null, row: null, headway: null, rests: 0, leant: -Infinity, waits: null, onGround: null, // whom it goes for, and how far it gets (stands.ts)
    slabs: 0, stance: null, // how it holds itself, of those that are met by their shape (stance.ts)
    whole: false, // it comes up out of the ground altogether, not from where half of it lay to be seen (breakOut)
    scales: false, // after a player up on a slope (movement.ts)
    foughtAt: -Infinity, // when the player last hit it (engage, combat/damage.ts)
    cover: def.cover ? rng.chance(def.cover.chance) : false, coverT: 0, covered: false, cx: worldX, cy: worldY,
  };
  if (enemy.emerge > 0) setState(enemy, 'emerge', enemy.emerge);
  if (def.boss) enemy.cds = { ...AI.bossFirst };
  if (def.static) resolveObstacles(world.map, enemy, def.radius); // emplacements never sit inside a building
  if (asleep) enemy.state = 'lie';
  takeStance(world, enemy);
  return asleep ? enemy : wake(world, enemy);
}

/** From now on it is one of the swarm on the field. */
export function wake(world: World, enemy: Enemy): Enemy {
  world.enemies.push(enemy);
  if (isBig(ENEMIES[enemy.type])) world.bigEnemies.push(enemy);
  if (!enemy.walked) world.events.emit('spawn', { x: enemy.x, y: enemy.y, enemy: enemy.type });
  return enemy;
}

/** The same for what comes out of a shell or another machine, wherever that is: nobody comes out inside rock or a house. */
export function spawnBeside(world: World, type: EnemyType, worldX: number, worldY: number, opts?: SpawnOptions) {
  if (!overlapsObstacle(world.map, worldX, worldY, 1)) spawnEnemy(world, type, worldX, worldY, opts);
}

// Giants on their way up out of the ground where nobody saw them lie (world.rising). Until one stands it is nobody's business: not among world.enemies, so that nothing aims at it, hits it or is pushed by it, and it does nothing itself.

/** One breaks out of the ground at (x, y) within t s and is one of the swarm from then on. more: what is set on it. Emits `giantRises {x, y, t, whole}`. */
export function breakOut(world: World, type: EnemyType, { x: worldX, y: worldY, abroad = false }: Point & { abroad?: boolean }, time: number, more?: Partial<Enemy>) {
  const enemy = Object.assign(spawnEnemy(world, type, worldX, worldY, { abroad, walked: true, asleep: true }), { whole: true }, more);
  setState(enemy, 'rise', time);
  world.rising.push(enemy);
  world.events.emit('giantRises', { x: worldX, y: worldY, t: time, whole: true });
  return enemy;
}

/** Every step: whoever is up joins the others. */
export function updateRising(world: World, dt: number) {
  world.rising = world.rising.filter((enemy) => {
    if (enemy.dead) return false;
    enemy.st -= dt;
    if (enemy.st > 0) return true;
    setState(enemy, 'move');
    wake(world, enemy);
    return false;
  });
}
