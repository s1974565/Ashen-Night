// Full tactical map while the map key is held: the whole arena, units, objectives and warnings, north up.
import { ENEMY_AI, HUD, HUD_COLORS as COL } from '../../config/index.ts';
import { TAC_LABEL } from '../../config/presentation/ui.ts';
import { clamp } from '../../core/math.ts';
import { roofPanels } from '../../core/world/roof.ts';
import { stillHeld } from '../../sim/sites.ts';
import { coming, standing } from '../../sim/roof.ts';
import { tacticalColors } from '../../theme/canvas.ts';
import { dprCanvas } from '../dom.ts';
import { buildMapLayers, drawBaseFronts, drawFrontier, drawLines, drawRoof, haloText } from '../mapview.ts';
import { paintBlip, paintReach } from '../blips.ts';
import { enemyRadius, isBuried } from './util.ts';
import type { MapLayers } from '../mapview.ts';
import type { World } from '../../sim/types.ts';
import type { Approach } from './approaches.ts';
import type { Target } from './targets.ts';
import type { GameMap } from '../../sim/terrain.ts';

export function createTacMap(canvas: HTMLCanvasElement) {
  const { fill, maxPx, margin, rebuildMs } = HUD.tacMap;
  let size = 0, ctx: CanvasRenderingContext2D, begin: () => void, map: GameMap, layers: MapLayers;
  let rebuild: ReturnType<typeof buildLayers> | null = null;
  let fit: { sx(pointX: number): number; sy(pointY: number): number; k: number; W: number; H: number };

  /** Size the canvas for the screen (CSS px). Layers for the new size follow over the next frames; until then the old ones are scaled. */
  function resize(viewWidth: number, viewHeight: number) {
    const next = Math.round(Math.min(maxPx, Math.min(viewWidth, viewHeight) * fill));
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
    const { w: arenaWidth, h: arenaHeight } = map.arena, scale = size / (Math.max(arenaWidth, arenaHeight) + 2 * margin), viewWidth = (layers.W / layers.k) * scale, viewHeight = (layers.H / layers.k) * scale;
    const ox = (size - viewWidth) / 2, oy = (size - viewHeight) / 2;
    fit = { sx: (pointX: number) => ox + (pointX - layers.x0) * scale, sy: (pointY: number) => oy + (pointY - layers.y0) * scale, k: scale, W: viewWidth, H: viewHeight };
  }
  /** Step generator: the map layers, before the first draw. */
  function* prepare(nextMap: GameMap) {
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
  const dot = (pointX: number, pointY: number, radius: number) => ctx.rect(fit.sx(pointX) - radius, fit.sy(pointY) - radius, radius * 2, radius * 2);

  /** The sides the swarm comes from, as arcs around the player at (X, Y): an assault's where its line stands. */
  function drawApproaches(list: Approach[], screenX: number, screenY: number) {
    for (const approach of list) {
      ctx.globalAlpha = approach.alpha;
      ctx.strokeStyle = approach.color;
      ctx.lineWidth = approach.width;
      ctx.beginPath();
      ctx.arc(screenX, screenY, approach.near ? approach.near * fit.k : TAC_LABEL.packRing, approach.a - approach.spread, approach.a + approach.spread);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** What lies beyond the map stands on its edge. */
  function drawTargets(list: Target[]) {
    const { edge } = TAC_LABEL;
    for (const target of list) {
      if (!target.blip) continue;
      const screenX = clamp(fit.sx(target.x), edge, size - edge), screenY = clamp(fit.sy(target.y), edge, size - edge);
      if (target.r) paintReach(ctx, target, screenX, screenY, target.r * fit.k);
      paintBlip(ctx, target, screenX, screenY, target.blip * TAC_LABEL.blip);
      if (target.name) haloText(ctx, target.name, screenX, screenY + target.blip + TAC_LABEL.gap, TAC_LABEL.font, target.done ? COL.done : target.color);
    }
  }

  function draw(world: World, yaw: number, targets: Target[], approaches: Approach[]) {
    const { sx, sy, k: scale, W: viewWidth, H: viewHeight } = fit;
    begin();
    ctx.fillStyle = tacticalColors.background;
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(layers.base, sx(layers.x0), sy(layers.y0), viewWidth, viewHeight);
    ctx.drawImage(layers.things, sx(layers.x0), sy(layers.y0), viewWidth, viewHeight);
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = tacticalColors.edge;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx(0), sy(0), map.arena.w * scale, map.arena.h * scale);
    ctx.setLineDash([]);
    const at = (pointX: number, pointY: number): [number, number] => [sx(pointX), sy(pointY)];
    const pass = world.defence ?? world.breach;
    if (pass) drawLines(ctx, map, at, pass.index, (pointX, pointY) => world.barriers.some((gate) => gate.x === pointX && gate.y === pointY && stillHeld(world, gate)));
    if (world.frontier !== null) drawFrontier(ctx, at, world.frontier, map.arena.w);
    if (world.roof !== null) drawRoof(ctx, at, standing(world), map.arena.w);
    if (world.falls.length) drawRoof(ctx, at, coming(world).map((approach) => roofPanels[approach.panel]), map.arena.w, 'falling');
    drawBaseFronts(ctx, map, at, (pointX, pointY) => world.bases.some((baseEntry) => baseEntry.x === pointX && baseEntry.y === pointY && baseEntry.state !== 'done'));
    ctx.fillStyle = COL.enemy;
    ctx.beginPath();
    for (const enemy of world.enemies) {
      if (!enemy.dead && !isBuried(enemy)) dot(enemy.x, enemy.y, enemyRadius(enemy) >= ENEMY_AI.bigRadius ? 3.5 : 1.6);
    }
    ctx.fill();
    for (const [list, radius] of [[world.allies, 2.2], [world.sentries, 2.4]] as const) {
      ctx.fillStyle = COL.ally;
      ctx.beginPath();
      for (const unit of list) if (!unit.dead) dot(unit.x, unit.y, radius);
      ctx.fill();
    }
    ctx.textAlign = 'center';
    drawTargets(targets);
    const player = world.player, screenX = sx(player.x), screenY = sy(player.y);
    drawApproaches(approaches, screenX, screenY);
    // player with view cone
    ctx.fillStyle = tacticalColors.cone;
    ctx.beginPath();
    ctx.moveTo(screenX, screenY);
    ctx.arc(screenX, screenY, 70, yaw - 0.6, yaw + 0.6);
    ctx.fill();
    ctx.save();
    ctx.translate(screenX, screenY);
    ctx.rotate(yaw + Math.PI / 2);
    ctx.strokeStyle = COL.ally;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COL.ink;
    ctx.strokeStyle = tacticalColors.playerOutline;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(0, 4); ctx.lineTo(-8, 8); ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
  return { prepare, resize, update, draw };
}
