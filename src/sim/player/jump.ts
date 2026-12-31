import type { Input, Player, World, PlayerKit } from '../types.ts';
import type { Obstacle, GameMap } from '../terrain.ts';
// The player's feet off the ground: the jump, what it clears, what the feet come down on and what breaks under them.
// p.z is the height of the feet above the ground below. An obstacle whose top the feet can reach (`reach`) holds the player up;
// every other one keeps it out like a wall, both with the same radius, so nothing ever pushes it sideways off a top: whatever one gets above can be stood on, however high.
// Only what is `vital` (a building the night is about, too weak for a machine, or a stand with a gun on it) bears nobody: whoever comes down on it slides off (slideOff). Event: roofBarred {x, y, height}.
import { ABILITIES, PLATFORM, PLAYER, SURFACE } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { deckAt } from '../../core/flight/opening.ts';
import { explode, wreckObstacle } from '../combat.ts';
import { crushObstacles, footing, heightAt, stepMaterial, surfaceAt, vitalUnder } from '../terrain.ts';

const JUMP = PLAYER.jump, { leaps: LEAPS } = PLAYER.pilot.jump, SLAM = ABILITIES.slam;

/** Tops up to this height are ground to the player's feet. */
export const reach = (player: Player) => player.z + JUMP.step;

/** How high obstacle `o` stands over the ground at (x, y): one with a `crest` stands in a slope, its top level, as high as that. */
export const topAt = (
  map: GameMap, surface: { height: number; crest?: number }, worldX: number, worldY: number
) => (surface.crest === undefined ? surface.height : surface.crest - heightAt(map, worldX, worldY));
/** Is this such an obstacle, and its top no higher than `feet`? */
export const underFeet = (feet: number) => (obstacle: Obstacle) => obstacle.crest !== undefined && obstacle.crest <= feet;

/** Whether a dash still meets light machines and obstacles. */
export const isLow = (player: Player) => player.z < JUMP.low;

/** Is that a pilot in the air, with thrusters to steer by? */
export const inFlight = (player: Player) => player.mode === 'pilot' && player.air;

/** Take off when the key was pressed just now, or shortly before the feet came down; in the air a mech may boost itself up once more, and a pilot has a few leaps. */
export function takeOff(world: World, player: Player, kit: PlayerKit, input: Input, dt: number) {
  player.jumpT = input.jump ? JUMP.buffer : player.jumpT - dt;
  if (player.jumpT <= 0 || (!player.air && player.slips)) return; // on a face too steep to stand on there is nothing to push off from
  if (player.mode === 'pilot') return leap(world, player, kit, input);
  if (player.air && !mayBoost(world, player)) return;
  const boost = player.air;
  player.jumpT = 0;
  player.air = true;
  player.boosted = boost;
  player.vz = boost ? ABILITIES.airJump.speed : kit.jump.speed;
  player.perch = null;
  world.events.emit('jump', { x: player.x, y: player.y, mode: player.mode, height: player.z, boost });
}

/** One of the leaps that a pilot's thrusters have (p.thrusts), off the ground or in the air: the way that is held; else straight up from the ground, and ahead in the air. */
function leap(world: World, player: Player, kit: PlayerKit, { mx, my }: Input) {
  if (!player.thrusts) return;
  const magnitude = Math.hypot(mx, my), far = kit.jump.ahead!, [ux, uy] = magnitude > 0.1 ? [mx / magnitude, my / magnitude] : [Math.cos(player.aim), Math.sin(player.aim)];
  player.jumpT = 0;
  player.thrusts--;
  player.vz = Math.max(player.vz, kit.jump.speed);
  if (player.air || magnitude > 0.1) [player.vx, player.vy] = [ux * far, uy * far];
  player.air = true;
  player.perch = null;
  world.events.emit('jump', { x: player.x, y: player.y, mode: player.mode, height: player.z, boost: true });
}

const mayBoost = (world: World, player: Player) => player.mode === 'mech' && !player.boosted && world.abilities.has('airJump');

/** What the feet at (x, y) come down on, up to `limit` high: an obstacle, or the deck of a landing platform, which nothing else minds. */
function under(world: World, player: Player, limit: number) {
  const top = footing(world.map, player.x, player.y, player.radius, limit);
  let deck: { height: number } | null = null;
  for (const at of world.platforms) {
    const distance = Math.hypot(player.x - at.x, player.y - at.y);
    if (distance < PLATFORM.ramp) deck = { ...at, height: Math.max((deck as { height: number } | null)?.height ?? 0, deckAt(distance, PLATFORM)) };
  }
  return deck && deck.height > topOf(world, player, top) ? deck : top;
}

