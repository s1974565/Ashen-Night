// Small bursts: the data-driven ones (FX.bursts) that answer most events, and an enemy's glob or charge landing.
import { FX } from '../../../config/index.js';
import { rand, memo, count } from '../util.js';
import { namedColor, resolveSource } from './style.js';

/** C: palette of combat.js. Returns {burst, enemyBurst(name) -> handler, impact(ev)}. */
export function createBursts(fx, C) {
  const { em, ground, fireball, sparkBurst, flash, puff, dustRing, transient } = fx;
  const impactStyle = memo((source) => resolveSource(source)); // the swarm's: some of its attacks are called like a strike

  /**
   * Data-driven burst FX.bursts[name] at sim (x, z): dust ring, shockwave, sparks, flash and smoke, each optional; scale sizes
   * the rings.
   */
  function burst(name, x, z, scale = 1) {
    const B = FX.bursts[name];
    const c = namedColor(B.color);
    const y = ground(x, z), h = y + (B.height || 0);
    if (B.dust) dustRing(x, z, y, B.dust[0] * scale, B.dust[1]);
    if (B.shock) transient('shock', x, z, y, B.shock[0] * scale, B.shock[1], c);
    if (B.sparks) sparkBurst(x, h, z, count(B.sparks[0] * em, 1), B.sparks[1], c, B.sparks[2], B.sparks[3], B.sparks[4], 0.04, y + 0.5);
    if (B.flash) flash(x, h, z, B.flash[0], c, B.flash[1], B.flash[2]);
    if (B.smoke) puff(x, y, z, count(B.smoke[0] * em, 1), B.smoke[1], C.smoke, B.smoke[2], B.smoke[3], 0.4);
  }

  /** Handler that shows an event as a burst, in the enemy's own version where there is one. */
  const enemyBurst = (name) => {
    const own = memo((enemy) => (FX.bursts[`${name}.${enemy}`] ? `${name}.${enemy}` : name));
    return (ev) => burst(own(ev.enemy), ev.x, ev.y);
  };

  /** An enemy glob or charge landing: sparks, a splash of fire, smoke and a ring, tinted by source. */
  function impact(ev) {
    const I = FX.impact;
    const y = ground(ev.x, ev.y) + (ev.lift ?? 0); // on the body it came down on
    const r = ev.r || I.radius;
    const o = impactStyle(ev.source);
    sparkBurst(ev.x, y + 3, ev.y, count(I.sparks * em, 4), r * I.sparkSpeed, o.spark, I.sparkLife, 1.2, 700, 0.05, y + 0.5);
    flash(ev.x, y + 8, ev.y, r * I.flash, o.fire3, 1.2, 0.15);
    for (let i = 0; i < count(I.fire * em, 2); i++) {
      fireball(ev.x + rand(-0.3, 0.3) * r, y + r * 0.2, ev.y + rand(-0.3, 0.3) * r, rand(-1, 1) * r, r * 0.5, rand(-1, 1) * r,
        C.glob, 1, r * 0.25, r * 0.6, rand(0.4, 0.7), r * 0.4, 3, 0, y);
    }
    puff(ev.x, y, ev.y, count(I.smoke * em, 1), r, C.smoke, 2.4, 25, 0.5);
    transient('shock', ev.x, ev.y, y, r * I.ring, 0.4, C.glob, I.ringGain / FX.explosion.shock.gain);
  }

  return { burst, enemyBurst, impact };
}
