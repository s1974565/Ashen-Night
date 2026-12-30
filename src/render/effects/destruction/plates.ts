// Armour that comes off a wall: dust and sparks where it tore, pieces that fall with it, and the dust it beats out of the ground.
import type { Toolkit } from '../toolkit.ts';
import type { Ev } from '../../types.ts';
import { FX } from '../../../config/index.ts';
import { count, pick, rand } from '../util.ts';
import { METAL_SPARK, SHAPE, materialByName } from './materials.ts';

const plateFallsLook = FX.plateFalls;

/** Returns plateFalls(ev). */
export function createPlates(fx: Toolkit) {
  const { em, ground, smokePuff, spark, debris, varied } = fx;

  return function plateFalls({ x: posX, y: posY, part, aim }: Ev<'plateFalls'>) {
    const groundY = ground(posX, posY), height = groundY + plateFallsLook.at[part], ox = Math.cos(aim), oz = Math.sin(aim), stone = materialByName('concrete'), metal = materialByName('metal');
    const spot = () => { const scale = rand(-0.5, 0.5) * plateFallsLook.wide; return [posX - oz * scale, posY + ox * scale]; };
    for (let index = 0, amount = count(plateFallsLook.dust * em, 3); index < amount; index++) {
      const [px, pz] = spot(), speed = rand(20, 70);
      smokePuff(px, height + rand(-25, 25), pz, ox * speed, rand(-10, 20), oz * speed, stone.dustC, ...plateFallsLook.size, pick(plateFallsLook.life), 4, 1.8, rand(0, 0.15), groundY);
    }
    for (let index = 0, amount = count(plateFallsLook.foot * em, 2); index < amount; index++) {
      const [px, pz] = spot(), speed = rand(50, 130);
      smokePuff(
        px + ox * 60, groundY + 6, pz + oz * 60, ox * speed + rand(-40, 40), rand(5, 25),
        oz * speed + rand(-40, 40), stone.dustC, plateFallsLook.size[0], plateFallsLook.size[1] * 1.3,
        pick(plateFallsLook.life), 5, 2, rand(0.9, 1.1), groundY
      );
    }
    for (let index = 0, amount = count(plateFallsLook.pieces * em, 2); index < amount; index++) {
      const [px, pz] = spot(), speed = plateFallsLook.speed * rand(0.2, 1), material = index % 2 ? metal : stone;
      debris.launch(
        px, height + rand(-20, 20), pz, groundY, ox * speed + rand(-50, 50), rand(0, 90),
        oz * speed + rand(-50, 50), rand(2, 6), varied(material.chunkC, rand(0.7, 1.2)), 0,
        index % 2 ? SHAPE.slab : material.shapeIds[0], rand(2, 4), material.bounce
      );
    }
    for (let index = 0, amount = count(plateFallsLook.sparks * em, 3); index < amount; index++) {
      const [px, pz] = spot(), speed = rand(80, 260);
      spark(px, height, pz, ox * speed + rand(-90, 90), rand(-30, 160), oz * speed + rand(-90, 90), METAL_SPARK, rand(0.7, 1.5), rand(0.3, 0.7), 0.7, 0.25, 700, 1, 0.03, groundY + 0.5);
    }
  };
}
