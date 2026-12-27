// The danger marks on the ground (world.hazards) and what flies or shines over them: enemy globs and beams.
import { ENEMIES, VISUALS, FX } from '../../../config/index.js';
import { clamp } from '../../../core/math.js';
import { hullTop } from '../../../sim/hull.js';
import { memo, rand, rgb, NO_FLOOR } from '../util.js';
import { MARK } from '../marks.js';

const TG = FX.telegraph;

/** C: palette of combat.js. Returns drawHazards(world), called once a frame. */
export function createTelegraphs(fx, C) {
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
  /** Where a beam starts (a scratch array): a giant's maw, or the common height of its source over the hazard's start. */
  function emitter(h) {
    const e = h.owner, giant = VISUALS.giants[e?.type];
    const size = giant ? ENEMIES[e.type].radius * VISUALS.enemies[e.type].scale : 0;
    const ahead = giant ? giant.maw[0] * size : 0;
    from[0] = h.x + Math.cos(e?.facing ?? 0) * ahead;
    from[1] = ground(h.x, h.y) + (giant ? giant.maw[1] * size : TG.beamHeight[h.source] ?? TG.beamHeight.default);
    from[2] = h.y + Math.sin(e?.facing ?? 0) * ahead;
    return from;
  }

  /** A charging beam: a thin red sight line from the emitter that brightens and flickers until it fires. */
  function drawBeamWindup(h, prog, y) {
    const [ax, ay, az] = emitter(h);
    const W = TG.windup;
    const flick = 0.7 + 0.3 * Math.sin(fx.now * (20 + prog * 40));
    streaks.add(ax, ay, az, h.x2, y + 2, h.y2, W.width * (0.4 + prog), C.beam, W.gain * prog * flick, 1);
  }

  function drawBeam(h, hw, y) {
    const [ax, ay, az] = emitter(h);
    const gain = TG.beamIntensity * Math.min(1, TG.beamSpan / (hw * 2));
    streaks.add(ax, ay, az, h.x2, y, h.y2, hw * TG.beamWidth, C.beam, gain, 1);
    streaks.add(ax, ay, az, h.x2, y, h.y2, hw * 0.3, C.flash, gain, 1);
    const dx = h.x2 - h.x, dz = h.y2 - h.y;
    marks.add(MARK.STRIP, (h.x + h.x2) / 2, y, (h.y + h.y2) / 2, Math.atan2(dz, dx), Math.hypot(dx, dz) / 2, hw, 1, C.beam, 1.2, 0.3, 30, 0.01, 0);
    const u = Math.random();
    const px = h.x + dx * u, pz = h.y + dz * u, g = ground(px, pz);
    sparkBurst(px, g + 2, pz, Math.ceil(3 * em), 240, C.beam, 0.5, 1, 600, 0.04, g + 0.5);
    if (Math.random() < 0.3) fireball(px, g + 6, pz, 0, 20, 0, C.beam, 0.8, hw * 0.6, hw * 1.4, 0.6, 30, 1.5, 0, g);
    if (Math.random() < 0.2) puff(px, g, pz, 1, hw * 1.5, C.smoke, 2.5, 30, 0.5);
    lights.pulse(h.x2, y + 30, h.y2, TG.beamColor, TG.beamLight, 400, 0.15, h);
  }

  return function drawHazards(w) {
    for (const h of w.hazards) {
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
        const dx = h.x2 - h.x, dz = h.y2 - h.y;
        const L = Math.hypot(dx, dz);
        if (!(L > 0)) continue;
        const hw = (h.w || 30) / 2;
        const cx = (h.x + h.x2) / 2, cz = (h.y + h.y2) / 2;
        const y = Math.max(ground(h.x, h.y), ground(cx, cz), ground(h.x2, h.y2)) + TG.lift;
        if (h.firing) drawBeam(h, hw, y);
        else {
          marks.add(MARK.STRIP, cx, y, cz, Math.atan2(dz, dx), L / 2, hw, prog, C.danger, TG.alpha, Math.min(0.5, TG.edge / hw), TG.rimPulse, 0.02, L / 60);
          if (h.source === 'beam') drawBeamWindup(h, prog, y);
        }
      }
    }
  };
}
