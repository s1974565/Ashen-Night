// The player's feet off the ground: the jump, what it clears, what the feet come down on and what breaks under them.
// p.z is the height of the feet above the ground below. An obstacle whose top the feet can reach (`reach`) holds the player up;
// every other one keeps it out like a wall, both with the same radius, so nothing ever pushes it sideways off a top.
import { ABILITIES, PLAYER, SURFACE } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { explode, wreckObstacle } from '../combat.js';
import { crushObstacles, footing, stepMaterial, surfaceAt } from '../terrain.js';

const J = PLAYER.jump, SLAM = ABILITIES.slam;

/** Tops up to this height are ground to the player's feet. */
export const reach = (p) => Math.min(p.z + J.step, J.tallest);

/** Whether a dash still meets light machines and obstacles. */
export const isLow = (p) => p.z < J.low;

/** Take off when the key was pressed just now, or shortly before the feet came down; in the air a mech may boost itself up once more. */
export function takeOff(world, p, k, input, dt) {
  p.jumpT = input.jump ? J.buffer : p.jumpT - dt;
  if (p.jumpT <= 0 || (p.air && !mayBoost(world, p))) return;
  const boost = p.air;
  p.jumpT = 0;
  p.air = true;
  p.boosted = boost;
  p.vz = k.jump.speed * (boost ? ABILITIES.airJump.rise : 1);
  p.perch = null;
  world.events.emit('jump', { x: p.x, y: p.y, mode: p.mode, height: p.z, boost });
}

const mayBoost = (world, p) => p.mode === 'mech' && !p.boosted && world.abilities.has('airJump');

/** One step up or down: gravity in the air, small steps on foot, a fall where the footing ends. */
export function moveFeet(world, p, k, dt) {
  const limit = reach(p);
  let under = footing(world.map, p.x, p.y, p.radius, limit);
  if (!p.air && p.z - topOf(under) > J.step) {
    p.air = true;
    p.vz = 0;
  }
  if (p.air) {
    p.vz -= (p.vz > 0 ? k.jump.gravity : k.jump.fall) * dt;
    p.z += p.vz * dt;
    if (under && lands(p, under) && k.jump.crush && breakUnderFoot(world, p, k)) under = footing(world.map, p.x, p.y, p.radius, limit);
    if (!lands(p, under)) return;
    land(world, p, k, topOf(under));
  } else p.z += clamp(topOf(under) - p.z, -J.climb * dt, J.climb * dt);
  p.perch = under;
}

/** Set the player down at (x, y): on top of whatever low obstacle stands there. */
export function setDown(world, p) {
  p.perch = footing(world.map, p.x, p.y, p.radius, J.tallest);
  p.z = topOf(p.perch);
  p.vz = p.jumpT = 0;
  p.air = p.boosted = false;
}

const topOf = (o) => (o ? o.height : 0);
const lands = (p, under) => p.vz <= 0 && p.z <= topOf(under);

/** Light things give way under a landing mech; what would blow up holds. */
function breakUnderFoot(world, p, k) {
  const broken = crushObstacles(world.map, p.x, p.y, p.radius * J.tread, k.jump.crush, 'player', { spareFuel: true });
  for (const o of broken) wreckObstacle(world, o, 'player');
  return broken.length > 0;
}

function land(world, p, k, top) {
  const impact = Math.min(1, -p.vz / k.jump.speed);
  p.z = Math.max(p.z, top - J.step, 0); // the rest of a tight jump is a small step up
  p.vz = 0;
  p.air = p.boosted = false;
  world.events.emit('land', { x: p.x, y: p.y, mode: p.mode, height: top, impact, surface: SURFACE[surfaceAt(world.map, p.x, p.y)],
    material: stepMaterial(world.map, p.x, p.y) });
  if (p.mode === 'mech' && impact >= SLAM.from && p.slamCd <= 0 && world.abilities.has('slam')) slam(world, p);
}

/** The crowd around a landing mech is thrown back. */
function slam(world, p) {
  p.slamCd = SLAM.cooldown;
  explode(world, p.x, p.y, SLAM.radius, SLAM.damage, { ap: SLAM.ap, knock: SLAM.knock, source: 'stomp', friendly: false, owner: 'player' });
}
