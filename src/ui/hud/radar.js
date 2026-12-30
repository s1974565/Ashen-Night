// Top-right radar, rotated so the view direction points up, over prepared map layers.
import { ENEMY_AI, HUD, HUD_COLORS as COL } from '../../config/index.js';
import { MAPVIEW, RADAR_MAP } from '../../config/ui.js';
import { besideGate } from '../../core/gate.js';
import { clamp } from '../../core/math.js';
import { roofPanels } from '../../core/roof.js';
import { coming, standing } from '../../sim/roof.js';
import { dprCanvas } from '../dom.js';
import { buildMapLayers, drawFrontier, drawRoof } from '../mapview.js';
import { paintBlip, paintPointer, paintReach, paintSpan } from '../blips.js';
import { enemyRadius, isBuried } from './util.js';

export function createRadar(canvas) {
  const { size: S, range, enemyMin, enemyScale, enemyMax } = HUD.radar;
  const { ctx, begin } = dprCanvas(canvas, S, S);
  const R = S / 2, k = R / range;
  const radial = (from, inner, outer) => {
    const g = ctx.createRadialGradient(R, R, from, R, R, R);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    return g;
  };
  const bg = radial(0, 'rgba(14,22,30,0.62)', 'rgba(6,10,14,0.82)'), shade = radial(R * 0.35, 'rgba(6,10,14,0.18)', 'rgba(6,10,14,0.7)');
  const cone = radial(0, 'rgba(219,228,231,0.12)', 'rgba(219,228,231,0.015)');
  let px = 0, py = 0, c = 1, s = 0;
  let layers = null;
  const rx = (x, y) => R + (-s * (x - px) + c * (y - py)) * k;
  const ry = (x, y) => R - (c * (x - px) + s * (y - py)) * k;
  const at = (x, y) => [rx(x, y), ry(x, y)];
  const inside = (x, y, m = 0) => (x - px) ** 2 + (y - py) ** 2 < (range - m) ** 2;

  function dots(list, color, pick, sizeOf) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const e of list) {
      if (e.dead || !pick(e) || !inside(e.x, e.y)) continue;
      const r = sizeOf(e);
      ctx.rect(rx(e.x, e.y) - r, ry(e.x, e.y) - r, r * 2, r * 2);
    }
    ctx.fill();
  }
  /** A target where it is, or as an arrowhead on the rim when it lies beyond the range and shows that far. */
  function drawTarget(t) {
    const X = rx(t.x, t.y) - R, Y = ry(t.x, t.y) - R, l = Math.hypot(X, Y), most = R - t.blip;
    if (l <= most) paintBlip(ctx, t, R + X, R + Y);
    else if (t.far) paintPointer(ctx, t, R + (X / l) * (R - 1), R + (Y / l) * (R - 1), Math.atan2(Y, X));
  }

  /** A stretch of the rim the swarm comes from, and for an assault a faint fan toward it. */
  function drawApproach(o, yaw) {
    const a = o.a - yaw - Math.PI / 2;
    ctx.globalAlpha = o.alpha;
    ctx.strokeStyle = ctx.fillStyle = o.color;
    ctx.lineWidth = o.width;
    ctx.beginPath();
    ctx.arc(R, R, R - o.width / 2, a - o.spread, a + o.spread);
    ctx.stroke();
    if (o.fan) {
      ctx.globalAlpha *= o.fan;
      ctx.beginPath();
      ctx.moveTo(R, R);
      ctx.arc(R, R, R, a - o.spread, a + o.spread);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** Ground, water, roads and buildings under the dots. */
  function drawMap(world) {
    layers.refresh();
    ctx.save();
    ctx.globalAlpha = RADAR_MAP.alpha;
    ctx.translate(R, R);
    ctx.transform(-s * k, -c * k, c * k, -s * k, 0, 0); // world offset → radar (view direction up)
    ctx.translate(layers.x0 - px, layers.y0 - py);
    ctx.scale(1 / layers.k, 1 / layers.k);
    ctx.drawImage(layers.base, 0, 0);
    ctx.drawImage(layers.things, 0, 0);
    ctx.restore();
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, S, S);
  }

  /** Step generator: the map layers, before the first draw. */
  function* prepare(map) {
    layers = yield* buildMapLayers(map, { pxPerUnit: RADAR_MAP.pxPerUnit, margin: RADAR_MAP.margin });
  }

  function draw(world, yaw, targets, approaches) {
    const p = world.player;
    px = p.x; py = p.y; c = Math.cos(yaw); s = Math.sin(yaw);
    begin();
    ctx.save();
    ctx.beginPath();
    ctx.arc(R, R, R - 1, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.clip();
    drawMap(world);
    // view cone, range rings and cross hairs
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(R, R);
    ctx.arc(R, R, R, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(219,228,231,0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const f of [1 / 3, 2 / 3]) { ctx.moveTo(R + R * f, R); ctx.arc(R, R, R * f, 0, Math.PI * 2); }
    ctx.moveTo(R, 0); ctx.lineTo(R, S); ctx.moveTo(0, R); ctx.lineTo(S, R);
    ctx.stroke();
    for (const o of approaches) drawApproach(o, yaw);
    if (world.frontier !== null) drawFrontier(ctx, at, world.frontier, world.arena.w);
    if (world.roof !== null) drawRoof(ctx, at, standing(world), world.arena.w);
    if (world.falls.length) drawRoof(ctx, at, coming(world).map((o) => roofPanels[o.panel]), world.arena.w, 'falling');
    for (const t of targets) {
      if (t.r) paintReach(ctx, t, rx(t.x, t.y), ry(t.x, t.y), t.r * k);
      if (t.half) {
        const from = besideGate(t, -t.half), to = besideGate(t, t.half);
        paintSpan(ctx, t.color, rx(...from), ry(...from), rx(...to), ry(...to), MAPVIEW.lines.width * 0.6);
      }
    }
    // enemy telegraphs
    ctx.strokeStyle = 'rgba(232,87,74,0.75)';
    for (const z of world.hazards) {
      if (z.visualOnly || !inside(z.x, z.y, -300)) continue;
      ctx.beginPath();
      if (z.kind === 'line') {
        ctx.lineWidth = Math.max(1.5, (z.w || 20) * k);
        ctx.moveTo(rx(z.x, z.y), ry(z.x, z.y));
        ctx.lineTo(rx(z.x2, z.y2), ry(z.x2, z.y2));
      }
      else { ctx.lineWidth = 1.2; ctx.arc(rx(z.x, z.y), ry(z.x, z.y), Math.max(2, (z.r || 40) * k), 0, Math.PI * 2); }
      ctx.stroke();
    }
    const size = (e) => clamp(enemyRadius(e) * enemyScale, enemyMin, enemyMax);
    dots(world.enemies, COL.enemy, (e) => !e.objective && !isBuried(e) && enemyRadius(e) < ENEMY_AI.bigRadius, size);
    dots(world.enemies, COL.big, (e) => !e.objective && e.type !== 'heap' && enemyRadius(e) >= ENEMY_AI.bigRadius, size);
    dots(world.allies, COL.ally, () => true, () => 2.2);
    dots(world.sentries, COL.ally, () => true, () => 2.6);
    ctx.restore();
    for (const t of targets) if (t.blip) drawTarget(t);
    // player
    ctx.fillStyle = COL.ink;
    ctx.beginPath();
    ctx.moveTo(R, R - 6); ctx.lineTo(R + 4.5, R + 4.5); ctx.lineTo(R, R + 2); ctx.lineTo(R - 4.5, R + 4.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(219,228,231,0.22)';
    ctx.beginPath();
    ctx.arc(R, R, R - 1, 0, Math.PI * 2);
    ctx.stroke();
  }
  return { prepare, draw };
}
