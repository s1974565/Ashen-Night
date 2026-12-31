// Small bursts: the data-driven ones (FX.bursts) that answer most events, and an enemy's glob or charge landing.
import type { Point } from '../../../core/math.ts';
import type { Toolkit } from '../toolkit.ts';
import type { Palette } from '../combat.ts';
import type { Ev } from '../../types.ts';
import type { Variant } from '../../../config/records.ts';
import { FX } from '../../../config/index.ts';
import { rand, memo, count } from '../util.ts';
import { namedColor, resolveSource } from './style.ts';

/** C: palette of combat.ts. Returns {burst, enemyBurst(name) -> handler, impact(ev)}. */

export function createBursts(fx: Toolkit, colors: Palette) {
  const { em, ground, fireball, sparkBurst, flash, puff, dustRing, transient } = fx;
  const impactStyle = memo((source: string) => resolveSource(source)); // the swarm's: some of its attacks are called like a strike

  /**
   * Data-driven burst FX.bursts[name] at sim (x, z): dust ring, shockwave, sparks, flash and smoke, each optional; scale sizes
   * the rings.
   */
  function burst(name: string, posX: number, posZ: number, scale = 1, tint?: ReturnType<typeof namedColor>) {
    const blast: Variant<typeof FX.bursts[keyof typeof FX.bursts]> = FX.bursts[name as keyof typeof FX.bursts];
    const color = tint ?? namedColor(blast.color);
    const groundY = ground(posX, posZ), height = groundY + (blast.height || 0);
    if (blast.dust) dustRing(posX, posZ, groundY, blast.dust[0] * scale, blast.dust[1]);
    if (blast.shock) transient('shock', posX, posZ, groundY, blast.shock[0] * scale, blast.shock[1], color);
    if (blast.sparks) sparkBurst(posX, height, posZ, count(blast.sparks[0] * em, 1), blast.sparks[1], color, blast.sparks[2], blast.sparks[3], blast.sparks[4], 0.04, groundY + 0.5);
    if (blast.flash) flash(posX, height, posZ, blast.flash[0], color, blast.flash[1], blast.flash[2]);
    if (blast.smoke) puff(posX, groundY, posZ, count(blast.smoke[0] * em, 1), blast.smoke[1], colors.smoke, blast.smoke[2], blast.smoke[3], 0.4);
  }

  /** Handler that shows an event as a burst, in the enemy's own version where there is one. */
  const enemyBurst = (name: string) => {
    const own = memo((enemy: string) => (FX.bursts[`${name}.${enemy}` as keyof typeof FX.bursts] ? `${name}.${enemy}` : name));
    return (ev: Point & { enemy: string }) => burst(own(ev.enemy), ev.x, ev.y);
  };

  /** An enemy glob or charge landing: sparks, a splash of fire, smoke and a ring, tinted by source. */
  function impact(ev: Ev<'impact'>) {
    const impactLook = FX.impact;
    const groundY = ground(ev.x, ev.y) + (ev.lift ?? 0); // on the body it came down on
    const radius = ev.r || impactLook.radius;
    const style = impactStyle(ev.source);
    sparkBurst(ev.x, groundY + 3, ev.y, count(impactLook.sparks * em, 4), radius * impactLook.sparkSpeed, style.spark, impactLook.sparkLife, 1.2, 700, 0.05, groundY + 0.5);
    flash(ev.x, groundY + 8, ev.y, radius * impactLook.flash, style.fire3, 1.2, 0.15);
    for (let index = 0; index < count(impactLook.fire * em, 2); index++) {
      fireball(ev.x + rand(-0.3, 0.3) * radius, groundY + radius * 0.2, ev.y + rand(-0.3, 0.3) * radius, rand(-1, 1) * radius, radius * 0.5, rand(-1, 1) * radius,
        colors.glob, 1, radius * 0.25, radius * 0.6, rand(0.4, 0.7), radius * 0.4, 3, 0, groundY);
    }
    puff(ev.x, groundY, ev.y, count(impactLook.smoke * em, 1), radius, colors.smoke, 2.4, 25, 0.5);
    transient('shock', ev.x, ev.y, groundY, radius * impactLook.ring, 0.4, colors.glob, impactLook.ringGain / FX.explosion.shock.gain);
  }

  return { burst, enemyBurst, impact };
}
