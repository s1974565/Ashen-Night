// Objective markers drawn in the world: the extraction zone (hand flare, signal smoke, the dropship's engines overhead
// and their downwash) and side objectives (a faint dashed ring with a progress arc, a flare when done, a puff when lost).
// Everything reads world.extract / world.sides and is guarded, so it stays quiet until gameplay provides them.
import { FX } from '../../config/index.js';
import { TAU } from '../../core/math.js';
import { rgb, rand, pick, count, emits } from './util.js';
import { MARK } from './marks.js';
import { namedColor } from './combat.js';

const E = FX.extract;
const SD = FX.sides;
const TG = FX.telegraph;
const LIVE = new Set(['inbound', 'boarding']);

/** Objective effects on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createObjectives(fx) {
  const { smokePuff, spark, flash, puff, streaks, marks, lights, ground, discGround } = fx;
  const em = fx.em;
  const C = {
    flare: rgb(E.flare.color, 3), flareCore: rgb(E.flare.core, 4), signal: rgb(E.smoke.color), engine: rgb(E.engines.color, E.engines.gain),
    nav: rgb(E.engines.nav, 3), side: namedColor(SD.color), done: namedColor(SD.done.color), fail: rgb(SD.fail.color),
  };

  /** The landing zone while the ship is inbound or boarding: flare, signal smoke, and once it is there, engines and downwash. */
  function drawExtract(x, z, state, dt) {
    const g = ground(x, z), F = E.flare, now = fx.now;
    const fl = rand(F.flicker[0], F.flicker[1]);
    streaks.glow(x, g + F.height, z, F.size * fl, C.flareCore, 1);
    streaks.glow(x, g + F.height, z, F.size * 3 * fl, C.flare, 0.5);
    lights.pulse(x, g + F.height + 8, z, F.color, F.light * fl, F.reach, 0.15, 'extractFlare');
    for (let i = 0, n = emits(F.sparksPerSec * em * dt); i < n; i++) {
      const a = Math.random() * TAU;
      spark(x, g + F.height, z, Math.cos(a) * 40, rand(40, 110), Math.sin(a) * 40, C.flare, 1, rand(0.3, 0.6), 0.35, 0.1, 300, 1, 0.03, g);
    }
    const SM = E.smoke, [wx, wz] = fx.wind();
    for (let i = 0, n = emits(SM.perSec * em * dt); i < n; i++) {
      smokePuff(x, g + 4, z, wx * SM.wind + rand(-1, 1) * SM.drift, SM.rise, wz * SM.wind + rand(-1, 1) * SM.drift, C.signal,
        SM.size[0], SM.size[1] * rand(0.8, 1.2), pick(SM.life), SM.rise, 0.6, 0, g);
    }
    if (state !== 'boarding') return;
    const EN = E.engines, y = g + EN.hover;
    for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { // four engines under the hull, pointing down
      const ex = x + ox * EN.spread[0], ez = z + oz * EN.spread[1];
      streaks.glow(ex, y, ez, EN.glow, C.engine, 1);
      streaks.add(ex, y - EN.plume, ez, ex, y, ez, EN.glow * 0.5, C.engine, 0.25, 0);
    }
    if (Math.sin(now * TAU * EN.navBlink) > 0.6) streaks.glow(x, y + 12, z - EN.spread[1] * 1.3, 2.5, C.nav, 1);
    lights.pulse(x, y - 40, z, EN.color, EN.light, EN.reach, 0.2, 'extractShip');
    const D = E.downwash, dust = fx.blastDust(fx.surface(x, z));
    marks.add(MARK.GLOW, x, discGround(x, z, D.radius) + TG.lift, z, 0, D.radius, D.radius, 0, C.engine, D.glow, 0, 0);
    for (let i = 0, n = emits(D.perSec * em * dt); i < n; i++) { // dust rolling out under the engines
      const a = Math.random() * TAU, d = rand(0.2, 0.6) * D.radius, sp = D.radius * D.speed * rand(0.6, 1.2);
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, gy = ground(px, pz);
      smokePuff(px, gy + 4, pz, Math.cos(a) * sp, rand(4, 14), Math.sin(a) * sp, dust.c, D.radius * D.size[0],
        D.radius * D.size[1], pick(D.life), 4, 1.8, 0, gy);
    }
  }

  /** Active side objectives: a faint dashed ring and how far along it is. */
  function drawSides(sides) {
    for (const s of sides) {
      if (s.state !== 'active' || !(s.r > 0)) continue;
      const y = discGround(s.x, s.y, s.r) + TG.lift;
      marks.add(MARK.DASH_CIRCLE, s.x, y, s.y, 0, s.r, s.r, 0, C.side, SD.alpha, Math.min(0.3, SD.edge / s.r), 0, SD.dashes);
      if (s.progress > 0) {
        marks.add(MARK.RING, s.x, y, s.y, 0, s.r * 0.94, s.r * 0.94, Math.min(1, s.progress), C.side, SD.progressAlpha, Math.min(0.3, SD.edge / s.r), 0);
      }
    }
  }

  const sideAt = (id) => fx.world?.sides?.find((s) => s.id === id);

  return {
    handlers: {
      sideDone: (ev) => {
        const s = sideAt(ev.id);
        if (!s) return;
        const D = SD.done, g = ground(s.x, s.y);
        fx.sparkBurst(s.x, g + 6, s.y, count(D.sparks * em, 4), D.speed, C.done, 1, 0.6, -40, 0.04, g, 0.8);
        flash(s.x, g + 10, s.y, D.flash[0], C.done, D.flash[1], D.flash[2]);
      },
      sideFail: (ev) => {
        const s = sideAt(ev.id);
        if (s) puff(s.x, ground(s.x, s.y), s.y, count(SD.fail.smoke * em, 1), SD.fail.size, C.fail, 3, 20);
      },
    },
    /** Markers for the extraction zone and active side objectives. */
    draw(w, dt) {
      const ex = w.extract;
      if (ex && LIVE.has(ex.state) && Number.isFinite(ex.x + ex.y)) drawExtract(ex.x, ex.y, ex.state, dt);
      if (w.sides?.length) drawSides(w.sides);
    },
  };
}
