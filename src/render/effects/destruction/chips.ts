// Chips, dust, sparks and splinters off an obstacle under fire, thrown back toward the shooter.
import type { Toolkit, Color } from '../toolkit.ts';
import type { ObstacleIndex } from '../destruction.ts';
import type { Ev } from '../../types.ts';
import { FX } from '../../../config/index.ts';
import { clamp, TAU } from '../../../core/math.ts';
import { rgb, rand, count } from '../util.ts';
import { SHAPE, WINDOWED, GLINT, materialOf } from './materials.ts';

const OH = FX.obstacleHit;
const HIT_SPARK = rgb(OH.sparkColor, 2.2);

/** index: the map's obstacles by id (Map-like). Returns obstacleHit(ev). */
export function createChips(fx: Toolkit, index: ObstacleIndex) {
  const { em, ground, spark, flash, puff, debris, varied } = fx;

  return function obstacleHit(ev: Ev<'obstacleHit'>) {
    if (!Number.isFinite(ev.x + ev.y)) return;
    const object = index.get(ev.id);
    const material = materialOf(ev.kind || object?.kind!, object?.style);
    const gain = clamp((ev.amount || OH.per) / OH.per, OH.range[0], OH.range[1]);
    const groundY = ground(ev.x, ev.y), posY = groundY + Math.min(OH.height, (object?.height || 60) * 0.8);
    const player = fx.world?.player;
    let bx = player ? player.x - ev.x : 0, bz = player ? player.y - ev.y : 0;
    const bl = Math.hypot(bx, bz);
    if (bl > 1e-3) {
      bx /= bl; bz /= bl;
    } else {
      const angle = Math.random() * TAU;
      bx = Math.cos(angle); bz = Math.sin(angle);
    }
    const chip = (amount: number, shape: number, size: number, color: Color, up = 0.6) => {
      for (let slot = 0; slot < amount; slot++) {
        const angle = Math.random() * TAU, sp = OH.chipSpeed * rand(0.4, 1.1), radius = 1 - OH.back;
        debris.launch(ev.x, posY, ev.y, groundY, (bx * OH.back + Math.cos(angle) * radius) * sp, sp * rand(0.2, up), (bz * OH.back + Math.sin(angle) * radius) * sp,
          size * rand(0.6, 1.3), varied(color, rand(0.8, 1.2)), 0, shape, rand(1.4, 2.4), material.bounce);
      }
    };
    puff(ev.x + bx * 3, posY - 3, ev.y + bz * 3, count(OH.dust * gain * em, 1), 7 * gain, material.dustC, 1.3, 12);
    chip(count(OH.chips * gain * em), material.shapeIds[0], 1.1, material.chunkC);
    if (material.splinters) chip(count(OH.splinters * gain * em, 1), SHAPE.plank, 0.9, material.chunkC, 0.8);
    if (material.leaves) chip(count(OH.leaves * gain * em, 1), SHAPE.leaf, 1, material.chunkC, 1);
    if (material.metal || material.name === 'stone' || material.name === 'rock' || material.name === 'concrete') {
      const amount = count(OH.sparks * gain * em * (material.metal ? 1 : 0.35), 1);
      for (let slot = 0; slot < amount; slot++) {
        const angle = Math.random() * TAU, sp = OH.sparkSpeed * rand(0.4, 1.1);
        spark(ev.x, posY, ev.y, (bx * 0.7 + Math.cos(angle) * 0.5) * sp, rand(-0.2, 0.7) * sp, (bz * 0.7 + Math.sin(angle) * 0.5) * sp,
          HIT_SPARK, rand(0.6, 1.3) * (material.metal ? 1 : 0.6), rand(0.15, 0.35), 0.7, 0.25, 700, 1, 0.03, groundY + 0.5);
      }
      if (material.metal) flash(ev.x, posY, ev.y, 7 * gain, HIT_SPARK, 1.4, 0.05);
    }
    if (material.glints || (object && WINDOWED.has(object.kind) && Math.random() < 0.3)) {
      for (let slot = 0, amount = count(OH.glints * gain * em, 1); slot < amount; slot++) {
        spark(ev.x, posY + rand(-4, 8), ev.y, bx * rand(20, 80) + rand(-30, 30), rand(-10, 50), bz * rand(20, 80) + rand(-30, 30),
          GLINT, rand(0.5, 1.2), rand(0.5, 1), 0.5, 0.2, 800, 0.6, 0.02, groundY + 0.5);
      }
    }
  };
}
