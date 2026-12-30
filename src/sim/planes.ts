import type { Position, JetDef, World, FlightRun } from './types.ts';
import type { Point } from '../core/math.ts';
// How high the planes of a strike fly, and how their bombs fall: over the ground, the swarm's roof, every giant and tower on their way, in, over the lane and out.
// Shared by the simulation, the pictures and the sound.
import { ENEMIES, FLIGHT } from '../config/index.ts';
import { TAU, lerp } from '../core/math.ts';
import { roofOver } from '../core/world/roof.ts';
import { underRoof } from './roof.ts';
import { jetRun } from './salvo.ts';
import { heightAt, obstaclesNear } from './terrain.ts';

const FLIGHT_RULES = FLIGHT;

/** The top of whatever stands on the ground at (x, y), absolute. */
function topAt(world: World, worldX: number, worldY: number) {
  const ground = heightAt(world.map, worldX, worldY);
  let top = underRoof(world, worldX, worldY) ? Math.max(ground, roofOver(worldX, worldY)) : ground;
  obstaclesNear(world.map, worldX, worldY, FLIGHT_RULES.beside, (obstacle) => { top = Math.max(top, ground + obstacle.height); });
  return top;
}

/** The absolute height at which the planes of a run (jetRun of sim/salvo.ts) over the map fly, level: `over` its craft's height over the ground, and `clear` of all that stands there. */
export function runTop(world: World, { x0, y0, x1, y1, dur }: FlightRun, craft: string) {
  const over = FLIGHT_RULES.altitude[craft as keyof typeof FLIGHT_RULES.altitude], past = FLIGHT_RULES.beyond / dur;
  let top = -Infinity;
  for (let index = 0; index <= FLIGHT_RULES.looks; index++) {
    const progress = lerp(-past, 1 + past, index / FLIGHT_RULES.looks), worldX = lerp(x0, x1, progress), worldY = lerp(y0, y1, progress);
    top = Math.max(top, topAt(world, worldX, worldY) + FLIGHT_RULES.clear, progress < 0 || progress > 1 ? -Infinity : heightAt(world.map, worldX, worldY) + over);
  }
  for (const progress of [0, 1]) for (let index = 0; index < FLIGHT_RULES.bearings; index++) { // where they turn, off either end
    const angle = (index / FLIGHT_RULES.bearings) * TAU;
    top = Math.max(top, heightAt(world.map, lerp(x0, x1, progress) + Math.cos(angle) * FLIGHT_RULES.turn, lerp(y0, y1, progress) + Math.sin(angle) * FLIGHT_RULES.turn) + FLIGHT_RULES.clear);
  }
  for (const enemy of world.enemies) { // the planes come in from far off and turn over the whole field
    const height = (enemy.z || 0) + (enemy.height ?? ENEMIES[enemy.type].height) * FLIGHT_RULES.crown;
    if (height >= FLIGHT_RULES.tall && !enemy.dead) top = Math.max(top, heightAt(world.map, enemy.x, enemy.y) + height + FLIGHT_RULES.clear);
  }
  return top;
}

/** The same for the first pass of a strike of `def` thrown at (x, y) along (dirX, dirY): all of its passes fly at it. */
export const planeTop = (world: World, def: JetDef, { x: worldX, y: worldY }: Point, dirX: number, dirY: number) => runTop(world, jetRun({ x: worldX, y: worldY, dirX, dirY }, def), def.jet.craft);

/** A bomb `left` s before it strikes at (x, y, z) (y up), let go at the height `top` by a plane that flies along (dirX, dirY) at `speed`, written to out: it keeps the plane's way and falls faster and faster. */
export function bombAt(worldX: number, worldY: number, height: number, dirX: number, dirY: number, speed: number, top: number, left: number, out: Position) {
  out.x = worldX - dirX * speed * left;
  out.z = height - dirY * speed * left;
  out.y = lerp(top, worldY, (1 - left / FLIGHT_RULES.bomb.fall) ** 2);
  return out;
}
