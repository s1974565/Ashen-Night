// The danger marks on the ground (world.hazards) and what flies or shines over them: enemy globs and beams.
import { ENEMIES, FX } from '../../../config/index.js';
import { clamp } from '../../../core/math.js';
import { hullTop } from '../../../sim/hull.js';
import { memo, rand, rgb, NO_FLOOR } from '../util.js';
import { mawOf } from '../../units/maw.js';
import { MARK } from '../marks.js';

const TG = FX.telegraph;

/** C: palette of combat.js; waves: groundwave.js. Returns drawHazards(world), called once a frame. */
export function createTelegraphs(fx, C, waves) {
  const { em, ground, discGround, fireball, spark, sparkBurst, puff, streaks, marks, lights } = fx;
  /** How a shot of this source looks in the air (FX.telegraph.glob, globs). */
  const globOf = memo((source) => {
    const look = { ...TG.glob, ...TG.globs[source] };
    return { ...look, tint: rgb(look.color) };
  });
  const burn = rgb(FX.burn.color), burnGlow = rgb(FX.burn.glowColor);

  function drawGlob(h, prog) {
    const G = globOf(h.source), d = Math.hypot(h.x - h.ox, h.y - h.oy);
    const arc = clamp(d * G.arc, G.minArc, G.maxArc);
    const x = h.ox + (h.x - h.ox) * prog, z = h.oy + (h.y - h.oy) * prog;
    const y = ground(x, z) + 10 + (h.oz ?? 0) * (1 - prog) + hullTop(fx.world, h.x, h.y) * prog + 4 * arc * prog * (1 - prog);
    const size = Math.max(G.size, G.least && G.least * Math.hypot(x - fx.camPos.x, y - fx.camPos.y, z - fx.camPos.z));
    streaks.glow(x, y, z, size, G.tint, G.gain);
    if (Math.random() < fx.dt / G.trail) {
      fireball(x, y, z, rand(-6, 6), rand(-6, 6), rand(-6, 6), G.tint, 1.2, size * 0.9, size * 1.6, 0.4, 10, 1, 0, NO_FLOOR);
      spark(x, y, z, rand(-20, 20), rand(0, 20), rand(-20, 20), G.tint, 1.5, 0.35, 0.8, 0.3, 200, 1, 0.03, NO_FLOOR);
    }
  }

  /** The circle of a shot that has landed and goes on burning: flames in the red ring that told of it. */
  function drawPool(h, y) {
    const P = TG.pool, fade = clamp(h.active / P.fadeOut, 0, 1);
    marks.add(MARK.DISC, h.x, y, h.y, 0, h.r, h.r, 1, C.danger, P.alpha, Math.min(0.5, TG.edge / h.r), 0, 1 / TG.hatch);
    fx.flameField(h.x, h.y, ground(h.x, h.y), h.r, fade, fx.dt, FX.burn, burn, burnGlow, null, 1, false);
  }

  const from = [0, 0, 0];
  /** Where a beam starts (a scratch array): the mouth of its source, or the common height of one over the hazard's start. */
  function emitter(h) {
    const maw = h.owner && mawOf(h.owner);
    if (maw) return maw;
    from[0] = h.x;
    from[1] = ground(h.x, h.y) + (TG.beamHeight[h.source] ?? TG.beamHeight.default);
    from[2] = h.y;
    return from;
  }

  /** A strip along the line of a hazard, piece by piece, so that a long one follows the ground; where that breaks off or rises like a wall another piece begins. */
  function strip(h, L, hw, prog, color, gain, edge, pulse, stripes) {
    const n = Math.ceil(L / TG.look), step = L / n, ux = (h.x2 - h.x) / L, uz = (h.y2 - h.y) / L, a = Math.atan2(uz, ux);
    let from = 0, last = ground(h.x, h.y), top = last;
    const lay = (to) => {
      const long = to - from, mid = (from + to) / 2;
      if (long > 0) marks.add(MARK.STRIP, h.x + ux * mid, top + TG.lift, h.y + uz * mid, a, long / 2, hw, clamp((prog * L - from) / long, 0, 1), color, gain, edge, pulse, 0, stripes && long / TG.stripe);
      from = to;
    };
    for (let i = 1; i <= n; i++) {
      const g = ground(h.x + ux * step * i, h.y + uz * step * i), rise = g - last;
      if (Math.abs(rise) > step * TG.cliff) {
        lay(step * (rise > 0 ? i : i - 1)); // the lower one goes on into the wall
        top = g;
      } else top = Math.max(top, g);
      last = g;
      if (i === n || step * (i + 1) - from > TG.piece) {
        lay(step * i);
        top = g;
      }
    }
  }

  /** A charging beam: a thin red sight line from the mouth to where it will come down first, and the light that gathers there. */
  function drawBeamWindup(h, told, prog) {
    const [ax, ay, az] = emitter(h), W = TG.windup, x = told ? h.x : h.till.x, z = told ? h.y : h.till.y, y = told ? ground(x, z) + TG.lift : h.till.z;
    const flick = 0.7 + 0.3 * Math.sin(fx.now * (20 + prog * 40));
    streaks.add(ax, ay, az, x, y + 2, z, W.width * (0.4 + prog), C.beam, W.gain * prog * flick, 1);
    glare(h, ax, ay, az, prog * flick);
  }

  /** The light in the mouth it comes from. */
  function glare(h, x, y, z, k) {
    const { size, gain, core } = TG.maw, r = size * (ENEMIES[h.owner?.type]?.radius ?? h.w);
    streaks.glow(x, y, z, r * (0.5 + 0.5 * k), C.beam, gain * k);
    streaks.glow(x, y, z, r * core, C.flash, gain * k);
  }

  function shine(ax, ay, az, x, y, z, hw) {
    const less = Math.min(1, TG.beamSpan / (hw * 2));
    streaks.add(ax, ay, az, x, y, z, hw * TG.beamWidth, C.beam, TG.beamGlow * less, 1);
    streaks.add(ax, ay, az, x, y, z, hw * 0.3, C.flash, TG.beamCore * less, 1);
  }

  /** What burns at (px, pz), where a beam `hw` to each side meets the ground. */
  function scorch(px, pz, hw) {
    const g = ground(px, pz);
    sparkBurst(px, g + 2, pz, Math.ceil(9 * em), 240, C.beam, 0.5, 1, 600, 0.04, g + 0.5);
    if (Math.random() < 0.9) fireball(px, g + 6, pz, 0, 20, 0, C.beam, 0.8, hw * 0.6, hw * 1.4, 0.6, 30, 1.5, 0, g);
    if (Math.random() < 0.6) puff(px, g, pz, 1, hw * 1.5, C.smoke, 2.5, 30, 0.5);
  }

  /** The line of a hazard from (x, y) on, no farther than it gets (h.till): {x, y, x2, y2}, or null where nothing of it is left. */
  function lineFrom({ x: x0, y: y0, x2, y2, till }, x, y) {
    const end = till ?? { x: x2, y: y2 };
    return (end.x - x) * (x2 - x0) + (end.y - y) * (y2 - y0) > 1 ? { x, y, x2: end.x, y2: end.y } : null;
  }

  function mark(line, hw, prog) {
    strip(line, Math.hypot(line.x2 - line.x, line.y2 - line.y), hw, prog, C.danger, TG.alpha, Math.min(0.5, TG.edge / hw), TG.rimPulse, 1);
  }

  /** A beam that burns: one ray from the mouth to its foot, or to what stops it before; what of its line is still before it stays marked. */
  function drawBeam(h, hw) {
    const { spot, stop } = h, { x, y: z, z: height } = stop ?? spot, [ax, ay, az] = emitter(h), left = lineFrom(h, spot.x, spot.y), g = ground(x, z) + TG.lift, y = Math.max(height, g);
    if (left) mark(left, hw, 0);
    shine(ax, ay, az, x, y, z, hw);
    glare(h, ax, ay, az, 1);
    lights.pulse(x, y + 30, z, TG.beamColor, TG.beamLight * 1.5, 520, 0.15, h);
    if (y > g + hw) { // on a wall, a gun or a dome
      streaks.glow(x, y, z, hw * 2.4, C.beam, 1.2);
      sparkBurst(x, y, z, Math.ceil(4 * em), 260, C.beam, 0.5, 1, 500, 0.04);
      return;
    }
    marks.add(MARK.GLOW, x, g, z, 0, hw * 1.5, hw * 1.5, 1, C.beam, TG.burning * 1.6);
    scorch(x + rand(-0.5, 0.5) * hw, z + rand(-0.5, 0.5) * hw, hw);
  }

  return function drawHazards(w) {
    for (const h of w.hazards) {
      if (h.kind === 'ring') {
        waves.ring(h);
        continue;
      }
      const prog = clamp(1 - h.t / (h.total || 1), 0, 1);
      if (h.kind === 'circle') {
        if (!(h.r > 0)) continue;
        const y = discGround(h.x, h.y, h.r) + TG.lift;
        if (h.firing) {
          drawPool(h, y);
          continue;
        }
        marks.add(MARK.DISC, h.x, y, h.y, 0, h.r, h.r, prog, C.danger, TG.alpha, Math.min(0.5, (TG.edge * (h.big ? 1.6 : 1)) / h.r), TG.rimPulse, 1 / TG.hatch);
        if (h.ox !== undefined) drawGlob(h, prog);
      } else if (h.kind === 'line') {
        const hw = (h.w || 30) / 2;
        if (h.firing) drawBeam(h, hw);
        else {
          const line = lineFrom(h, h.x, h.y);
          if (line) mark(line, hw, prog);
          if (h.active) drawBeamWindup(h, line, prog);
        }
      }
    }
  };
}
