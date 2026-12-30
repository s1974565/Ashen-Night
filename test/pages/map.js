// Dev page: a generated map from above (test/dev-map.mjs): hill-shaded surfaces, roads, bridges, obstacles coloured by kind,
// decor dots, zones, anchors and caches. Query: place (night 1..7, defence, breach or free-play options), seed, full=1 (with the land around the
// arena), fails=1 (what the generator could not place, and why).
import { buildMap, skirmishRecipe, skirmishArena } from '../../src/sim/worldgen/index.ts';
import { createRng } from '../../src/core/rng.ts';
import { BASES, MISSIONS, NIGHT_RECIPES, SURFACE } from '../../src/config/index.ts';
import { query, number, freePlay } from '../lib/scene.js';

const NIGHT_SEED = 7919; // times the night: what sim/world.ts uses without a campaign seed
const FREE_SEED = 11, MARGIN = 260, HEADER = 90, CONTOUR = 40;

const GROUND = { ash: [92, 90, 88], grass: [70, 104, 56], dirt: [120, 98, 70], field: [150, 140, 70], asphalt: [44, 44, 48], concrete: [150, 150, 146],
  sand: [190, 170, 120], rock: [110, 100, 96], snow: [228, 232, 240], mud: [86, 70, 52], gravel: [130, 126, 118], shallow: [70, 120, 150],
  water: [36, 70, 120], ice: [170, 210, 230], bridge: [160, 120, 80] };
const ROADS = { rail: ['#d8d0c0', 2, [6, 4]], highway: ['#ffd860aa', 1, [10, 8]], street: ['#ffffff44', 1, []], dirt: ['#e0c09055', 1, []] };
const DECOR = { lamp: '#ffe070', crop: '#c8d060', grass: '#6a9a50', flowers: '#ff80c0', neon: '#ff40ff', reeds: '#a0c080', skeleton: '#ffffff', powerpole: '#a07040' };
const OBSTACLES = Object.fromEntries(Object.entries({
  '#2f6a2a': 'tree bush eggs', '#8a807a': 'rock cliff boulder mesa icewall minemouth pillar spire rib', '#d08850': 'house barn greenhouse kiosk', '#c07858': 'apartment', '#e0a060': 'shop',
  '#f0e0b0': 'church', '#b08870': 'building', '#9aa8e0': 'highrise', '#b0b0d0': 'tower pylon turbine chimney crane coolingtower', '#7090a0': 'silo watertower piperack wagon container rig conveyor excavator transformer',
  '#5a7d90': 'factory', '#6a8898': 'warehouse', '#a0c0d0': 'tank', '#c8c060': 'wall fence sandbag bunker watchtower crate haystack billboard scutes', '#e04848': 'car bus truck gasstation', '#704030': 'wreck ruin',
}).flatMap(([color, kinds]) => kinds.split(' ').map((kind) => [kind, color])));

/** A mission that brings its own recipe: the nights and modes with lines of gates. */
function makeLines(mission) {
  const { recipe, arena: [w, h] } = mission;
  return buildMap({ ...recipe, debug: true }, createRng(number('seed', NIGHT_SEED)), { w, h }, mission);
}

function make(place) {
  if (MISSIONS[place]?.recipe) return makeLines(MISSIONS[place]);
  const night = +place || 0, rng = createRng(number('seed', night ? night * NIGHT_SEED : FREE_SEED)), options = night ? null : freePlay(place);
  const recipe = night ? NIGHT_RECIPES[night] : skirmishRecipe(options, rng), [w, h] = night ? MISSIONS[night].arena : skirmishArena(options.size);
  return buildMap({ ...recipe, debug: true }, rng, { w, h }, MISSIONS[night || 'skirmish']);
}

const canvas = document.getElementById('c'), c = canvas.getContext('2d');
canvas.width = innerWidth;
canvas.height = innerHeight;
let scale = 1, left = 0, top = 0;
const at = (x, y) => [(x - left) * scale, (y - top) * scale + HEADER];

/** Everything inside [x0, y0, x1, y1] fits under the header. */
function fit(x0, y0, x1, y1) {
  [left, top] = [x0, y0];
  scale = Math.min(canvas.width / (x1 - x0), (canvas.height - HEADER) / (y1 - y0));
}

function text(words, x, y, font = '15px', color = '#fff') {
  c.font = `${font} sans-serif`;
  c.fillStyle = color;
  c.fillText(words, x, y);
}

function dot([x, y], color, r, name) {
  const [px, py] = at(x, y);
  c.beginPath();
  c.arc(px, py, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  if (name) text(name, px + r + 2, py + 4, 'bold 12px');
}

function stroke(points, color, width, dash = []) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(...at(x, y));
  c.strokeStyle = color;
  c.lineWidth = width;
  c.setLineDash(dash);
  c.stroke();
  c.setLineDash([]);
}

/** Runs draw() with the origin at (x, y), turned by rot, in map units. */
function turned(x, y, rot, draw) {
  c.save();
  c.translate(...at(x, y));
  c.rotate(rot);
  c.scale(scale, scale);
  draw();
  c.restore();
}

