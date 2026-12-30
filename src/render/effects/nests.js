// What a nest does as it is attacked (sim/director/hives.js), wherever one stands, and the nests of the canyon (sim/director/nests.js): what the glands pump up into the mother's shield, and a scute
// as it breaks off.
import { BASES, ENEMIES, FX, HIVES } from '../../config/index.js';
import { sideAt } from '../../core/dome.js';
import { TAU } from '../../core/math.js';
import { bow, drawBeads, drawDuct } from './duct.js';
import { count, emits, memo, pick, rand, rgb } from './util.js';
import { MARK } from './marks.js';

const N = FX.nests, SAC = ENEMIES.gland.height;

/** The nests' effects on the shared toolkit; combat: the combat effects (for blasts). Returns {handlers, draw(world, dt)}. */
export function createNestEffects(fx, combat) {
  const { smokePuff, spark, sparkBurst, flash, transient, streaks, marks, em, ground, camPos } = fx;
  const color = memo((css) => rgb(css)), warm = color(N.color), hot = color(N.hot);

  /** What a gland pumps along its duct into the shield, in beats. */
  function pump(g, { shield }, dt) {
    const F = N.feed, top = ground(g.x, g.y) + SAC * 0.95, [ex, ey, ez] = sideAt(shield, g.x, g.y, BASES.shield.fed), at = bow([g.x, top, g.y], [ex, ez, ey], F.arch), seen = fx.through(g.x, top, g.y, F.floor);
    drawDuct(streaks, at, F, warm, seen);
    drawBeads(streaks, at, F, hot, seen, fx.now + g.id * 0.7);
    streaks.glow(g.x, ground(g.x, g.y) + SAC * 0.6, g.y, F.sac, warm, F.sacGain * seen * (0.75 + 0.25 * Math.sin(fx.now * 2.1 + g.id)));
    for (let i = emits(F.spores * em * dt); i > 0; i--) spark(g.x + rand(-20, 20), top, g.y + rand(-20, 20), rand(-12, 12), pick([18, 50]), rand(-12, 12), warm, 1.3, pick([1.4, 2.8]), 1.2, 0.4, -10, 0.5, 0.05);
  }

  function crack({ x, y, enemy }) {
    const C = N.crack, { height } = ENEMIES[enemy], y0 = ground(x, y), h = height * 0.45;
    sparkBurst(x, y0 + h, y, count(C.sparks * em, 8), C.speed, warm, 1.4, 1.2, 240, 0.05, y0);
    for (let i = count(C.dust * em, 4); i > 0; i--) {
      const a = Math.random() * TAU, v = pick([20, 70]);
      smokePuff(x, y0 + rand(0.1, 1) * h, y, Math.cos(a) * v, rand(4, 26), Math.sin(a) * v, color(C.color), 24, rand(60, 110), pick([1.4, 2.6]), 3, 1, 0, y0, 0, null, 0.6);
    }
    flash(x, y0 + h, y, height * 0.35, hot, 0.8, 0.14);
    transient('shock', x, y, y0, height * 1.1, 0.6, warm, 0.3);
  }

  /** It swells and glows from within, brighter and brighter until it bursts open. */
  function swell({ nest: { x, y, type }, warn }, dt) {
    const S = N.stir, { radius: r, height } = ENEMIES[type], y0 = ground(x, y), k = (1 - warn / HIVES.warn) * (0.8 + 0.2 * Math.sin(fx.now * S.beat)), seen = fx.through(x, y0 + height * 0.6, y, S.floor) * k;
    streaks.glow(x, y0 + height * 0.6, y, r * S.size, color(S.color), S.gain * seen);
    marks.add(MARK.GLOW, x, y0 + FX.telegraph.lift, y, 0, r * S.ground, r * S.ground, 0, color(S.color), S.groundGain * k, 0, 0);
    for (let i = emits(S.sparks * em * k * dt); i > 0; i--) spark(x + rand(-0.6, 0.6) * r, y0 + height * rand(0.5, 1), y + rand(-0.6, 0.6) * r, rand(-60, 60), pick([60, 190]), rand(-60, 60), hot, 1.6, pick([0.6, 1.3]), 1.6, 0.5, 120, 0.05, 0.05);
  }

  const scream = ({ x, y, enemy }) => transient('shock', x, y, ground(x, y), ENEMIES[enemy].radius * N.stir.shock, 0.5, color(N.stir.color), 0.35);

  function pour({ x, y, enemy }) {
    const P = N.pour, { radius: r, height } = ENEMIES[enemy], y0 = ground(x, y);
    sparkBurst(x, y0 + height * 0.7, y, count(P.sparks * em, 10), P.speed, warm, 1.5, 1.2, 240, 0.05, y0);
    for (let i = count(P.dust * em, 8); i > 0; i--) {
      const a = Math.random() * TAU, d = r * pick(P.spread), v = pick(P.push);
      smokePuff(x + Math.cos(a) * d, y0 + 6, y + Math.sin(a) * d, Math.cos(a) * v, rand(20, 60), Math.sin(a) * v, color(P.color), P.size, pick(P.grow), pick(P.life), 3, 1, 0, y0, 0, null, 0.6);
    }
    flash(x, y0 + height * 0.6, y, r * P.flash, hot, 1, 0.16);
    transient('shock', x, y, y0, r * P.shock, 0.6, warm, 0.4);
  }

  return {
    handlers: {
      nestStirs: scream,
      nestPours: pour,
      scuteOff: crack,
      glandDown: ({ x, y }) => combat.explosion(x, y, N.burst, true, 'gland', SAC * 0.5),
    },
    draw(w, dt) {
      if (w.opening) return;
      for (const h of w.hives) if (h.warn > 0) swell(h, dt);
      const m = w.mother;
      if (!m?.shield || Math.hypot(camPos.x - m.x, camPos.z - m.y) > N.range) return;
      for (const g of m.glands) if (!g.dead) pump(g, m, dt);
    },
  };
}
