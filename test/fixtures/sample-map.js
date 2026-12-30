// A hand-built map in the shape the generator gives (docs/ARCHITECTURE.md) with every obstacle kind and style,
// every decor kind, roads, a lake, a river with a bridge, zones, rubble and caches. It does not call
// finalizeMap; pass it through terrain's finalizeMap if needed.
import { OBSTACLE_SHAPES, STYLES, DECOR_LIST, SURFACE_ID, CACHE_KINDS } from '../../src/config/world/catalog.ts';
import { STATION } from '../../src/config/missions/outskirts.ts';
import { fbm } from '../../src/core/noise.ts';
import { createRng } from '../../src/core/rng.ts';

const MARGIN = 1400, CELL = 20;

/** Size for a kind in the showcase (half sizes for boxes, radius for circles) and height. */
const SIZE = {
  floodgate: [[62, 135], 330], rock: [40, 70], cliff: [90, 240], tree: [14, 180], bush: [20, 30], boulder: [55, 90], mesa: [160, 260], icewall: [[120, 18], 90],
  house: [[60, 45], 70], barn: [[80, 55], 90], church: [[70, 110], 120], shop: [[55, 40], 50], apartment: [[110, 60], 220],
  highrise: [[80, 80], 600], building: [[90, 70], 140], ruin: [[70, 50], 60], greenhouse: [[70, 30], 40], kiosk: [[18, 14], 30],
  gasstation: [[90, 60], 55], silo: [40, 180], watertower: [36, 220], tank: [70, 90], tower: [34, 330], pylon: [16, 250],
  turbine: [14, 420], chimney: [22, 360], warehouse: [[160, 90], 120], factory: [[180, 120], 160], crane: [[30, 30], 380],
  piperack: [[140, 14], 60], wagon: [[70, 15], 45], container: [[48, 21], 50], rig: [[50, 40], 130], conveyor: [[60, 14], 40],
  coolingtower: [124, 470], transformer: [[24, 17], 44], minemouth: [[330, 110], 380], excavator: [[340, 84], 380], wreck: [[60, 30], 60], car: [[22, 11], 16], bus: [[55, 14], 34], truck: [[40, 14], 36],
  wall: [[40, 8], 30], fence: [[40, 4], 24], sandbag: [[30, 8], 14], bunker: [[50, 40], 34], watchtower: [[18, 18], 140],
  crate: [[16, 16], 20], haystack: [20, 22], billboard: [[50, 6], 90],
  pillar: [50, 240], spire: [28, 320], eggs: [28, 34], rib: [18, 300], scutes: [[30, 10], 22],
};

function grid(x0, y0, cols, rows, Arr) {
  return { x0, y0, cell: CELL, cols, rows, data: new Arr(cols * rows) };
}

