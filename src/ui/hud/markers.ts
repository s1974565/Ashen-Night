// Targets (targets.ts) as labels standing in the world, with arrows at the edge of the screen while they are out of view.
// Which of them have their words is labels.ts; those fade in and out.
import { HUD } from '../../config/index.ts';
import { LABEL_UI } from '../../config/presentation/ui.ts';
import { clamp, dist, dist2 } from '../../core/math.ts';
import { h } from '../dom.ts';
import { strikeIcon } from '../icons.ts';
import { pickLabels } from './labels.ts';
import { RAD2DEG, metres, relAngle } from './util.ts';
import type { World } from '../../sim/types.ts';
import type { Target } from './targets.ts';
import type { LabelSpot } from './labels.ts';
import type { Project } from '../hud.ts';
import type { ProjectedPoint } from '../../render/types.ts';

interface MarkerSpot extends LabelSpot { key: object; rot: number }
type Marker = Partial<Record<typeof LOOKS[number], boolean>> & {
  el: HTMLElement; label: HTMLElement; distance: HTMLElement; arrow: HTMLElement; glyph: HTMLElement; health: HTMLElement;
  icon: Target['icon']; bar: number | null; text: string; distanceLabel: string; color: string; off: boolean | null;
  bare: boolean; seen: number; shown: boolean; at: string; rot: string;
};

/** Looks of a target that are classes of its label: a threat, larger, on the player's side, with a dot while it is not read, about to go. */
const LOOKS = ['urgent', 'strong', 'quiet', 'dot', 'low', 'ring'] as const;

