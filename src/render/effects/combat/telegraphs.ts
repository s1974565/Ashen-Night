// The danger marks on the ground (world.hazards) and what flies or shines over them: enemy globs and beams.
import type { World, Hazard } from '../../../sim/types.ts';
import type { Position } from '../../types.ts';
import type { Toolkit, Color } from '../toolkit.ts';
import type { Palette } from '../combat.ts';
import type { Waves } from './groundwave.ts';
import { ENEMIES, FX } from '../../../config/index.ts';
import { clamp } from '../../../core/math.ts';
import { hullTop } from '../../../sim/hull.ts';
import { memo, rand, rgb, NO_FLOOR } from '../util.ts';
import { mawOf } from '../../units/maw.ts';
import { MARK } from '../marks.ts';

interface BeamLine { x: number; y: number; x2: number; y2: number; till?: Position }

const TG = FX.telegraph;

/** C: palette of combat.ts; waves: groundwave.ts. Returns drawHazards(world), called once a frame. */
export function createTelegraphs(fx: Toolkit, colors: Palette, waves: Waves) {
  const { em, ground, discGround, fireball, spark, sparkBurst, puff, streaks, marks, lights } = fx;
  /** How a shot of this source looks in the air (FX.telegraph.glob, globs). */
  const globOf = memo((source: string) => {
    const look = { ...TG.glob, ...TG.globs[source as keyof typeof TG.globs] };
    return { ...look, tint: rgb(look.color) };
  });
  const burn = rgb(FX.burn.color), burnGlow = rgb(FX.burn.glowColor);

  function drawGlob(hazard: Hazard, prog: number) {
    const glob = globOf(hazard.source), distance = Math.hypot(hazard.x - hazard.ox!, hazard.y - hazard.oy!);
    const arc = clamp(distance * glob.arc, glob.minArc, glob.maxArc);
    const posX = hazard.ox! + (hazard.x - hazard.ox!) * prog, posZ = hazard.oy! + (hazard.y - hazard.oy!) * prog;
    const groundY = ground(posX, posZ) + 10 + (hazard.oz ?? 0) * (1 - prog) + hullTop(fx.world, hazard.x, hazard.y) * prog + 4 * arc * prog * (1 - prog);
    const size = Math.max(glob.size, glob.least && glob.least * Math.hypot(posX - fx.camPos.x, groundY - fx.camPos.y, posZ - fx.camPos.z));
    streaks.glow(posX, groundY, posZ, size, glob.tint, glob.gain);
    if (Math.random() < fx.dt / glob.trail) {
      fireball(posX, groundY, posZ, rand(-6, 6), rand(-6, 6), rand(-6, 6), glob.tint, 1.2, size * 0.9, size * 1.6, 0.4, 10, 1, 0, NO_FLOOR);
      spark(posX, groundY, posZ, rand(-20, 20), rand(0, 20), rand(-20, 20), glob.tint, 1.5, 0.35, 0.8, 0.3, 200, 1, 0.03, NO_FLOOR);
    }
  }

  /** The circle of a shot that has landed and goes on burning: flames in the red ring that told of it. */
  function drawPool(hazard: Hazard, posY: number) {
    const poolLook = TG.pool, fade = clamp(hazard.active / poolLook.fadeOut, 0, 1);
    marks.add(MARK.DISC, hazard.x, posY, hazard.y, 0, hazard.r, hazard.r, 1, colors.danger, poolLook.alpha, Math.min(0.5, TG.edge / hazard.r), 0, 1 / TG.hatch);
    fx.flameField(hazard.x, hazard.y, ground(hazard.x, hazard.y), hazard.r, fade, fx.dt, FX.burn, burn, burnGlow, null, 1, false);
  }

  const from = [0, 0, 0];
  /** Where a beam starts (a scratch array): the mouth of its source, or the common height of one over the hazard's start. */
  function emitter(hazard: Hazard) {
    const maw = hazard.owner && mawOf(hazard.owner);
    if (maw) return maw;
    from[0] = hazard.x;
    from[1] = ground(hazard.x, hazard.y) + (TG.beamHeight[hazard.source as keyof typeof TG.beamHeight] ?? TG.beamHeight.default);
    from[2] = hazard.y;
    return from;
  }

  /** A strip along the line of a hazard, piece by piece, so that a long one follows the ground; where that breaks off or rises like a wall another piece begins. */
  function strip(line: BeamLine, length: number, hw: number, prog: number, color: Color, gain: number, edge: number, pulse: number, stripes: number) {
    const count = Math.ceil(length / TG.look), step = length / count, ux = (line.x2 - line.x) / length, uz = (line.y2 - line.y) / length, angle = Math.atan2(uz, ux);
    let from = 0, last = ground(line.x, line.y), top = last;
    const lay = (to: number) => {
      const long = to - from, mid = (from + to) / 2;
      if (long > 0) marks.add(
        MARK.STRIP, line.x + ux * mid, top + TG.lift, line.y + uz * mid, angle, long / 2, hw,
        clamp((prog * length - from) / long, 0, 1), color, gain, edge, pulse, 0, stripes && long / TG.stripe
      );
      from = to;
    };
    for (let index = 1; index <= count; index++) {
      const groundY = ground(line.x + ux * step * index, line.y + uz * step * index), rise = groundY - last;
      if (Math.abs(rise) > step * TG.cliff) {
        lay(step * (rise > 0 ? index : index - 1)); // the lower one goes on into the wall
        top = groundY;
      } else top = Math.max(top, groundY);
      last = groundY;
      if (index === count || step * (index + 1) - from > TG.piece) {
        lay(step * index);
        top = groundY;
      }
    }
  }

  /** A charging beam: a thin red sight line from the mouth to where it will come down first, and the light that gathers there. */
  function drawBeamWindup(hazard: Hazard, told: BeamLine | null, prog: number) {
    const [ax, ay, az] = emitter(hazard), windupLook = TG.windup, posX = told ? hazard.x : hazard.till.x, posZ = told ? hazard.y : hazard.till.y, posY = told ? ground(posX, posZ) + TG.lift : hazard.till.z;
    const flick = 0.7 + 0.3 * Math.sin(fx.now * (20 + prog * 40));
    streaks.add(ax, ay, az, posX, posY + 2, posZ, windupLook.width * (0.4 + prog), colors.beam, windupLook.gain * prog * flick, 1);
    glare(hazard, ax, ay, az, prog * flick);
  }

  /** The light in the mouth it comes from. */
  function glare(hazard: Hazard, posX: number, posY: number, posZ: number, strength: number) {
    const { size, gain, core } = TG.maw, radius = size * (ENEMIES[hazard.owner?.type!]?.radius ?? hazard.w);
    streaks.glow(posX, posY, posZ, radius * (0.5 + 0.5 * strength), colors.beam, gain * strength);
    streaks.glow(posX, posY, posZ, radius * core, colors.flash, gain * strength);
  }

  function shine(ax: number, ay: number, az: number, posX: number, posY: number, posZ: number, hw: number) {
    const less = Math.min(1, TG.beamSpan / (hw * 2));
    streaks.add(ax, ay, az, posX, posY, posZ, hw * TG.beamWidth, colors.beam, TG.beamGlow * less, 1);
    streaks.add(ax, ay, az, posX, posY, posZ, hw * 0.3, colors.flash, TG.beamCore * less, 1);
  }

  /** What burns at (px, pz), where a beam `hw` to each side meets the ground. */
  function scorch(px: number, pz: number, hw: number) {
    const groundY = ground(px, pz);
    sparkBurst(px, groundY + 2, pz, Math.ceil(9 * em), 240, colors.beam, 0.5, 1, 600, 0.04, groundY + 0.5);
    if (Math.random() < 0.9) fireball(px, groundY + 6, pz, 0, 20, 0, colors.beam, 0.8, hw * 0.6, hw * 1.4, 0.6, 30, 1.5, 0, groundY);
    if (Math.random() < 0.6) puff(px, groundY, pz, 1, hw * 1.5, colors.smoke, 2.5, 30, 0.5);
  }

  /** The line of a hazard from (x, y) on, no farther than it gets (h.till): {x, y, x2, y2}, or null where nothing of it is left. */
  function lineFrom({ x: x0, y: y0, x2, y2, till }: BeamLine, posX: number, posY: number) {
    const end = till ?? { x: x2, y: y2 };
    return (end.x - posX) * (x2 - x0) + (end.y - posY) * (y2 - y0) > 1 ? { x: posX, y: posY, x2: end.x, y2: end.y } : null;
  }

  function mark(line: BeamLine, hw: number, prog: number) {
    strip(line, Math.hypot(line.x2 - line.x, line.y2 - line.y), hw, prog, colors.danger, TG.alpha, Math.min(0.5, TG.edge / hw), TG.rimPulse, 1);
  }

  /** A beam that burns: one ray from the mouth to its foot, or to what stops it before; what of its line is still before it stays marked. */
  function drawBeam(hazard: Hazard, hw: number) {
    const { spot, stop } = hazard, { x: posX, y: posZ, z: height } = stop ?? spot, [ax, ay, az] = emitter(hazard), left = lineFrom(hazard, spot.x, spot.y), groundY = ground(posX, posZ) + TG.lift, posY = Math.max(height, groundY);
    if (left) mark(left, hw, 0);
    shine(ax, ay, az, posX, posY, posZ, hw);
    glare(hazard, ax, ay, az, 1);
    lights.pulse(posX, posY + 30, posZ, TG.beamColor, TG.beamLight * 1.5, 520, 0.15, hazard);
    if (posY > groundY + hw) { // on a wall, a gun or a dome
      streaks.glow(posX, posY, posZ, hw * 2.4, colors.beam, 1.2);
      sparkBurst(posX, posY, posZ, Math.ceil(4 * em), 260, colors.beam, 0.5, 1, 500, 0.04);
      return;
    }
    marks.add(MARK.GLOW, posX, groundY, posZ, 0, hw * 1.5, hw * 1.5, 1, colors.beam, TG.burning * 1.6);
    scorch(posX + rand(-0.5, 0.5) * hw, posZ + rand(-0.5, 0.5) * hw, hw);
  }

  return function drawHazards(world: World) {
    for (const hazard of world.hazards) {
      if (hazard.kind === 'ring') {
        waves.ring(hazard);
        continue;
      }
      const prog = clamp(1 - hazard.t / (hazard.total || 1), 0, 1);
      if (hazard.kind === 'circle') {
        if (!(hazard.r > 0)) continue;
        const posY = discGround(hazard.x, hazard.y, hazard.r) + TG.lift;
        if (hazard.firing) {
          drawPool(hazard, posY);
          continue;
        }
        marks.add(
          MARK.DISC, hazard.x, posY, hazard.y, 0, hazard.r, hazard.r, prog, colors.danger, TG.alpha,
          Math.min(0.5, (TG.edge * (hazard.big ? 1.6 : 1)) / hazard.r), TG.rimPulse, 1 / TG.hatch
        );
        if (hazard.ox !== undefined) drawGlob(hazard, prog);
      } else if (hazard.kind === 'line') {
        const hw = (hazard.w || 30) / 2;
        if (hazard.firing) drawBeam(hazard, hw);
        else {
          const line = lineFrom(hazard, hazard.x, hazard.y);
          if (line) mark(line, hw, prog);
          if (hazard.active) drawBeamWindup(hazard, line, prog);
        }
      }
    }
  };
}