/** @param {{w?: number, h?: number, biome?: string, seed?: number}} opts */
export function makeSampleMap({ w = 3000, h = 3000, biome = 'township', seed = 7 } = {}) {
  const rng = createRng(seed);
  const x0 = -MARGIN, y0 = -MARGIN, cols = Math.ceil((w + 2 * MARGIN) / CELL) + 1, rows = Math.ceil((h + 2 * MARGIN) / CELL) + 1;
  const height = grid(x0, y0, cols, rows, Float32Array), surface = grid(x0, y0, cols, rows, Uint8Array);
  const lake = { x: w * 0.78, y: h * 0.78, r: 260 };
  const riverX = w * 0.2;
  const water = [
    { kind: 'lake', level: -16, poly: Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2, r = lake.r * (0.85 + 0.3 * fbm(i, 0, 3)); return [lake.x + Math.cos(a) * r, lake.y + Math.sin(a) * r]; }) },
    { kind: 'river', level: -14, half: 90, pts: [[riverX - 60, -MARGIN], [riverX + 40, h * 0.3], [riverX, h * 0.5], [riverX - 50, h * 0.7], [riverX + 30, h + MARGIN]] },
  ];
  const roadY = h * 0.5;
  const roads = [
    { kind: 'highway', half: 60, pts: [[-MARGIN, roadY], [w * 0.5, roadY], [w + MARGIN, roadY]] },
    { kind: 'street', half: 32, pts: [[w * 0.5, h * 0.2], [w * 0.5, h * 0.8]] },
    { kind: 'street', half: 32, pts: [[w * 0.3, h * 0.3], [w * 0.7, h * 0.3]] },
    { kind: 'dirt', half: 24, pts: [[w * 0.55, h * 0.6], [w * 0.7, h * 0.75], [lake.x - lake.r - 40, lake.y]] },
    { kind: 'rail', half: 14, pts: [[-MARGIN, h * 0.12], [w + MARGIN, h * 0.16]] },
  ];
  const bridges = [{ x: riverX, y: roadY, rot: 0, len: 260, half: 66, top: 6 }];
  const distSeg = (px, py, [ax, ay], [bx, by]) => {
    const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - ax - dx * t, py - ay - dy * t);
  };
  const near = (pts, x, y) => pts.slice(1).reduce((m, p, i) => Math.min(m, distSeg(x, y, pts[i], p)), Infinity);
  for (let r = 0, i = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++, i++) {
      const x = x0 + c * CELL, y = y0 + r * CELL;
      const out = Math.max(0, -x, x - w, -y, y - h);
      let z = (fbm(x / 700, y / 700, seed) - 0.5) * 60 + Math.min(out, 900) ** 1.25 * 0.12 * (0.6 + fbm(x / 400, y / 400, seed + 3));
      let s = SURFACE_ID.grass;
      if (fbm(x / 300, y / 300, seed + 9) > 0.62) s = SURFACE_ID.dirt;
      if (x > w * 0.62 && x < w * 0.9 && y > h * 0.2 && y < h * 0.42) s = SURFACE_ID.field;
      if (x > w * 0.42 && x < w * 0.58 && y > h * 0.36 && y < h * 0.46) { s = SURFACE_ID.concrete; z = 4; }
      const dl = Math.hypot(x - lake.x, y - lake.y);
      if (dl < lake.r + 60) { s = SURFACE_ID.sand; z = Math.min(z, -6); }
      if (dl < lake.r + 20) s = SURFACE_ID.shallow;
      if (dl < lake.r - 30) { s = SURFACE_ID.water; z = -30; }
      const dr = near(water[1].pts, x, y);
      if (dr < 110) s = SURFACE_ID.mud;
      if (dr < 90) { s = dr < 60 ? SURFACE_ID.water : SURFACE_ID.shallow; z = -14 - (90 - dr) * 0.2; }
      for (const rd of roads) if (near(rd.pts, x, y) < rd.half) s = rd.kind === 'highway' || rd.kind === 'street' ? SURFACE_ID.asphalt : SURFACE_ID.gravel;
      if (Math.abs(x - riverX) < bridges[0].len / 2 && Math.abs(y - roadY) < bridges[0].half) { s = SURFACE_ID.bridge; z = Math.max(z, 6); }
      if (out > 300) s = z > 260 ? SURFACE_ID.snow : SURFACE_ID.rock;
      height.data[i] = z;
      surface.data[i] = s;
    }
  }

  // showcase: every obstacle kind, one row per kind, one item per style, in the north half; a town block in the south-east
  const obstacles = [];
  let id = 0;
  const add = (kind, x, y, rot, style) => {
    const shape = OBSTACLE_SHAPES[kind], [sz, height2] = SIZE[kind];
    const o = { id: id++, kind, shape, x, y, rot, height: height2, blocksShots: !['fence', 'pylon', 'conveyor', 'bush'].includes(kind),
      hp: 800, maxHp: 800, style, base: 0 };
    if (shape === 'circle') o.r = sz; else { o.hw = sz[0]; o.hh = sz[1]; }
    if (kind === 'tank' || kind === 'car') o.explosive = true;
    if (kind === 'apartment' || kind === 'highrise' || kind === 'house') o.floors = Math.max(1, Math.round(height2 / 34));
    if (['rock', 'cliff', 'mesa', 'minemouth', 'excavator', 'tower', 'bunker'].includes(kind)) o.hp = o.maxHp = Infinity;
    obstacles.push(o);
  };
  const kinds = Object.keys(OBSTACLE_SHAPES).filter((k) => !['minemouth', 'excavator', 'crag', 'dam', 'coolingtower', 'transformer'].includes(k));
  kinds.forEach((kind, n) => {
    const styles = STYLES[kind] || [undefined];
    const col = n % 6, row = Math.floor(n / 6);
    const bx = w * 0.32 + col * 380, by = h * 0.2 + row * 260 - 600;
    styles.forEach((st, k) => add(kind, bx + k * 70, by + (k % 2) * 30, rng.range(-0.3, 0.3), st));
  });
  add('minemouth', w * 0.5, 40, 0, undefined);
  add('coolingtower', w * 0.93, h * 0.62, 0, undefined);
  add('transformer', w * 0.93, h * 0.55, 0, undefined);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) add(rng.pick(['house', 'shop', 'apartment']), w * 0.6 + i * 170, h * 0.55 + j * 150, 0, undefined);

  const decor = DECOR_LIST.map((kind, n) => ({ kind, x: w * 0.3 + (n % 8) * 60, y: h * 0.62 + Math.floor(n / 8) * 60, rot: n * 0.7, scale: 1,
    ...(kind === 'canopy' ? { len: STATION.canopies.len } : {}), ...(kind === 'cable' || kind === 'powerpole' ? { len: 120 } : {}), ...(STYLES[kind] ? { style: STYLES[kind][n % STYLES[kind].length] } : {}) }));
  for (let i = 0; i < 80; i++) decor.push({ kind: 'crop', style: 'wheat', x: rng.range(w * 0.63, w * 0.89), y: rng.range(h * 0.21, h * 0.41), rot: 0, scale: 1 });

  return {
    seed, biome, name: '견본 지대', arena: { w, h },
    weather: { kind: 'rain', intensity: 0.6, wind: [18, 6] }, time: 'night',
    height, surface, water, roads, bridges,
    zones: [
      { kind: 'town', name: '갈대목', x: w * 0.7, y: h * 0.62, r: 400 },
      { kind: 'lake', name: '잿물 호수', x: lake.x, y: lake.y, r: lake.r },
      { kind: 'field', name: '보리밭', x: w * 0.76, y: h * 0.31, r: 300 },
      { kind: 'river', name: '흐린 강', x: riverX, y: h * 0.5, r: 300 },
    ],
    obstacles, decor,
    rubble: [{ kind: 'house', style: 'brick', x: w * 0.4, y: h * 0.7, rot: 0.3, hw: 60, hh: 45, height: 70 }],
    caches: CACHE_KINDS.map((kind, n) => ({ id: n, kind, x: w * 0.4 + n * 80, y: h * 0.75, taken: false })),
    anchors: { player: [w * 0.5, h * 0.55], allies: [[w * 0.47, h * 0.53], [w * 0.53, h * 0.53]], bases: [], road: { y: roadY, x0: 0, x1: w } },
    rev: 0,
  };
}
