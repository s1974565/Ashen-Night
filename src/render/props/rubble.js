// Rubble piles left by destroyed obstacles (map.rubble): a mound in the ruin's own materials with slabs, wall stubs,
// rebar and planks; toppled tall things leave a debris trail along their fall; vehicles leave burnt scraps.
import { clamp } from '../../core/math.js';
import { hiveRubble } from './hive.js';
import { fallenWall } from './fallenwall.js';
import { plantRubble } from './works.js';
import { pick, range, chance } from './parts.js';

const LOOK = {
  brick: { wall: 'brickWin', chunk: 0xa05a44, mound: 0x7a5a4a },
  concrete: { wall: 'panelWin', chunk: 0x9a968c, mound: 0x6a6660 },
  plaster: { wall: 'plasterWin', chunk: 0xc8bca8, mound: 0x7a7266 },
  stone: { wall: 'stoneWin', chunk: 0x8a8478, mound: 0x6a665e },
  wood: { wall: 'plank', chunk: 0x6b5038, mound: 0x5a4a3a },
  metal: { wall: 'corrugated', chunk: 0x7a8288, mound: 0x55504a },
};
const KIND_LOOK = {
  house: 'plaster', barn: 'wood', church: 'stone', shop: 'brick', apartment: 'concrete', highrise: 'concrete', building: 'concrete',
  ruin: 'brick', greenhouse: 'metal', kiosk: 'plaster', gasstation: 'metal', warehouse: 'metal', factory: 'metal', bunker: 'concrete',
  watchtower: 'wood', wall: 'concrete', silo: 'metal', watertower: 'metal', tank: 'metal', pylon: 'metal', turbine: 'metal',
  chimney: 'brick', crane: 'metal', piperack: 'metal', wagon: 'metal', container: 'metal', rig: 'metal', conveyor: 'metal',
  sandbag: 'wood', crate: 'wood', billboard: 'metal', haystack: 'wood', fence: 'wood',
};
const STYLE_LOOK = { brick: 'brick', timber: 'wood', prefab: 'metal', farmhouse: 'wood', stone: 'stone', wood: 'wood', concrete: 'concrete',
  panel: 'concrete', balcony: 'concrete', glass: 'concrete', red: 'wood', metal: 'metal', hangar: 'metal' };

/** What the swarm grew breaks into plates. */
const GROWN = new Set(['pillar', 'spire', 'eggs', 'rib', 'scutes']);

/** Draw one rubble entry in the builder's frame (origin = rubble centre on the ground, +X = its rot). breach: of a wall of Reedwater, what lies there (map.breaches), base: the height of the origin. */
export function rubbleModel(b, e, info, breach) {
  const W = e.hw ?? e.r ?? 20, D = e.hh ?? e.r ?? 20, h = Math.max(3, e.height ?? 12);
  if (e.kind === 'tree' || e.kind === 'bush') return twigs(b, W, e.kind === 'tree');
  if (e.kind === 'car' || e.kind === 'bus' || e.kind === 'truck' || e.kind === 'wreck') return scraps(b, W, D);
  if (breach) return fallenWall(b, W, e, breach);
  if (['plant', 'plantgate', 'inner', 'rigcrane'].includes(e.style)) return plantRubble(b, Math.max(W, D));
  if (e.kind === 'fence' || e.kind === 'sandbag') return brokenLine(b, W, D, h, e.kind);
  if (info?.rec.style === 'chitin' || GROWN.has(e.kind)) return hiveRubble(b, e.kind, W, D, h, info && { a: info.dir - (e.rot || 0), len: info.len });
  const look = LOOK[STYLE_LOOK[e.style] ?? KIND_LOOK[e.kind] ?? 'concrete'];
  if (info && (e.kind === 'watertower' || e.kind === 'pylon' || e.kind === 'turbine' || e.kind === 'chimney' || e.kind === 'crane' || e.kind === 'silo')) {
    trail(b, e, info, look);
  }
  pile(b, W, D, h, look);
}

