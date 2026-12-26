// Heading strip (top centre): cardinal points, degrees, a pip for each target and a band for each side the swarm comes from.
import { HUD, HUD_COLORS as COL } from '../../config/index.js';
import { COMPASS_PIP as PIP } from '../../config/ui.js';
import { angleDiff, angleTo, clamp } from '../../core/math.js';
import { T } from '../../text/index.js';
import { dprCanvas } from '../dom.js';
import { paintBlip, paintPointer } from '../blips.js';

export function createCompass(canvas) {
  const { width: Wc, height: Hc, fov, step } = HUD.compass;
  const { ctx, begin } = dprCanvas(canvas, Wc, Hc);
  const k = Wc / fov, half = fov / 2;
  const xOf = (d) => Wc / 2 + d * k;
  const bg = ctx.createLinearGradient(0, 0, Wc, 0);
  bg.addColorStop(0, 'rgba(6,10,14,0)');
  bg.addColorStop(0.5, 'rgba(6,10,14,0.45)');
  bg.addColorStop(1, 'rgba(6,10,14,0)');
  /** A side of the horizon as a stretch of the strip; at the strip's end while that side is out of view. */
  function band(o, heading) {
    const d = clamp(angleDiff(heading, o.a + Math.PI / 2), -half, half);
    const x0 = xOf(Math.max(-half, d - o.spread)), x1 = xOf(Math.min(half, d + o.spread)), high = o.width * PIP.band;
    ctx.globalAlpha = o.alpha;
    ctx.fillStyle = o.color;
    ctx.fillRect(x0, Hc - high, x1 - x0, high);
    ctx.globalAlpha = 1;
  }
  /** A pip over the strip, or an arrowhead at its end that says which way to turn. */
  function pip(t, d) {
    if (Math.abs(d) <= half) paintBlip(ctx, t, xOf(d), PIP.y, PIP.r);
    else paintPointer(ctx, t, d < 0 ? 1 : Wc - 1, PIP.y, d < 0 ? Math.PI : 0, PIP.r);
  }

  return function draw(yaw, px, py, targets, approaches) {
    begin();
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, Wc, Hc);
    const heading = yaw + Math.PI / 2; // sim angle -90° (toward -y) is north
    for (const o of approaches) band(o, heading);
    ctx.textAlign = 'center';
    ctx.lineWidth = 1;
    for (let deg = 0; deg < 360; deg += step) {
      const d = angleDiff(heading, (deg * Math.PI) / 180);
      if (Math.abs(d) > half) continue;
      const a = 1 - (Math.abs(d) / half) ** 2, x = xOf(d);
      const major = deg % 90 === 0, mid = deg % 45 === 0;
      ctx.strokeStyle = `rgba(219,228,231,${(major ? 0.9 : 0.55) * a})`;
      ctx.beginPath();
      ctx.moveTo(x, Hc);
      ctx.lineTo(x, Hc - (major ? 11 : mid ? 8 : 5));
      ctx.stroke();
      if (major || mid) {
        ctx.fillStyle = major ? `rgba(236,226,206,${a})` : `rgba(219,228,231,${0.7 * a})`;
        ctx.font = major ? '600 13px Pretendard, "Noto Sans KR", sans-serif' : '500 10px ui-monospace, Consolas, monospace';
        ctx.fillText(major ? T.hud.cardinal[deg / 90] : String(deg), x, Hc - 13);
      }
    }
    for (const t of targets) if (t.far || (t.edge && t.marker)) pip(t, angleDiff(heading, angleTo(px, py, t.x, t.y) + Math.PI / 2));
    ctx.fillStyle = COL.ink;
    ctx.beginPath();
    ctx.moveTo(Wc / 2, Hc - 7); ctx.lineTo(Wc / 2 - 4, Hc); ctx.lineTo(Wc / 2 + 4, Hc);
    ctx.fill();
  };
}
