// The player's feet off the ground: the jump, what it clears, what the feet come down on and what breaks under them.
// p.z is the height of the feet above the ground below. An obstacle whose top the feet can reach (`reach`) holds the player up;
// every other one keeps it out like a wall, both with the same radius, so nothing ever pushes it sideways off a top: whatever one gets above can be stood on, however high.
// Only what is `vital` (a building the night is about, too weak for a machine, or a stand with a gun on it) bears nobody: whoever comes down on it slides off (slideOff). Event: roofBarred {x, y, height}.
import { ABILITIES, PLATFORM, PLAYER, SURFACE } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { deckAt } from '../../core/opening.js';
import { explode, wreckObstacle } from '../combat.js';
import { crushObstacles, footing, heightAt, stepMaterial, surfaceAt, vitalUnder } from '../terrain.js';

const J = PLAYER.jump, { leaps: LEAPS } = PLAYER.pilot.jump, SLAM = ABILITIES.slam;

/** Tops up to this height are ground to the player's feet. */
export const reach = (p) => p.z + J.step;

/** How high obstacle `o` stands over the ground at (x, y): one with a `crest` stands in a slope, its top level, as high as that. */
export const topAt = (map, o, x, y) => (o.crest === undefined ? o.height : o.crest - heightAt(map, x, y));
/** Is this such an obstacle, and its top no higher than `feet`? */
export const underFeet = (feet) => (o) => o.crest <= feet;

/** Whether a dash still meets light machines and obstacles. */
export const isLow = (p) => p.z < J.low;

/** Is that a pilot in the air, with thrusters to steer by? */
export const inFlight = (p) => p.mode === 'pilot' && p.air;

/** Take off when the key was pressed just now, or shortly before the feet came down; in the air a mech may boost itself up once more, and a pilot has a few leaps. */
export function takeOff(world, p, k, input, dt) {
  p.jumpT = input.jump ? J.buffer : p.jumpT - dt;
  if (p.jumpT <= 0 || (!p.air && p.slips)) return; // on a face too steep to stand on there is nothing to push off from
  if (p.mode === 'pilot') return leap(world, p, k, input);
  if (p.air && !mayBoost(world, p)) return;
  const boost = p.air;
  p.jumpT = 0;
  p.air = true;
  p.boosted = boost;
  p.vz = k.jump.speed * (boost ? ABILITIES.airJump.rise : 1);
  p.perch = null;
  world.events.emit('jump', { x: p.x, y: p.y, mode: p.mode, height: p.z, boost });
}

/** One of the leaps that a pilot's thrusters have (p.thrusts), off the ground or in the air: the way that is held; else straight up from the ground, and ahead in the air. */
function leap(world, p, k, { mx, my }) {
  if (!p.thrusts) return;
  const l = Math.hypot(mx, my), far = k.jump.ahead, [ux, uy] = l > 0.1 ? [mx / l, my / l] : [Math.cos(p.aim), Math.sin(p.aim)];
  p.jumpT = 0;
  p.thrusts--;
  p.vz = Math.max(p.vz, k.jump.speed);
  if (p.air || l > 0.1) [p.vx, p.vy] = [ux * far, uy * far];
  p.air = true;
  p.perch = null;
  world.events.emit('jump', { x: p.x, y: p.y, mode: p.mode, height: p.z, boost: true });
}

const mayBoost = (world, p) => p.mode === 'mech' && !p.boosted && world.abilities.has('airJump');

/** What the feet at (x, y) come down on, up to `limit` high: an obstacle, or the deck of a landing platform, which nothing else minds. */
function under(world, p, limit) {
  const top = footing(world.map, p.x, p.y, p.radius, limit);
  let deck = null;
  for (const at of world.platforms) {
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    if (d < PLATFORM.ramp) deck = { ...at, height: Math.max(deck?.height ?? 0, deckAt(d, PLATFORM)) };
  }
  return deck && deck.height > topOf(world, p, top) ? deck : top;
}

