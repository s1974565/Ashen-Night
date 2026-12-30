// How high the planes of a strike fly, and how their bombs fall: over the ground, the swarm's roof, every giant and tower on their way, in, over the lane and out.
// Shared by the simulation, the pictures and the sound.
import { ENEMIES, FLIGHT } from '../config/index.js';
import { TAU, lerp } from '../core/math.js';
import { roofOver } from '../core/roof.js';
import { underRoof } from './roof.js';
import { jetRun } from './salvo.js';
import { heightAt, obstaclesNear } from './terrain.js';

const F = FLIGHT;

/** The top of whatever stands on the ground at (x, y), absolute. */
function topAt(world, x, y) {
  const ground = heightAt(world.map, x, y);
  let top = underRoof(world, x, y) ? Math.max(ground, roofOver(x, y)) : ground;
  obstaclesNear(world.map, x, y, F.beside, (o) => { top = Math.max(top, ground + o.height); });
  return top;
}

/** The absolute height at which the planes of a run (jetRun of sim/salvo.js) over the map fly, level: `over` its craft's height over the ground, and `clear` of all that stands there. */
export function runTop(world, { x0, y0, x1, y1, dur }, craft) {
  const over = F.altitude[craft], past = F.beyond / dur;
  let top = -Infinity;
  for (let i = 0; i <= F.looks; i++) {
    const u = lerp(-past, 1 + past, i / F.looks), x = lerp(x0, x1, u), y = lerp(y0, y1, u);
    top = Math.max(top, topAt(world, x, y) + F.clear, u < 0 || u > 1 ? -Infinity : heightAt(world.map, x, y) + over);
  }
  for (const u of [0, 1]) for (let i = 0; i < F.bearings; i++) { // where they turn, off either end
    const a = (i / F.bearings) * TAU;
    top = Math.max(top, heightAt(world.map, lerp(x0, x1, u) + Math.cos(a) * F.turn, lerp(y0, y1, u) + Math.sin(a) * F.turn) + F.clear);
  }
  for (const e of world.enemies) { // the planes come in from far off and turn over the whole field
    const height = (e.z || 0) + (e.height ?? ENEMIES[e.type].height) * F.crown;
    if (height >= F.tall && !e.dead) top = Math.max(top, heightAt(world.map, e.x, e.y) + height + F.clear);
  }
  return top;
}

/** The same for the first pass of a strike of `def` thrown at (x, y) along (dirX, dirY): all of its passes fly at it. */
export const planeTop = (world, def, { x, y }, dirX, dirY) => runTop(world, jetRun({ x, y, dirX, dirY }, def), def.jet.craft);

/** A bomb `left` s before it strikes at (x, y, z) (y up), let go at the height `top` by a plane that flies along (dirX, dirY) at `speed`, written to out: it keeps the plane's way and falls faster and faster. */
export function bombAt(x, y, z, dirX, dirY, speed, top, left, out) {
  out.x = x - dirX * speed * left;
  out.z = z - dirY * speed * left;
  out.y = lerp(top, y, (1 - left / F.bomb.fall) ** 2);
  return out;
}
