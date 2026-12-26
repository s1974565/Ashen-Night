// Top-down picture of a map with its legend, and chips naming the place.
import { DEFENCE } from '../../config/defence.js';
import { LOADING } from '../../config/loading.js';
import { MAPVIEW, SKIRMISH_UI } from '../../config/ui.js';
import { runSliced } from '../../core/tasks.js';
import { dprCanvas, h } from '../dom.js';
import { createBaseGuide } from '../baseguide.js';
import { buildMapLayers, drawAnchors, drawZoneLabels, wallsOf } from '../mapview.js';
import { optionLabel } from '../skirmish.js';

const { colors, anchors: looks, preview: look } = MAPVIEW;
const DRAWING = '지도를 그리는 중…';

const legendItem = (color, text, ring) => h('span', {}, h('i', { style: ring ? `border:1.5px solid ${color}` : `background:${color}` }), text);

/** What a pass has: its gates, and where the player's side holds them what they guard and where the swarm comes down. */
const passLegend = ({ hostile, look: { now } }) => (hostile ? [legendItem(now, '막으로 닫힌 관문')]
  : [legendItem(now, '관문'), legendItem(looks.structure.color, DEFENCE.core.name), legendItem(looks.way.color, '무리가 오는 길')]);

/** The usual kinds plus the objectives this map has; the bases have rows of their own (baseguide.js). */
const legendOf = ({ anchors }, walls) => [
  ...(walls ? [] : [legendItem(colors.home, '집·가게'), legendItem(colors.block, '아파트·빌딩'), legendItem(colors.industry, '공장·창고'),
    legendItem(MAPVIEW.explosive, '폭발물', true), legendItem(MAPVIEW.water.lake, '물')]), // the pass has none of these
  legendItem(colors.tree, '나무'), legendItem(looks.player.color, '출발'),
  anchors.structures || anchors.structure ? legendItem(looks.structure.color, '지킬 곳') : '',
  anchors.nests ? legendItem(looks.nest.color, '둥지') : '',
  ...(walls ? passLegend(walls) : []),
  anchors.bossSpawn && !walls ? legendItem(looks.boss.color, '거상') : ''];

/** Creates a square preview of `size` CSS px: {el, draw(map), setBusy(on), setError(text)}. */
export function createMapPreview(size) {
  const cv = h('canvas', { class: 'map-cv' });
  const { ctx, dpr, begin } = dprCanvas(cv, size, size);
  const busy = h('div', { class: 'map-busy hidden' }, DRAWING);
  const legend = h('div', { class: 'map-legend' }), guide = h('div');
  const el = h('div', { class: 'map-prev', style: `width:${size}px` }, h('div', { class: 'map-frame' }, cv, busy), legend, guide);
  let drawing = 0;

  function setBusy(on, text = DRAWING) {
    busy.textContent = text;
    busy.classList.toggle('hidden', !on);
  }

  /** Draws in slices behind the menu. Resolves true once the picture is up, false when a newer draw or leaving the screen stopped it. */
  async function draw(map) {
    const job = ++drawing, side = Math.max(map.arena.w, map.arena.h), margin = SKIRMISH_UI.previewMargin * side;
    setBusy(true);
    const layers = await runSliced(buildMapLayers(map, { pxPerUnit: (size * dpr) / (side + 2 * margin), margin, shadows: true }),
      { budget: LOADING.idleBudget, cancelled: () => job !== drawing || !el.isConnected });
    if (layers) paint(map, layers);
    return !!layers;
  }

  function paint(map, layers) {
    const ox = (cv.width - layers.W) / 2, oy = (cv.height - layers.H) / 2;
    const at = (x, y) => [(ox + layers.toX(x)) / dpr, (oy + layers.toY(y)) / dpr];
    const [left, top] = at(0, 0), [right, bottom] = at(map.arena.w, map.arena.h), start = map.anchors?.player;
    begin();
    ctx.fillStyle = look.background;
    ctx.fillRect(0, 0, size, size);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layers.base, ox, oy);
    ctx.drawImage(layers.things, ox, oy);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.setLineDash(look.edgeDash);
    ctx.strokeStyle = look.edge;
    ctx.lineWidth = 1;
    ctx.strokeRect(left, top, right - left, bottom - top);
    ctx.setLineDash([]);
    drawZoneLabels(ctx, map.zones, at, { avoid: start && at(start[0], start[1]) });
    drawAnchors(ctx, map, at);
    legend.replaceChildren(...legendOf(map, wallsOf(map)));
    guide.replaceChildren(createBaseGuide(map));
    setBusy(false);
  }

  return { el, draw, setBusy, setError: (text) => setBusy(true, text) };
}

/** Chips naming a map's biome, weather and time of day. */
export function placeTags(map) {
  const chip = (text) => h('span', { class: 'pill' }, text);
  return h('div', { class: 'place-tags' },
    chip(optionLabel('biome', map.biome)),
    map.weather ? chip(optionLabel('weather', map.weather.kind)) : null,
    map.time ? chip(optionLabel('time', map.time)) : null);
}
