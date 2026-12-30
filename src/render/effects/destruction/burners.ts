// Fires that go on burning after a blast, and the burning or smoking chunks that start them (called by the debris pool).
import type { Toolkit } from '../toolkit.ts';
import { FX } from '../../../config/index.ts';
import { clamp } from '../../../core/math.ts';
import { rgb, rand, pick, NO_FLOOR } from '../util.ts';
import { createPool } from './pool.ts';

const BN = FX.burn;
const BURN = rgb(BN.color, FX.explosion.fire.gain), BURN_GLOW = rgb(BN.glowColor);

/** Returns {burner(x, z, r, life), drawBurners(dt), onLand, onTrail}. */
export function createBurners(fx: Toolkit) {
  const { ground, fireball, smokePuff, spark } = fx;
  const burners = createPool(fx.Q.burners, () => ({ x: 0, z: 0, g: 0, r: 10, t: 0, life: 1, d2: 0 }));

  /** Leave a fire burning at sim (x, z) with radius r for life seconds. */
  function burner(posX: number, posZ: number, radius: number, life: number) {
    if (!Number.isFinite(posX + posZ + radius + life) || radius <= 0) return;
    Object.assign(burners.take(), { x: posX, z: posZ, g: ground(posX, posZ), r: radius, t: 0, life });
  }

  function drawBurners(dt: number) {
    const cam = fx.camPos;
    let lit0 = null, lit1 = null; // the two nearest fires get the pooled lights
    for (const item of burners.items) {
      if (!item.on) continue;
      item.d2 = (item.x - cam.x) ** 2 + (item.z - cam.z) ** 2;
      if (!lit0 || item.d2 < lit0.d2) {
        lit1 = lit0;
        lit0 = item;
      } else if (!lit1 || item.d2 < lit1.d2) lit1 = item;
    }
    for (const item of burners.items) {
      if (!item.on) continue;
      item.t += dt;
      if (item.t >= item.life) { item.on = false; continue; }
      const fade = clamp(Math.min(item.t / BN.fadeIn, (item.life - item.t) / BN.fadeOut), 0, 1);
      const lit = item === lit0 || (item === lit1 && BN.maxLit > 1);
      fx.flameField(item.x, item.z, item.g, item.r, fade, dt, BN, BURN, BURN_GLOW, item, Math.max(0.4, (item.r * item.r) / BN.refArea), lit);
    }
  }

  /** Called by the debris pool when a burning chunk lands. */
  function onLand(posX: number, posY: number, posZ: number, size: number, mode: number) {
    if (mode === 2) burner(posX, posZ, clamp(size * 1.6, BN.debris.r[0], BN.debris.r[1]), pick(BN.debris.life));
  }

  /** Called by the debris pool for trailing chunks in flight: smoke and embers (1), or flames (2). */
  function onTrail(posX: number, posY: number, posZ: number, mode: number) {
    if (mode === 2) {
      fireball(posX, posY, posZ, rand(-10, 10), rand(0, 20), rand(-10, 10), BURN, rand(0.8, 1.1), rand(3, 5), rand(6, 10), rand(0.3, 0.5), 20, 2, 0, NO_FLOOR);
      if (Math.random() < 0.5) smokePuff(posX, posY, posZ, rand(-5, 5), rand(5, 15), rand(-5, 5), fx.C.trailSmoke, 5, 18, rand(1.5, 2.5), 10, 1.2, 0.05, NO_FLOOR, 0.8);
      return;
    }
    smokePuff(posX, posY, posZ, rand(-5, 5), rand(5, 15), rand(-5, 5), fx.C.trailSmoke, 7, 16, rand(1, 1.8), 8, 1.4, 0, NO_FLOOR, 0.6, null, 0.7);
    if (Math.random() < 0.5) spark(posX, posY, posZ, rand(-20, 20), rand(0, 30), rand(-20, 20), fx.C.rocket, 1.2, 0.4, 0.8, 0.3, 200, 1, 0.03, NO_FLOOR);
  }

  return { burner, drawBurners, onLand, onTrail };
}
