// Heading strip (top centre): cardinal points, degrees, a pip for each target and a band for each side the swarm comes from.
import { HUD, HUD_COLORS as COL } from '../../config/index.ts';
import { COMPASS_PIP as PIP } from '../../config/presentation/ui.ts';
import { angleDiff, angleTo, clamp } from '../../core/math.ts';
import { T } from '../../text/index.ts';
import { compassColors } from '../../theme/canvas.ts';
import { canvasFonts } from '../../theme/typography.ts';
import { dprCanvas } from '../dom.ts';
import { paintBlip, paintPointer } from '../blips.ts';
import type { Approach } from './approaches.ts';
import type { Target } from './targets.ts';

export function createCompass(canvas: HTMLCanvasElement) {
  const { width: Wc, height: Hc, fov, step } = HUD.compass;
  const { ctx, begin } = dprCanvas(canvas, Wc, Hc);
  const scale = Wc / fov, half = fov / 2;
  const xOf = (offset: number) => Wc / 2 + offset * scale;
  const bg = ctx.createLinearGradient(0, 0, Wc, 0);
  bg.addColorStop(0, compassColors.edge);
  bg.addColorStop(0.5, compassColors.center);
  bg.addColorStop(1, compassColors.edge);
  /** A side of the horizon as a stretch of the strip; at the strip's end while that side is out of view. */
  function band(approach: Approach, heading: number) {
    const offset = clamp(angleDiff(heading, approach.a + Math.PI / 2), -half, half);
    const x0 = xOf(Math.max(-half, offset - approach.spread)), x1 = xOf(Math.min(half, offset + approach.spread)), high = approach.width * PIP.band;
    ctx.globalAlpha = approach.alpha;
    ctx.fillStyle = approach.color;
    ctx.fillRect(x0, Hc - high, x1 - x0, high);
    ctx.globalAlpha = 1;
  }
  /** A pip over the strip, or an arrowhead at its end that says which way to turn. */
  function pip(target: Target, offset: number) {
    if (Math.abs(offset) <= half) paintBlip(ctx, target, xOf(offset), PIP.y, PIP.r);
    else paintPointer(ctx, target, offset < 0 ? 1 : Wc - 1, PIP.y, offset < 0 ? Math.PI : 0, PIP.r);
  }

  return function draw(yaw: number, px: number, py: number, targets: Target[], approaches: Approach[]) {
    begin();
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, Wc, Hc);
    const heading = yaw + Math.PI / 2; // sim angle -90° (toward -y) is north
    for (const approach of approaches) band(approach, heading);
    ctx.textAlign = 'center';
    ctx.lineWidth = 1;
    for (let deg = 0; deg < 360; deg += step) {
      const offset = angleDiff(heading, (deg * Math.PI) / 180);
      if (Math.abs(offset) > half) continue;
      const opacity = 1 - (Math.abs(offset) / half) ** 2, pointX = xOf(offset);
      const major = deg % 90 === 0, mid = deg % 45 === 0;
      ctx.strokeStyle = `rgba(${compassColors.tickRgb},${(major ? 0.9 : 0.55) * opacity})`;
      ctx.beginPath();
      ctx.moveTo(pointX, Hc);
      ctx.lineTo(pointX, Hc - (major ? 11 : mid ? 8 : 5));
      ctx.stroke();
      if (major || mid) {
        ctx.fillStyle = major ? `rgba(${compassColors.cardinalRgb},${opacity})` : `rgba(${compassColors.tickRgb},${0.7 * opacity})`;
        ctx.font = major ? canvasFonts.label : canvasFonts.minor;
        ctx.fillText(major ? T.hud.cardinal[deg / 90] : String(deg), pointX, Hc - 13);
      }
    }
    for (const target of targets) if (target.far || (target.edge && target.marker)) pip(target, angleDiff(heading, angleTo(px, py, target.x, target.y) + Math.PI / 2));
    ctx.fillStyle = COL.ink;
    ctx.beginPath();
    ctx.moveTo(Wc / 2, Hc - 7); ctx.lineTo(Wc / 2 - 4, Hc); ctx.lineTo(Wc / 2 + 4, Hc);
    ctx.fill();
  };
}