/** One step up or down: gravity in the air, small steps on foot, a fall where the footing ends. */
export function moveFeet(world, p, k, dt) {
  const limit = reach(p);
  let below = under(world, p, limit);
  if (!p.air && p.z - topOf(world, p, below) > J.step) {
    p.air = true;
    p.vz = 0;
  }
  if (p.air) {
    p.vz -= (p.vz > 0 ? k.jump.gravity : k.jump.fall) * dt;
    p.z += p.vz * dt;
    if (below && lands(world, p, below) && k.jump.crush && breakUnderFoot(world, p, k)) below = under(world, p, limit);
    if (!lands(world, p, below)) return;
    land(world, p, k, topOf(world, p, below));
  } else p.z += clamp(topOf(world, p, below) - p.z, -J.climb * dt, J.climb * dt);
  p.perch = perchOf(below);
}

/** Set the player down at (x, y): on top of whatever low obstacle stands there. */
export function setDown(world, p) {
  const below = under(world, p, J.drop);
  p.perch = perchOf(below);
  p.z = topOf(world, p, below);
  p.vz = p.jumpT = 0;
  p.air = p.boosted = false;
  p.thrusts = LEAPS;
}

/** A roof that would not bear the player: it does not come to stand there but goes off it by the nearest edge, whatever it does. Before the obstacles push. */
export function slideOff(world, p, dt) {
  const o = vitalUnder(world.map, p.x, p.y, p.radius, reach(p));
  if (!o || p.vz > 0 || p.z + p.vz * dt > o.height) return;
  const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0), dx = p.x - o.x, dy = p.y - o.y, u = dx * c + dy * s, v = dy * c - dx * s, along = !o.r && o.hw - Math.abs(u) < o.hh - Math.abs(v);
  const l = Math.hypot(dx, dy) || 1, [nx, ny] = o.r ? [dx / l || 1, dy / l] : along ? [c * (u < 0 ? -1 : 1), s * (u < 0 ? -1 : 1)] : [-s * (v < 0 ? -1 : 1), c * (v < 0 ? -1 : 1)], out = p.vx * nx + p.vy * ny;
  if (out < J.slide) { p.vx += nx * (J.slide - out); p.vy += ny * (J.slide - out); p.x += nx * (J.slide - out) * dt; p.y += ny * (J.slide - out) * dt; }
  p.z = o.height;
  p.vz = 0;
  p.air = true;
  p.perch = null;
  barRoof(world, p, o, o.height);
}

/** `roof` does not bear the player, who hears of it once until its feet are on something else. */
export function barRoof(world, p, roof, height) {
  if (p.barred === roof) return;
  p.barred = roof;
  world.events.emit('roofBarred', { x: p.x, y: p.y, height });
}

/** The ground under the player is suddenly `by` lower: it falls. */
export function dropFeet(p, by) {
  if (by <= J.step) return;
  p.z += by;
  p.air = true;
  p.perch = null;
}

/** The obstacle one stands on, up which machines climb after one; a platform's flaps are no climb. */
const perchOf = (below) => (below && 'shape' in below ? below : null);
const topOf = ({ map }, p, o) => (o ? topAt(map, o, p.x, p.y) : 0);
const lands = (world, p, under) => p.vz <= 0 && p.z <= topOf(world, p, under);

/** Light things and thin ones give way under a landing mech; what would blow up holds. */
function breakUnderFoot(world, p, k) {
  const broken = crushObstacles(world.map, p.x, p.y, p.radius * J.tread, k.jump.crush, 'player', { spareFuel: true });
  for (const only of k.jump.snaps) broken.push(...crushObstacles(world.map, p.x, p.y, p.radius, Infinity, 'player', { only }));
  for (const o of broken) wreckObstacle(world, o, 'player');
  return broken.length > 0;
}

function land(world, p, k, top) {
  const impact = Math.min(1, -p.vz / k.jump.speed);
  p.z = Math.max(p.z, top - J.step, 0); // the rest of a tight jump is a small step up
  p.vz = 0;
  p.air = p.boosted = false;
  p.barred = null;
  p.thrusts = LEAPS;
  world.events.emit('land', { x: p.x, y: p.y, mode: p.mode, height: top, impact, surface: SURFACE[surfaceAt(world.map, p.x, p.y)],
    material: stepMaterial(world.map, p.x, p.y) });
  if (p.mode === 'mech' && impact >= SLAM.from && p.slamCd <= 0 && world.abilities.has('slam')) slam(world, p);
}

/** The crowd around a landing mech is thrown back. */
function slam(world, p) {
  p.slamCd = SLAM.cooldown;
  explode(world, p.x, p.y, SLAM.radius, SLAM.damage, { ap: SLAM.ap, knock: SLAM.knock, source: 'stomp', friendly: false, owner: 'player' });
}
