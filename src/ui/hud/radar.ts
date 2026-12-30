// Top-right radar, rotated so the view direction points up, over prepared map layers.
import { ENEMY_AI, HUD, HUD_COLORS as COL } from '../../config/index.ts';
import { MAPVIEW, RADAR_MAP } from '../../config/presentation/ui.ts';
import { besideGate } from '../../core/world/gate.ts';
import { clamp } from '../../core/math.ts';
import { roofPanels } from '../../core/world/roof.ts';
import { coming, standing } from '../../sim/roof.ts';
import { radarColors } from '../../theme/canvas.ts';
import { dprCanvas } from '../dom.ts';
import { buildMapLayers, drawFrontier, drawRoof } from '../mapview.ts';
import { paintBlip, paintPointer, paintReach, paintSpan } from '../blips.ts';
import { enemyRadius, isBuried } from './util.ts';
import type { MapLayers } from '../mapview.ts';
import type { World, Enemy } from '../../sim/types.ts';
import type { Approach } from './approaches.ts';
import type { Target } from './targets.ts';
import type { GameMap } from '../../sim/terrain.ts';

export function createRadar(canvas: HTMLCanvasElement) {
  const { size: sizePx, range, enemyMin, enemyScale, enemyMax } = HUD.radar;
  const { ctx, begin } = dprCanvas(canvas, sizePx, sizePx);
  const radius = sizePx / 2, scale = radius / range;
  const radial = (from: number, inner: string, outer: string) => {
    const gradient = ctx.createRadialGradient(radius, radius, from, radius, radius, radius);
    gradient.addColorStop(0, inner);
    gradient.addColorStop(1, outer);
    return gradient;
  };
  const bg = radial(0, radarColors.center, radarColors.edge);
  const shade = radial(radius * 0.35, radarColors.shadeCenter, radarColors.shadeEdge);
  const cone = radial(0, radarColors.coneCenter, radarColors.coneEdge);
  let px = 0, py = 0, cosYaw = 1, sinYaw = 0;
  let layers: MapLayers;
  const rx = (pointX: number, pointY: number) => radius + (-sinYaw * (pointX - px) + cosYaw * (pointY - py)) * scale;
  const ry = (pointX: number, pointY: number) => radius - (cosYaw * (pointX - px) + sinYaw * (pointY - py)) * scale;
  const at = (pointX: number, pointY: number): [number, number] => [rx(pointX, pointY), ry(pointX, pointY)];
  const inside = (pointX: number, pointY: number, margin = 0) => (pointX - px) ** 2 + (pointY - py) ** 2 < (range - margin) ** 2;

  function dot(unit: { x: number; y: number }, size: number) {
    ctx.rect(rx(unit.x, unit.y) - size, ry(unit.x, unit.y) - size, size * 2, size * 2);
  }

  // Keep the large dots over the small ones without scanning the whole swarm twice.
  const large: Enemy[] = [];
  function enemies(units: Enemy[]) {
    ctx.fillStyle = COL.enemy;
    ctx.beginPath();
    for (const unit of units) {
      if (unit.dead || unit.objective || !inside(unit.x, unit.y)) continue;
      const body = enemyRadius(unit);
      if (body >= ENEMY_AI.bigRadius) {
        if (unit.type !== 'heap') large.push(unit);
      } else if (!isBuried(unit)) dot(unit, clamp(body * enemyScale, enemyMin, enemyMax));
    }
    ctx.fill();
    ctx.fillStyle = COL.big;
    ctx.beginPath();
    for (const unit of large) dot(unit, clamp(enemyRadius(unit) * enemyScale, enemyMin, enemyMax));
    ctx.fill();
    large.length = 0;
  }

  function friendly(units: World['allies'] | World['sentries'], size: number) {
    ctx.fillStyle = COL.ally;
    ctx.beginPath();
    for (const unit of units) if (!unit.dead && inside(unit.x, unit.y)) dot(unit, size);
    ctx.fill();
  }

  /** A target where it is, or as an arrowhead on the rim when it lies beyond the range and shows that far. */
  function drawTarget(target: Target) {
    const screenX = rx(target.x, target.y) - radius, screenY = ry(target.x, target.y) - radius, distance = Math.hypot(screenX, screenY), most = radius - target.blip;
    if (distance <= most) paintBlip(ctx, target, radius + screenX, radius + screenY);
    else if (target.far) paintPointer(ctx, target, radius + (screenX / distance) * (radius - 1), radius + (screenY / distance) * (radius - 1), Math.atan2(screenY, screenX));
  }

  /** A stretch of the rim the swarm comes from, and for an assault a faint fan toward it. */
  function drawApproach(approach: Approach, yaw: number) {
    const angle = approach.a - yaw - Math.PI / 2;
    ctx.globalAlpha = approach.alpha;
    ctx.strokeStyle = ctx.fillStyle = approach.color;
    ctx.lineWidth = approach.width;
    ctx.beginPath();
    ctx.arc(radius, radius, radius - approach.width / 2, angle - approach.spread, angle + approach.spread);
    ctx.stroke();
    if (approach.fan) {
      ctx.globalAlpha *= approach.fan;
      ctx.beginPath();
      ctx.moveTo(radius, radius);
      ctx.arc(radius, radius, radius, angle - approach.spread, angle + approach.spread);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** Ground, water, roads and buildings under the dots. */
  function drawMap(world: World) {
    layers.refresh();
    ctx.save();
    ctx.globalAlpha = RADAR_MAP.alpha;
    ctx.translate(radius, radius);
    ctx.transform(-sinYaw * scale, -cosYaw * scale, cosYaw * scale, -sinYaw * scale, 0, 0); // world offset → radar (view direction up)
    ctx.translate(layers.x0 - px, layers.y0 - py);
    ctx.scale(1 / layers.k, 1 / layers.k);
    ctx.drawImage(layers.base, 0, 0);
    ctx.drawImage(layers.things, 0, 0);
    ctx.restore();
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, sizePx, sizePx);
  }

  /** Step generator: the map layers, before the first draw. */
  function* prepare(map: GameMap) {
    layers = yield* buildMapLayers(map, { pxPerUnit: RADAR_MAP.pxPerUnit, margin: RADAR_MAP.margin });
  }

  function draw(world: World, yaw: number, targets: Target[], approaches: Approach[]) {
    const player = world.player;
    px = player.x; py = player.y; cosYaw = Math.cos(yaw); sinYaw = Math.sin(yaw);
    begin();
    ctx.save();
    ctx.beginPath();
    ctx.arc(radius, radius, radius - 1, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.clip();
    drawMap(world);
    // view cone, range rings and cross hairs
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(radius, radius);
    ctx.arc(radius, radius, radius, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6);
    ctx.fill();
    ctx.strokeStyle = radarColors.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const fraction of [1 / 3, 2 / 3]) { ctx.moveTo(radius + radius * fraction, radius); ctx.arc(radius, radius, radius * fraction, 0, Math.PI * 2); }
    ctx.moveTo(radius, 0); ctx.lineTo(radius, sizePx); ctx.moveTo(0, radius); ctx.lineTo(sizePx, radius);
    ctx.stroke();
    for (const approach of approaches) drawApproach(approach, yaw);
    if (world.frontier !== null) drawFrontier(ctx, at, world.frontier, world.arena.w);
    if (world.roof !== null) drawRoof(ctx, at, standing(world), world.arena.w);
    if (world.falls.length) drawRoof(ctx, at, coming(world).map((approach) => roofPanels[approach.panel]), world.arena.w, 'falling');
    for (const target of targets) {
      if (target.r) paintReach(ctx, target, rx(target.x, target.y), ry(target.x, target.y), target.r * scale);
      if (target.half) {
        const from = besideGate(target, -target.half), to = besideGate(target, target.half);
        paintSpan(ctx, target.color, rx(...from), ry(...from), rx(...to), ry(...to), MAPVIEW.lines.width * 0.6);
      }
    }
    // enemy telegraphs
    ctx.strokeStyle = radarColors.hazard;
    for (const hazard of world.hazards) {
      if (hazard.visualOnly || !inside(hazard.x, hazard.y, -300)) continue;
      ctx.beginPath();
      if (hazard.kind === 'line') {
        ctx.lineWidth = Math.max(1.5, (hazard.w || 20) * scale);
        ctx.moveTo(rx(hazard.x, hazard.y), ry(hazard.x, hazard.y));
        ctx.lineTo(rx(hazard.x2, hazard.y2), ry(hazard.x2, hazard.y2));
      }
      else { ctx.lineWidth = 1.2; ctx.arc(rx(hazard.x, hazard.y), ry(hazard.x, hazard.y), Math.max(2, (hazard.r || 40) * scale), 0, Math.PI * 2); }
      ctx.stroke();
    }
    enemies(world.enemies);
    friendly(world.allies, 2.2);
    friendly(world.sentries, 2.6);
    ctx.restore();
    for (const target of targets) if (target.blip) drawTarget(target);
    // player
    ctx.fillStyle = COL.ink;
    ctx.beginPath();
    ctx.moveTo(radius, radius - 6); ctx.lineTo(radius + 4.5, radius + 4.5); ctx.lineTo(radius, radius + 2); ctx.lineTo(radius - 4.5, radius + 4.5);
    ctx.fill();
    ctx.strokeStyle = radarColors.rim;
    ctx.beginPath();
    ctx.arc(radius, radius, radius - 1, 0, Math.PI * 2);
    ctx.stroke();
  }
  return { prepare, draw };
}