function drawGround({ height: g, surface }) {
  const image = new ImageData(g.cols, g.rows), h = g.data, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  for (let i = 0; i < h.length; i++) {
    const right = h[i + 1] ?? h[i], below = h[i + g.cols] ?? h[i];
    const slope = right - (h[i - 1] ?? h[i]) + below - (h[i - g.cols] ?? h[i]);
    const onContour = [right, below].some((v) => Math.floor(v / CONTOUR) !== Math.floor(h[i] / CONTOUR));
    const light = clamp(1 - slope * 0.02, 0.35, 1.5) * (1 + clamp(h[i] / 900, -0.25, 0.35)) * (onContour ? 0.82 : 1);
    image.data.set([...GROUND[SURFACE[surface.data[i]]].map((v) => v * light), 255], i * 4);
  }
  const small = new OffscreenCanvas(g.cols, g.rows);
  small.getContext('2d').putImageData(image, 0, 0);
  c.drawImage(small, ...at(g.x0 - g.cell / 2, g.y0 - g.cell / 2), g.cols * g.cell * scale, g.rows * g.cell * scale);
}

function drawRoads({ roads, bridges }) {
  for (const { kind, pts } of roads) stroke(pts, ...ROADS[kind]);
  for (const { x, y, rot, len, half } of bridges) turned(x, y, rot, () => {
    c.strokeStyle = '#ffb040';
    c.lineWidth = 2 / scale;
    c.strokeRect(-len / 2, -half, len, 2 * half);
  });
}

function drawObstacles({ obstacles }) {
  for (const { kind, shape, x, y, r, hw, hh, rot = 0, height, explosive } of obstacles) turned(x, y, rot, () => {
    c.fillStyle = OBSTACLES[kind] || '#f0f';
    c.strokeStyle = explosive ? '#ff3030' : '#00000088';
    c.lineWidth = (explosive ? 1.5 : 0.6) / scale;
    c.globalAlpha = kind === 'tree' ? 0.55 : 1; // trees show their crown
    c.beginPath();
    if (shape === 'circle') c.arc(0, 0, kind === 'tree' ? Math.max(r * 3.2, height * 0.22) : Math.max(r, 1 / scale), 0, Math.PI * 2);
    else c.rect(-hw, -hh, 2 * hw, 2 * hh);
    c.fill();
    c.stroke();
  });
}

function drawDecor({ decor }) {
  for (const { kind, x, y, rot, len } of decor) {
    if (kind === 'cable') continue;
    const color = DECOR[kind] || '#d0d0d0', dx = (Math.cos(rot) * len) / 2, dy = (Math.sin(rot) * len) / 2;
    if (len) stroke([[x - dx, y - dy], [x + dx, y + dy]], color, 1.2);
    else dot([x, y], color, kind === 'grass' ? 0.8 : 1.4);
  }
}

const circle = (x, y, r) => Array.from({ length: 65 }, (_, i) => [x + Math.cos((i / 32) * Math.PI) * r, y + Math.sin((i / 32) * Math.PI) * r]);

function drawPlan({ arena, zones, caches, anchors: A }) {
  if (A.road) stroke([[A.road.x0, A.road.y], [A.road.x1, A.road.y]], '#00ffff55', 240 * scale);
  dot(A.player, '#00e0ff', 7, 'P');
  for (const p of A.allies) dot(p, '#4080ff', 4);
  for (const [kind, p] of Object.entries(A.structures || {})) dot(p, '#40ff80', 8, kind);
  for (const p of A.nests || []) dot(p, '#ff3020', 9, 'nest');
  for (const [x, y] of A.bases) {
    stroke(circle(x, y, BASES.r), '#ff6020', 3);
    dot([x, y], '#ff6020', 7, 'base');
  }
  if (A.bossSpawn) dot(A.bossSpawn, '#ff00ff', 10, 'boss');
  for (const { x, y, kind } of caches) dot([x, y], '#ffd000', 5, kind[0]);
  stroke([[0, 0], [arena.w, 0], [arena.w, arena.h], [0, arena.h], [0, 0]], '#ffffffaa', 2);
  for (const { x, y, r, name, kind } of zones) {
    const [px, py] = at(x, y);
    stroke(circle(x, y, r), '#ffffff40', 1, [4, 4]);
    text(`${name} (${kind})`, px - 40, py, 'bold 15px');
  }
}

function drawFails(fails) {
  for (const [x, y, kind, why] of fails) dot([x, y], '#ff00ff', 3, `${kind} ${why}`);
}

const place = query.get('place'), started = performance.now(), map = make(place), ms = Math.round(performance.now() - started);
const { height: g, arena, debug } = map, fails = debug?.why._fails || [];
c.fillStyle = '#111';
c.fillRect(0, 0, canvas.width, canvas.height);
if (query.has('full')) fit(g.x0, g.y0, g.x0 + g.cols * g.cell, g.y0 + g.rows * g.cell);
else fit(-MARGIN, -MARGIN, arena.w + MARGIN, arena.h + MARGIN);
for (const draw of [drawGround, drawRoads, drawObstacles, drawDecor, drawPlan]) draw(map);
if (query.has('fails')) drawFails(fails);
c.fillStyle = '#000';
c.fillRect(0, 0, canvas.width, HEADER - 2);
const counts = Object.fromEntries(['obstacles', 'decor', 'roads', 'bridges', 'water', 'caches'].map((things) => [things, map[things].length]));
text(`${map.name} · ${map.biome} · ${map.weather.kind} ${map.weather.intensity} · ${map.time} · ${arena.w}x${arena.h}`, 12, 30, 'bold 22px');
text(`built in ${ms} ms · ${Object.entries(counts).map((x) => x.join(' ')).join(' · ')} · removed by the repair ${debug?.removed ?? 0}`, 12, 58);
text(`zones: ${map.zones.map((z) => z.name).join(', ')}`, 12, 80);
window.__info = { ms, ...counts, fails: fails.length };
