// What the swarm's growth looks like on the ground, by how far it has taken a place over (map.growth, sim/worldgen/growth.ts), and lines of
// heights along a map. Shared by what makes a map and what draws it.
import { GROWTH } from '../../config/world/worldgen.ts';
import { clamp, lerp, smoothstep } from '../math.ts';
import { fbm } from '../noise.ts';

/** Height of a line of points [[y, z], ...] at y, straight between them but for soft corners. */
export function along(line: readonly (readonly number[])[], y: number) {
  if (y <= line[0][0]) return line[0][1];
  for (let index = 1; index < line.length; index++) {
    if (y >= line[index][0]) continue;
    const [y0, z0] = line[index - 1], [y1, z1] = line[index], fraction = (y - y0) / (y1 - y0);
    if (fraction < 1) return lerp(z0, z1, (fraction + smoothstep(0, 1, fraction)) / 2);
  }
  return line[line.length - 1][1];
}

const LOOK = { cover: 0, vein: 0 };
/** What a value of g makes of the ground at (x, y): the shared {cover (0..1: overgrown), vein (0..1: on a strand of it)}. First come strands, then patches around them, then all of it. */
export function growthLook(coverage: number, x: number, y: number) {
  const patch = GROWTH.patch, veins = GROWTH.vein;
  LOOK.cover = LOOK.vein = 0;
  if (coverage < 0.02) return LOOK;
  const noise = clamp((fbm(x / patch.scale, y / patch.scale, 17, 3) - 0.5) * 1.9 + 0.5, 0, 1), torn = fbm(x / patch.fine, y / patch.fine, 19, 2) - 0.5;
  LOOK.cover = smoothstep(-patch.edge, patch.edge, coverage * (1 + 2 * patch.edge) - patch.edge - noise * 0.92 + torn * patch.torn);
  const strand = Math.min(Math.abs(fbm(x / veins.scale, y / veins.scale, 23, 2) - 0.5), Math.abs(fbm(x / veins.scale + 40, y / veins.scale - 17, 29, 2) - 0.5) * 1.3);
  LOOK.vein = (1 - smoothstep(0, veins.width * lerp(0.5, 1, coverage), strand)) * smoothstep(0.03, 0.3, coverage);
  return LOOK;
}

interface Creep { x: number; y: number; r: number; turn: number; lobes: readonly (readonly number[])[] }

// The carpet of growth around the mother of the nests: what the ground shows (sim/worldgen/growth.ts) and what holds feet (sim/director/nests.ts) have the same rim.

/** How far it reaches in the direction a. creep: {x, y, r, turn, lobes: [[how many, share], ...]} */
function creepReach({ r: radius, turn, lobes }: Creep, angle: number) {
  let scale = 1;
  lobes.forEach(([frequency, share], index) => { scale += share * Math.sin(frequency * angle + turn * (index + 1.7)); });
  return radius * scale;
}

/** How deep (x, y) lies in it: over 0 inside, in units from the rim. */
export const creepDepth = (creep: Creep, x: number, y: number) => creepReach(creep, Math.atan2(y - creep.y, x - creep.x)) - Math.hypot(x - creep.x, y - creep.y);