/** One step up or down: gravity in the air, small steps on foot, a fall where the footing ends. */
export function moveFeet(world: World, player: Player, kit: PlayerKit, dt: number) {
  const limit = reach(player);
  let below = under(world, player, limit);
  if (!player.air && player.z - topOf(world, player, below) > JUMP.step) {
    player.air = true;
    player.vz = 0;
  }
  if (player.air) {
    player.vz -= (player.vz > 0 ? kit.jump.gravity : kit.jump.fall) * dt;
    player.z += player.vz * dt;
    if (below && lands(world, player, below) && kit.jump.crush && breakUnderFoot(world, player, kit)) below = under(world, player, limit);
    if (!lands(world, player, below)) return;
    land(world, player, kit, topOf(world, player, below));
  } else player.z += clamp(topOf(world, player, below) - player.z, -JUMP.climb * dt, JUMP.climb * dt);
  player.perch = perchOf(below);
}

/** Set the player down at (x, y): on top of whatever low obstacle stands there. */
export function setDown(world: World, player: Player) {
  const below = under(world, player, JUMP.drop);
  player.perch = perchOf(below);
  player.z = topOf(world, player, below);
  player.vz = player.jumpT = 0;
  player.air = player.boosted = false;
  player.thrusts = LEAPS;
}

/** A roof that would not bear the player: it does not come to stand there but goes off it by the nearest edge, whatever it does. Before the obstacles push. */
export function slideOff(world: World, player: Player, dt: number) {
  const obstacle = vitalUnder(world.map, player.x, player.y, player.radius, reach(player));
  if (!obstacle || player.vz > 0 || player.z + player.vz * dt > obstacle.height) return;
  const cosine = Math.cos(obstacle.rot || 0), sine = Math.sin(obstacle.rot || 0), dx = player.x - obstacle.x, dy = player.y - obstacle.y, otherAlong = dx * cosine + dy * sine, across = dy * cosine - dx * sine, along = !obstacle.r && obstacle.hw! - Math.abs(otherAlong) < obstacle.hh! - Math.abs(across);
  const magnitude = Math.hypot(dx, dy) || 1, [nx, ny] = obstacle.r ? [dx / magnitude || 1, dy / magnitude] : along ? [
    cosine * (otherAlong < 0 ? -1 : 1), sine * (otherAlong < 0 ? -1 : 1)
  ] : [-sine * (across < 0 ? -1 : 1), cosine * (across < 0 ? -1 : 1)], out = player.vx * nx + player.vy * ny;
  if (out < JUMP.slide) { player.vx += nx * (JUMP.slide - out); player.vy += ny * (JUMP.slide - out); player.x += nx * (JUMP.slide - out) * dt; player.y += ny * (JUMP.slide - out) * dt; }
  player.z = obstacle.height;
  player.vz = 0;
  player.air = true;
  player.perch = null;
  barRoof(world, player, obstacle, obstacle.height);
}

/** `roof` does not bear the player, who hears of it once until its feet are on something else. */
export function barRoof(world: World, player: Player, roof: Player['barred'], height: number) {
  if (player.barred === roof) return;
  player.barred = roof;
  world.events.emit('roofBarred', { x: player.x, y: player.y, height });
}

/** The ground under the player is suddenly `by` lower: it falls. */
export function dropFeet(player: Player, by: number) {
  if (by <= JUMP.step) return;
  player.z += by;
  player.air = true;
  player.perch = null;
}

/** The obstacle one stands on, up which machines climb after one; a platform's flaps are no climb. */
type Feet = Obstacle | { height: number; crest?: number } | null;
const perchOf = (below: Feet) => (below && 'shape' in below ? below : null);
const topOf = ({ map }: World, player: Player, feet: Feet) => (feet ? topAt(map, feet, player.x, player.y) : 0);
const lands = (world: World, player: Player, under: Feet) => player.vz <= 0 && player.z <= topOf(world, player, under);

/** Light things and thin ones give way under a landing mech; what would blow up holds. */
function breakUnderFoot(world: World, player: Player, kit: PlayerKit) {
  const broken = crushObstacles(world.map, player.x, player.y, player.radius * JUMP.tread, kit.jump.crush, 'player', { spareFuel: true });
  for (const only of kit.jump.snaps) broken.push(...crushObstacles(world.map, player.x, player.y, player.radius, Infinity, 'player', { only }));
  for (const obstacle of broken) wreckObstacle(world, obstacle, 'player');
  return broken.length > 0;
}

function land(world: World, player: Player, kit: PlayerKit, top: number) {
  const impact = Math.min(1, -player.vz / kit.jump.speed);
  player.z = Math.max(player.z, top - JUMP.step, 0); // the rest of a tight jump is a small step up
  player.vz = 0;
  player.air = player.boosted = false;
  player.barred = null;
  player.thrusts = LEAPS;
  world.events.emit('land', { x: player.x, y: player.y, mode: player.mode, height: top, impact, surface: SURFACE[surfaceAt(world.map, player.x, player.y)],
    material: stepMaterial(world.map, player.x, player.y) });
  if (player.mode === 'mech' && impact >= SLAM.from && player.slamCd <= 0 && world.abilities.has('slam')) slam(world, player);
}

/** The crowd around a landing mech is thrown back. */
function slam(world: World, player: Player) {
  player.slamCd = SLAM.cooldown;
  explode(world, player.x, player.y, SLAM.radius, SLAM.damage, { ap: SLAM.ap, knock: SLAM.knock, source: 'stomp', friendly: false, owner: 'player' });
}
