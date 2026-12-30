// Scenarios for buildings, vegetation and vehicles (render/props).
import { makeSampleMap } from '../../fixtures/sample-map.js';
import { STYLES, OBSTACLE_SHAPES } from '../../../src/config/index.ts';
import { query, number, list } from '../../lib/scene.js';

const SPARE = 50, DECOR_CELL = 34;

/** ?kinds=house,shop (all without it), also decor, rubble, cache: every style, in rows with the fronts facing the camera. */
function layOut(map) {
  const all = makeSampleMap(), wanted = list('kinds'), has = (kind) => !wanted.length || wanted.includes(kind), columns = number('columns', 6);
  const [px, py] = map.anchors.player;
  map.obstacles = all.obstacles.filter((o) => has(o.kind));
  map.decor = has('decor') ? all.decor.filter((d) => d.kind !== 'crop') : [];
  map.rubble = has('rubble') ? all.rubble : [];
  map.caches = has('cache') ? all.caches : [];
  const cell = SPARE + 2 * Math.max(DECOR_CELL, ...map.obstacles.map((o) => Math.max(o.hw ?? o.r, o.hh ?? o.r)));
  map.obstacles.forEach((o, i) => Object.assign(o, { x: px + ((i % columns) - (columns - 1) / 2) * cell, y: py - 300 - Math.floor(i / columns) * cell, rot: Math.PI / 2 }));
  [...map.decor, ...map.caches, ...map.rubble].forEach((d, i) => Object.assign(d, { x: px + ((i % 12) - 5.5) * DECOR_CELL, y: py - 120 - Math.floor(i / 12) * DECOR_CELL }));
}

const CITY_KINDS = [['highrise', 55, 55, 500], ['apartment', 55, 50, 200], ['shop', 55, 40, 50], ['building', 55, 55, 140], ['house', 55, 45, 70]];
const BLOCK = 240, HP = 900;

/** A dense grid of buildings, cars, trees and lamps over the whole arena, to load the renderer. */
function buildCity(map) {
  const add = (kind, style, x, y, rot, size) => map.obstacles.push({ id: map.obstacles.length, kind, style, shape: OBSTACLE_SHAPES[kind], x, y, rot, hp: HP, maxHp: HP, base: 0, ...size });
  for (let gx = 0; gx < map.arena.w; gx += BLOCK) for (let gy = 0; gy < map.arena.h; gy += BLOCK) {
    [[60, 60], [180, 60], [60, 180], [180, 180]].forEach(([dx, dy], i) => {
      const [kind, hw, hh, height] = CITY_KINDS[(gx / BLOCK + (gy / BLOCK) * 3 + i) % CITY_KINDS.length], styles = STYLES[kind];
      add(kind, styles[(gx + gy) / BLOCK % styles.length], gx + dx, gy + dy, 0, { hw, hh, height: height * (0.8 + ((gx + gy + dx) % 7) / 20) });
    });
    for (let i = 0; i < 6; i++) add('car', STYLES.car[i % STYLES.car.length], gx + 120, gy + 20 + i * 36, Math.PI / 2, { hw: 22, hh: 11, height: 16 });
    for (let i = 0; i < 3; i++) add('tree', 'broad', gx + 230, gy + 40 + i * 70, 0, { r: 14, height: 150 });
    for (let i = 0; i < 4; i++) map.decor.push({ kind: 'lamp', x: gx + 105, y: gy + i * 60, rot: 0, scale: 1 });
  }
}

export const PROPS = {
  gallery: {
    seconds: 1,
    edit: layOut,
    /** ?hp=0.25 shows them damaged, ?fall=1 breaks them. */
    run(S) {
      const all = [...S.world.map.obstacles];
      const far = Math.max(400, ...all.map((o) => S.p.y - o.y)), height = Math.max(30, ...all.map((o) => o.height)), wide = Math.max(200, ...all.map((o) => Math.abs(o.x - S.p.x)));
      const back = Math.max(wide, height) * number('zoom', 1), { x, y } = S.p;
      for (const o of all) S.label([o.kind, o.style].filter(Boolean).join(':'), o);
      S.look([x, 60 + back * 0.45, y - 300 + back], [x, height * 0.3, y - 100 - far / 2]);
      if (query.has('hp')) S.at(0, () => all.forEach((o) => { o.hp = o.maxHp * number('hp', 1); }));
      if (query.has('fall')) all.forEach((o, i) => S.at(0.1 + 0.3 * (i / all.length), () => S.collapse(o)));
    },
  },
  city: { edit: buildCity, run: (S) => S.watch(-0.3, { eye: 500 }) },
};
