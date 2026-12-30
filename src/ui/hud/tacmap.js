// Full tactical map while the map key is held: the whole arena, units, objectives and warnings, north up.
import { ENEMY_AI, HUD, HUD_COLORS as COL } from '../../config/index.js';
import { TAC_LABEL } from '../../config/ui.js';
import { clamp } from '../../core/math.js';
import { roofPanels } from '../../core/roof.js';
import { stillHeld } from '../../sim/sites.js';
import { coming, standing } from '../../sim/roof.js';
import { dprCanvas } from '../dom.js';
import { buildMapLayers, drawBaseFronts, drawFrontier, drawLines, drawRoof, haloText } from '../mapview.js';
import { paintBlip, paintReach } from '../blips.js';
import { enemyRadius, isBuried } from './util.js';

export function createTacMap(canvas) {
  const { fill, maxPx, margin, rebuildMs } = HUD.tacMap;
  let size = 0, ctx = null, begin = null, map = null, layers = null, rebuild = null, fit = null;

  /** Size the canvas for the screen (CSS px). Layers for the new size follow over the next frames; until then the old ones are scaled. */
  function resize(W, H) {
    const next = Math.round(Math.min(maxPx, Math.min(W, H) * fill));
    if (next === size || next < 50) return;
    size = next;
    ({ ctx, begin } = dprCanvas(canvas, size, size));
    if (!layers) return;
    place();
    rebuild = buildLayers();
  }
  function* buildLayers() {
    const side = Math.max(map.arena.w, map.arena.h) + 2 * margin;
    layers = yield* buildMapLayers(map, { pxPerUnit: canvas.width / side, margin, shadows: true });
    place();
  }
  /** Where the layers sit on the canvas, in CSS px. */
  function place() {
    const { w, h } = map.arena, k = size / (Math.max(w, h) + 2 * margin), W = (layers.W / layers.k) * k, H = (layers.H / layers.k) * k;
    const ox = (size - W) / 2, oy = (size - H) / 2;
    fit = { sx: (x) => ox + (x - layers.x0) * k, sy: (y) => oy + (y - layers.y0) * k, k, W, H };
  }
  /** Step generator: the map layers, before the first draw. */
  function* prepare(nextMap) {
    map = nextMap;
    rebuild = null;
    for (let built = 0; built !== size;) { // again when the window changed meanwhile
      built = size;
      yield* buildLayers();
    }
  }
  /** Every frame, open or not: patch collapses in, go on with a rebuild for a few ms. */
  function update() {
    layers.refresh();
    const until = performance.now() + rebuildMs;
    while (rebuild && performance.now() < until) if (rebuild.next().done) rebuild = null;
  }
  const dot = (x, y, r) => ctx.rect(fit.sx(x) - r, fit.sy(y) - r, r * 2, r * 2);

  /** The sides the swarm comes from, as arcs around the player at (X, Y): an assault's where its line stands. */
  function drawApproaches(list, X, Y) {
    for (const o of list) {
      ctx.globalAlpha = o.alpha;
      ctx.strokeStyle = o.color;
      ctx.lineWidth = o.width;
      ctx.beginPath();
      ctx.arc(X, Y, o.near ? o.near * fit.k : TAC_LABEL.packRing, o.a - o.spread, o.a + o.spread);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** What lies beyond the map stands on its edge. */
  function drawTargets(list) {
    const { edge } = TAC_LABEL;
    for (const t of list) {
      if (!t.blip) continue;
      const X = clamp(fit.sx(t.x), edge, size - edge), Y = clamp(fit.sy(t.y), edge, size - edge);
      if (t.r) paintReach(ctx, t, X, Y, t.r * fit.k);
      paintBlip(ctx, t, X, Y, t.blip * TAC_LABEL.blip);
      if (t.name) haloText(ctx, t.name, X, Y + t.blip + TAC_LABEL.gap, TAC_LABEL.font, t.done ? COL.done : t.color);
    }
  }

  function draw(world, yaw, targets, approaches) {
    const { sx, sy, k, W, H } = fit;
    begin();
    ctx.fillStyle = 'rgba(5,8,11,0.92)';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(layers.base, sx(layers.x0), sy(layers.y0), W, H);
    ctx.drawImage(layers.things, sx(layers.x0), sy(layers.y0), W, H);
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = 'rgba(255,224,170,0.4)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx(0), sy(0), map.arena.w * k, map.arena.h * k);
    ctx.setLineDash([]);
    const at = (x, y) => [sx(x), sy(y)];
    const pass = world.defence ?? world.breach;
    if (pass) drawLines(ctx, map, at, pass.index, (x, y) => world.barriers.some((g) => g.x === x && g.y === y && stillHeld(world, g)));
    if (world.frontier !== null) drawFrontier(ctx, at, world.frontier, map.arena.w);
    if (world.roof !== null) drawRoof(ctx, at, standing(world), map.arena.w);
    if (world.falls.length) drawRoof(ctx, at, coming(world).map((o) => roofPanels[o.panel]), map.arena.w, 'falling');
    drawBaseFronts(ctx, map, at, (x, y) => world.bases.some((b) => b.x === x && b.y === y && b.state !== 'done'));
    for (const [list, color, r] of [[world.enemies, COL.enemy, 1.6], [world.allies, COL.ally, 2.2], [world.sentries, COL.ally, 2.4]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const e of list) {
        if (!e.dead && !(list === world.enemies && isBuried(e))) {
          dot(e.x, e.y, list === world.enemies && enemyRadius(e) >= ENEMY_AI.bigRadius ? 3.5 : r);
        }
      }
      ctx.fill();
    }
    ctx.textAlign = 'center';
    drawTargets(targets);
    const p = world.player, X = sx(p.x), Y = sy(p.y);
    drawApproaches(approaches, X, Y);
    // player with view cone
    ctx.fillStyle = 'rgba(219,228,231,0.14)';
    ctx.beginPath();
    ctx.moveTo(X, Y);
    ctx.arc(X, Y, 70, yaw - 0.6, yaw + 0.6);
    ctx.fill();
    ctx.save();
    ctx.translate(X, Y);
    ctx.rotate(yaw + Math.PI / 2);
    ctx.strokeStyle = COL.ally;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COL.ink;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(0, 4); ctx.lineTo(-8, 8); ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
  return { prepare, resize, update, draw };
}