/** Mound with slabs, wall stubs (with their windows), rebar and planks. */
function pile(b, W, D, h, look) {
  b.add('rubble', pick(b, b.rocks), 0, h * 0.25, 0, W * 1.7, h * 1.2, D * 1.7, { ry: range(b, 0, 6.3), tint: look.mound });
  const n = clamp(Math.round((W * D) / 260), 6, 34);
  for (let i = 0; i < n; i++) {
    const x = range(b, -0.85, 0.85) * W, z = range(b, -0.85, 0.85) * D, s = range(b, 6, 18) * clamp(h / 30, 0.6, 1.8);
    const edge = 1 - Math.max(Math.abs(x / W), Math.abs(z / D));
    const y = h * 0.45 * edge;
    const r = b.rand();
    if (r < 0.45) {
      b.add('rubble', pick(b, b.chips), x, y + s * 0.1, z, s * 1.4, s * 0.7, s * 1.2, { ry: range(b, 0, 6.3), tint: chance(b, 0.3) ? 0x2a2622 : look.chunk });
    } else if (r < 0.7) {
      b.box('concrete', x, y - 2, z, s * 1.8, 2.5, s * 1.2,
        { rx: range(b, -0.6, 0.6), rz: range(b, -0.6, 0.6), ry: range(b, 0, 3), tint: look.chunk, pat: 'plain' });
    } else if (r < 0.85) {
      b.beam('rust', x, y, z, x + range(b, -8, 8), y + range(b, 6, 16), z + range(b, -8, 8), 0.8, { cast: false });
    } else {
      b.box('timber', x, y, z, s * 2, 1.6, 2.2, { ry: range(b, 0, 3), rz: range(b, -0.4, 0.4), tint: 0x5a4030, cast: false });
    }
  }
  // a few standing wall stubs keep the outline readable (and show what the building was)
  const stubs = clamp(Math.round(W / 30), 1, 4);
  for (let i = 0; i < stubs; i++) {
    const side = Math.floor(b.rand() * 4), t = range(b, -0.7, 0.7), sh = h * range(b, 0.9, 2.2);
    const alongX = side < 2, x = alongX ? t * W : (side === 2 ? 1 : -1) * W * 0.85, z = alongX ? (side === 0 ? 1 : -1) * D * 0.85 : t * D;
    const len = range(b, 0.25, 0.5) * (alongX ? W : D) * 2;
    b.box(look.wall, x, -2, z, alongX ? len : 4, sh, alongX ? 4 : len,
      { tint: look.chunk, rz: alongX ? range(b, -0.12, 0.12) : 0, rx: alongX ? 0 : range(b, -0.12, 0.12) });
    b.box('charred', x, sh - 2, z, alongX ? len * 0.9 : 4.4, 1.4, alongX ? 4.4 : len * 0.9, { cast: false });
  }
}

/** Long debris trail where a tall thing fell (local frame: fall direction relative to the rubble rot). */
function trail(b, e, info, look) {
  const a = info.dir - (e.rot || 0), cx = Math.cos(a), cz = Math.sin(a), len = info.len ?? 100;
  for (let t = 0.2; t < 0.95; t += 0.11) {
    const s = range(b, 6, 14), x = cx * len * t + range(b, -6, 6), z = cz * len * t + range(b, -6, 6);
    if (chance(b, 0.5)) b.add('rubble', pick(b, b.chips), x, s * 0.15, z, s * 1.6, s * 0.6, s * 1.3, { ry: range(b, 0, 6.3), tint: look.chunk });
    else b.beam('rust', x - cz * 6, 1, z + cx * 6, x + cz * 6, range(b, 2, 6), z - cx * 6, 1.4, { cast: false });
  }
}

/** Broken branches and scattered leaves. */
function twigs(b, W, tree) {
  for (let i = 0; i < (tree ? 5 : 3); i++) {
    const a = range(b, 0, 6.3), l = range(b, 6, 16);
    b.beam('bark', Math.cos(a) * W * 0.4, 1, Math.sin(a) * W * 0.4, Math.cos(a) * (W * 0.4 + l), range(b, 1, 4),
      Math.sin(a) * (W * 0.4 + l), 1.2, { cast: false });
  }
  b.add('dry', pick(b, b.U.blobs), 0, 1, 0, W * 1.6, 3, W * 1.4, { cast: false });
}

/** Burnt scraps around a burnt-out vehicle. */
function scraps(b, W, D) {
  for (let i = 0; i < 5; i++) {
    const a = range(b, 0, 6.3), r = range(b, 1.1, 1.8);
    b.box('charred', Math.cos(a) * W * r, 0, Math.sin(a) * D * r, range(b, 3, 7), 1, range(b, 2, 5), { ry: a, rz: range(b, -0.3, 0.3), cast: false });
  }
  b.add('rubber', b.U.torus, W * 1.3, 2, D * 0.8, 7, 7, 7, { rx: 1.4, cast: false });
}

/** Broken fence posts / burst sandbags along a line. */
function brokenLine(b, W, D, h, kind) {
  const long = W >= D, L = long ? W : D;
  for (let t = -L; t < L; t += range(b, 8, 18)) {
    const x = long ? t : range(b, -3, 3), z = long ? range(b, -3, 3) : t;
    if (kind === 'sandbag') b.box('sandbag', x, 0, z, 10, range(b, 3, 6), 7, { ry: range(b, 0, 3), cast: false });
    else b.box('wood', x, 0, z, 2, range(b, 4, h * 2), 2, { rz: range(b, -0.6, 0.6), rx: range(b, -0.6, 0.6), cast: false });
  }
}
