// What the swarm's growth looks like on the ground, by how far it has taken a place over (map.growth, sim/worldgen/growth.js), and lines of
// heights along a map. Shared by what makes a map and what draws it.
import { GROWTH } from '../config/worldgen.js';
import { clamp, lerp, smoothstep } from './math.js';
import { fbm } from './noise.js';

/** Height of a line of points [[y, z], ...] at y, straight between them but for soft corners. */
export function along(line, y) {
  if (y <= line[0][0]) return line[0][1];
  for (let i = 1; i < line.length; i++) {
    if (y >= line[i][0]) continue;
    const [y0, z0] = line[i - 1], [y1, z1] = line[i], t = (y - y0) / (y1 - y0);
    if (t < 1) return lerp(z0, z1, (t + smoothstep(0, 1, t)) / 2);
  }
  return line[line.length - 1][1];
}

const LOOK = { cover: 0, vein: 0 };
/** What a value of g makes of the ground at (x, y): the shared {cover (0..1: overgrown), vein (0..1: on a strand of it)}. First come strands, then patches around them, then all of it. */
export function growthLook(g, x, y) {
  const P = GROWTH.patch, V = GROWTH.vein;
  LOOK.cover = LOOK.vein = 0;
  if (g < 0.02) return LOOK;
  const n = clamp((fbm(x / P.scale, y / P.scale, 17, 3) - 0.5) * 1.9 + 0.5, 0, 1), torn = fbm(x / P.fine, y / P.fine, 19, 2) - 0.5;
  LOOK.cover = smoothstep(-P.edge, P.edge, g * (1 + 2 * P.edge) - P.edge - n * 0.92 + torn * P.torn);
  const strand = Math.min(Math.abs(fbm(x / V.scale, y / V.scale, 23, 2) - 0.5), Math.abs(fbm(x / V.scale + 40, y / V.scale - 17, 29, 2) - 0.5) * 1.3);
  LOOK.vein = (1 - smoothstep(0, V.width * lerp(0.5, 1, g), strand)) * smoothstep(0.03, 0.3, g);
  return LOOK;
}