export function createMarkers(layer: HTMLElement) {
  const pool: Marker[] = [], spots: MarkerSpot[] = [], seenNow: MarkerSpot[] = []; // spots: the same objects frame after frame, seenNow: those of this frame
  const projection: Partial<ProjectedPoint> = {};
  const arrows: MarkerSpot[] = [];
  const read = new WeakMap<object, number>(); // whose label → how plainly it is seen
  let used = 0, at = 0;

  function el(index: number) {
    if (pool[index]) return pool[index];
    const label = h('span', { class: 'lb' }), distance = h('span', { class: 'ds' });
    const arrow = h('i', { class: 'ar' }), glyph = h('span', { class: 'gl' }), health = h('i');
    const el = h('div', { class: 'mk' }, h('b', { class: 'ic' }), glyph, arrow,
      h('div', { class: 'tx' }, label, h('div', { class: 'hb' }, health), distance));
    const marker: Marker = {
      el, label, distance, arrow, glyph, health, icon: null, bar: null, text: '', distanceLabel: '', color: '',
      off: null, bare: false, seen: -1, shown: true, at: '', rot: '',
    };
    layer.append(el);
    return (pool[index] = marker);
  }

  /** Where a target stands on the screen, or on its edge while it is out of view and has an arrow; null: not to be seen at all. */
  function placed(target: Target, index: number, world: World, yaw: number, project: Project, viewWidth: number, viewHeight: number) {
    const player = world.player, distance = dist(player.x, player.y, target.x, target.y);
    if (distance < HUD.marker.minDist && target.edge && !target.urgent) return null;
    if (target.quiet && !target.dot && distance > LABEL_UI.aimed) return null;
    const { side, top, bottom } = HUD.marker, cx = viewWidth / 2, cy = viewHeight / 2, point = project(target.x, target.y, target.hgt, projection);
    const off = !(point.visible && point.x > side && point.x < viewWidth - side && point.y > top && point.y < viewHeight - bottom);
    if (off && !target.edge) return null;
    const spot = (spots[index] ??= {
      t: target, key: target, d: distance, x: point.x, y: point.y, foot: point.y, rot: 0, off,
      seen: false, under: false, read: false, box: { x0: 0, y0: 0, x1: 0, y1: 0 },
    });
    spot.t = target;
    spot.d = distance;
    spot.off = off;
    spot.x = point.x;
    spot.y = spot.foot = point.y;
    spot.rot = 0;
    spot.key = target.of ?? target;
    spot.seen = (read.get(spot.key) ?? 0) > 0;
    if (off) {
      const angle = point.visible ? Math.atan2(point.x - cx, cy - point.y) : relAngle(yaw, player.x, player.y, target.x, target.y), sx = Math.sin(angle), sy = -Math.cos(angle);
      const edgeScale = Math.min((cx - side) / Math.max(1e-3, Math.abs(sx)), (sy > 0 ? viewHeight - bottom - cy : cy - top) / Math.max(1e-3, Math.abs(sy)));
      spot.x = cx + sx * edgeScale;
      spot.y = cy + sy * edgeScale;
      spot.rot = angle * RAD2DEG;
    } else if (target.quiet) spot.foot = project(target.x, target.y, target.foot, projection).y;
    return spot;
  }

  /** How plainly the words of a spot are to be seen, 0..1: they come and go within a moment. */
  function fade(spot: MarkerSpot, step: number) {
    const was = read.get(spot.key) ?? 0, now = clamp(was + (spot.read ? step : -step), 0, 1);
    if (now !== was) read.set(spot.key, now);
    return now;
  }

  function draw(marker: Marker, { t: target, d: distance, x: pointX, y: pointY, off, rot }: MarkerSpot, seen: number, arrowOnly = false) {
    if (marker.off !== off) { marker.off = off; marker.el.classList.toggle('off', off); }
    if (marker.color !== target.color) { marker.color = target.color; marker.el.style.setProperty('--c', target.color); }
    for (const look of LOOKS) if (marker[look] !== target[look]) { marker[look] = target[look]; marker.el.classList.toggle(look, target[look]); }
    if (marker.icon !== target.icon) { marker.icon = target.icon; marker.el.classList.toggle('glyph', !!target.icon); marker.glyph.innerHTML = target.icon ? strikeIcon(target.icon) : ''; }
    const label = arrowOnly ? '' : target.label;
    if (marker.text !== label) { marker.text = label; marker.label.textContent = label; }
    const bar = target.bar === null ? null : Math.round(target.bar * 100), bare = !label && bar === null;
    if (marker.bare !== bare) { marker.bare = bare; marker.el.classList.toggle('bare', bare); }
    if (marker.bar !== bar) { marker.bar = bar; marker.el.classList.toggle('barred', bar !== null); marker.health.style.width = `${bar ?? 0}%`; }
    const distanceText = label && !target.quiet && !target.noDistance ? `${metres(distance)}m` : '';
    if (marker.distanceLabel !== distanceText) { marker.distanceLabel = distanceText; marker.distance.textContent = distanceText; }
    if (marker.seen !== seen) { marker.seen = seen; marker.el.style.setProperty('--s', seen.toFixed(2)); }
    const at = `translate(${pointX.toFixed(1)}px,${pointY.toFixed(1)}px)`;
    if (marker.at !== at) marker.el.style.transform = marker.at = at;
    const turn = off ? `rotate(${rot.toFixed(1)}deg)` : marker.rot;
    if (marker.rot !== turn) marker.arrow.style.transform = marker.rot = turn;
    show(marker, true);
  }

  function update(world: World, yaw: number, project: Project, viewWidth: number, viewHeight: number, targets: Target[]) {
    const step = Math.max(0, world.time - at) * LABEL_UI.fade;
    let visibleCount = 0, placedCount = 0, nearest: MarkerSpot | undefined;
    at = world.time;
    seenNow.length = 0;
    arrows.length = 0;
    for (const target of targets) {
      const spot = target.marker && placed(target, placedCount, world, yaw, project, viewWidth, viewHeight);
      if (!spot) continue;
      placedCount++;
      // Keep names in view and on the map. At the edge one arrow leads to the closest switch.
      if (spot.off && world.positions?.length && !target.urgent) {
        if (target.kind === 'side') {
          if (!nearest || spot.d < nearest.d) nearest = spot;
          continue;
        }
        if (target.kind === 'prey' && spot.y >= viewHeight - LABEL_UI.canyon.bottom) {
          arrows.push(spot);
          continue;
        }
      }
      seenNow.push(spot);
    }
    pickLabels(seenNow, viewWidth, viewHeight);
    for (const spot of seenNow) {
      const seen = fade(spot, step);
      if (seen > 0 || !spot.t.quiet || spot.t.dot) draw(el(visibleCount++), spot, seen);
    }
    if (nearest) arrows.unshift(nearest);
    // Nests on the same bearing share a pointer. Leave the switch and urgent warnings clear.
    const { bottom, gap } = LABEL_UI.canyon;
    for (const arrow of arrows) {
      arrow.y = Math.min(arrow.y, viewHeight - bottom);
      if (seenNow.some(other => (other.off || other.t.urgent) && dist2(arrow.x, arrow.y, other.x, other.y) < gap * gap)) continue;
      seenNow.push(arrow);
      draw(el(visibleCount++), arrow, 0, true);
    }
    for (let index = visibleCount; index < used; index++) show(pool[index], false);
    used = visibleCount;
  }

  function show(marker: Marker, on: boolean) {
    if (marker.shown === on) return;
    marker.shown = on;
    marker.el.style.display = on ? '' : 'none';
  }

  return { update };
}
