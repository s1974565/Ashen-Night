// Chips, dust, sparks and splinters off an obstacle under fire, thrown back toward the shooter.
import { FX } from '../../../config/index.js';
import { clamp, TAU } from '../../../core/math.js';
import { rgb, rand, count } from '../util.js';
import { SHAPE, WINDOWED, GLINT, materialOf } from './materials.js';

const OH = FX.obstacleHit;
const HIT_SPARK = rgb(OH.sparkColor, 2.2);

/** index: the map's obstacles by id (Map-like). Returns obstacleHit(ev). */
export function createChips(fx, index) {
  const { em, ground, spark, flash, puff, debris, varied } = fx;

  return function obstacleHit(ev) {
    if (!Number.isFinite(ev.x + ev.y)) return;
    const o = index.get(ev.id);
    const m = materialOf(ev.kind || o?.kind, o?.style);
    const k = clamp((ev.amount || OH.per) / OH.per, OH.range[0], OH.range[1]);
    const g = ground(ev.x, ev.y), y = g + Math.min(OH.height, (o?.height || 60) * 0.8);
    const p = fx.world?.player;
    let bx = p ? p.x - ev.x : 0, bz = p ? p.y - ev.y : 0;
    const bl = Math.hypot(bx, bz);
    if (bl > 1e-3) {
      bx /= bl; bz /= bl;
    } else {
      const a = Math.random() * TAU;
      bx = Math.cos(a); bz = Math.sin(a);
    }
    const chip = (n, shape, size, c, up = 0.6) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, sp = OH.chipSpeed * rand(0.4, 1.1), r = 1 - OH.back;
        debris.launch(ev.x, y, ev.y, g, (bx * OH.back + Math.cos(a) * r) * sp, sp * rand(0.2, up), (bz * OH.back + Math.sin(a) * r) * sp,
          size * rand(0.6, 1.3), varied(c, rand(0.8, 1.2)), 0, shape, rand(1.4, 2.4), m.bounce);
      }
    };
    puff(ev.x + bx * 3, y - 3, ev.y + bz * 3, count(OH.dust * k * em, 1), 7 * k, m.dustC, 1.3, 12);
    chip(count(OH.chips * k * em), m.shapeIds[0], 1.1, m.chunkC);
    if (m.splinters) chip(count(OH.splinters * k * em, 1), SHAPE.plank, 0.9, m.chunkC, 0.8);
    if (m.leaves) chip(count(OH.leaves * k * em, 1), SHAPE.leaf, 1, m.chunkC, 1);
    if (m.metal || m.name === 'stone' || m.name === 'rock' || m.name === 'concrete') {
      const n = count(OH.sparks * k * em * (m.metal ? 1 : 0.35), 1);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, sp = OH.sparkSpeed * rand(0.4, 1.1);
        spark(ev.x, y, ev.y, (bx * 0.7 + Math.cos(a) * 0.5) * sp, rand(-0.2, 0.7) * sp, (bz * 0.7 + Math.sin(a) * 0.5) * sp,
          HIT_SPARK, rand(0.6, 1.3) * (m.metal ? 1 : 0.6), rand(0.15, 0.35), 0.7, 0.25, 700, 1, 0.03, g + 0.5);
      }
      if (m.metal) flash(ev.x, y, ev.y, 7 * k, HIT_SPARK, 1.4, 0.05);
    }
    if (m.glints || (o && WINDOWED.has(o.kind) && Math.random() < 0.3)) {
      for (let i = 0, n = count(OH.glints * k * em, 1); i < n; i++) {
        spark(ev.x, y + rand(-4, 8), ev.y, bx * rand(20, 80) + rand(-30, 30), rand(-10, 50), bz * rand(20, 80) + rand(-30, 30),
          GLINT, rand(0.5, 1.2), rand(0.5, 1), 0.5, 0.2, 800, 0.6, 0.02, g + 0.5);
      }
    }
  };
}
