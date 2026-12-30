// Armour that comes off a wall: dust and sparks where it tore, pieces that fall with it, and the dust it beats out of the ground.
import { FX } from '../../../config/index.js';
import { count, pick, rand } from '../util.js';
import { METAL_SPARK, SHAPE, materialByName } from './materials.js';

const F = FX.plateFalls;

/** Returns plateFalls(ev). */
export function createPlates(fx) {
  const { em, ground, smokePuff, spark, debris, varied } = fx;

  return function plateFalls({ x, y, part, aim }) {
    const g = ground(x, y), h = g + F.at[part], ox = Math.cos(aim), oz = Math.sin(aim), stone = materialByName('concrete'), metal = materialByName('metal');
    const spot = () => { const s = rand(-0.5, 0.5) * F.wide; return [x - oz * s, y + ox * s]; };
    for (let i = 0, n = count(F.dust * em, 3); i < n; i++) {
      const [px, pz] = spot(), v = rand(20, 70);
      smokePuff(px, h + rand(-25, 25), pz, ox * v, rand(-10, 20), oz * v, stone.dustC, ...F.size, pick(F.life), 4, 1.8, rand(0, 0.15), g);
    }
    for (let i = 0, n = count(F.foot * em, 2); i < n; i++) {
      const [px, pz] = spot(), v = rand(50, 130);
      smokePuff(px + ox * 60, g + 6, pz + oz * 60, ox * v + rand(-40, 40), rand(5, 25), oz * v + rand(-40, 40), stone.dustC, F.size[0], F.size[1] * 1.3, pick(F.life), 5, 2, rand(0.9, 1.1), g);
    }
    for (let i = 0, n = count(F.pieces * em, 2); i < n; i++) {
      const [px, pz] = spot(), v = F.speed * rand(0.2, 1), m = i % 2 ? metal : stone;
      debris.launch(px, h + rand(-20, 20), pz, g, ox * v + rand(-50, 50), rand(0, 90), oz * v + rand(-50, 50), rand(2, 6), varied(m.chunkC, rand(0.7, 1.2)), 0, i % 2 ? SHAPE.slab : m.shapeIds[0], rand(2, 4), m.bounce);
    }
    for (let i = 0, n = count(F.sparks * em, 3); i < n; i++) {
      const [px, pz] = spot(), v = rand(80, 260);
      spark(px, h, pz, ox * v + rand(-90, 90), rand(-30, 160), oz * v + rand(-90, 90), METAL_SPARK, rand(0.7, 1.5), rand(0.3, 0.7), 0.7, 0.25, 700, 1, 0.03, g + 0.5);
    }
  };
}
