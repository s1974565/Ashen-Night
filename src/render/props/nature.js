// Nature: weathered stones (ash, red, granite, ice), cliffs, boulders, mesas, ice walls (merged, indestructible); trees
// (pine, broad, birch, dead, snow pine) and bushes as instanced templates (leaf / needle cards on branches from 'medium',
// blob canopies on 'low') that sway in the wind and topple when destroyed; decor stumps, logs, grass, flowers and reeds.
import { PROPS } from '../../config/index.js';
import { hiveMound, hiveWall } from './hive.js';
import { pick, range, chance, stoneTint } from './parts.js';

const ROCK = { ash: [0x8e8e92, 'rock'], red: [0xb06a4c, 'rock'], granite: [0x9c9a96, 'rock'], ice: [0xdce6ea, 'ice'] };

const BANDS = [0xc89a74, 0x9a7056, 0xd8ae84, 0x86604a, 0xb88a66]; // the layers of the mine

/** Lumpy rock with one or two side stones. */
export function rock(b, k) {
  if (k.style === 'chitin') return hiveMound(b, k);
  const [hex, surf] = ROCK[k.style] ?? ROCK.ash, { W, D, H } = k;
  const tint = mix(hex, stoneTint(b));
  b.add(surf, pick(b, b.rocks), 0, H * 0.32, 0, W * 2.1, H * 1.35, D * 2.1, { ry: range(b, 0, 6.3), tint });
  for (let i = 0; i < Math.floor(b.rand() * 3); i++) {
    const a = range(b, 0, 6.3), r = range(b, 0.25, 0.45);
    b.add(surf, pick(b, b.rocks), Math.cos(a) * W * 0.95, H * r * 0.3, Math.sin(a) * D * 0.95, W * r * 2,
      H * r * 1.2, D * r * 2, { ry: range(b, 0, 6.3), tint });
  }
}

/** Multiply two sRGB hex colours. */
function mix(a, b2) {
  const ch = (s) => Math.round((((a >> s) & 255) * ((b2 >> s) & 255)) / 255);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Cliff block: overlapping slabs leaning on each other in layers (strata), scree at its foot. */
export function cliff(b, k) {
  if (k.style === 'chitin') return hiveWall(b, k);
  if (k.biome === 'hive') return stub(b, k);
  const { W, D, H } = k, tint = stoneTint(b);
  const layers = 4;
  const turn = range(b, 0, 6.3); // pillars side by side all around, as wide as what keeps one out: also where the ground beside it lies halfway up
  for (let i = 0; i < 8; i++) {
    const a = turn + (i / 8) * 6.283, wide = range(b, 0.7, 0.82), d = 1.02 - wide / 2, h = H * range(b, 0.86, 1.06);
    b.add('rock', pick(b, b.rocks), Math.cos(a) * W * d, h * 0.42, Math.sin(a) * D * d, W * wide * 1.15, h * 1.16, D * wide * 1.15, { ry: range(b, 0, 6.3), rz: range(b, -0.06, 0.06), rx: range(b, -0.06, 0.06), tint: mix(tint, pick(b, [0xffffff, 0xe8e0d4, 0xd4d8dc])) });
  }
  for (let i = 0; i < layers; i++) {
    const f = 1 - i * 0.16, y = (H / layers) * i, n = 2 + Math.floor(b.rand() * 2);
    for (let j = 0; j < n; j++) {
      const ox = range(b, -0.35, 0.35) * W * f, oz = range(b, -0.35, 0.35) * D * f;
      b.add('rock', pick(b, b.rocks), ox, y + (H / layers) * 0.55, oz, W * range(b, 1.2, 1.7) * f,
        (H / layers) * range(b, 1.6, 2.2), D * range(b, 1.2, 1.7) * f,
        { ry: range(b, 0, 6.3), rz: range(b, -0.15, 0.15), tint: mix(tint, pick(b, [0xffffff, 0xe8e0d4, 0xd4d8dc])) });
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = range(b, 0, 6.3), sz = range(b, 0.25, 0.5);
    b.add('rubble', pick(b, b.chips), Math.cos(a) * W * range(b, 0.9, 1.25), range(b, 2, 8), Math.sin(a) * D * range(b, 0.9, 1.25),
      W * sz, H * 0.1 * sz * 2, D * sz, { ry: a, tint });
  }
}

/** What a mine left standing between its cuts: a broad block of layered rock with broken ones leaning on it, scree at its foot. */
function stub(b, { W, D, H }) {
  const block = (x, z, wide, high, i) => b.add('rock', pick(b, b.rocks), x, high * 0.42, z, W * 2 * wide, high * 1.3, D * 2 * wide,
    { ry: range(b, 0, 6.3), rz: range(b, -0.1, 0.1), rx: range(b, -0.1, 0.1), tint: mix(BANDS[i % BANDS.length], stoneTint(b)) });
  const first = Math.floor(b.rand() * BANDS.length), turn = range(b, 0, 6.3);
  block(0, 0, 1.12, H, first);
  for (let i = 0; i < 4; i++) {
    const a = turn + i * 1.57 + range(b, -0.5, 0.5), d = range(b, 0.55, 0.85);
    block(Math.cos(a) * W * d, Math.sin(a) * D * d, range(b, 0.5, 0.75), H * range(b, 0.3, 0.75), first + 1 + i);
  }
  for (let i = 0; i < 8; i++) {
    const a = range(b, 0, 6.3), sz = range(b, 0.2, 0.5);
    b.add('rock', pick(b, b.chips), Math.cos(a) * W * range(b, 1, 1.4), range(b, 2, 8), Math.sin(a) * D * range(b, 1, 1.4), W * sz, W * sz * 0.6, D * sz, { ry: a, tint: BANDS[i % 2] });
  }
}

/** Big rounded boulder, split by a crack. */
export function boulder(b, k) {
  if (k.style === 'chitin') return hiveMound(b, k);
  const { W, D, H } = k, tint = stoneTint(b);
  b.add('rock', b.U.blobs[Math.floor(b.rand() * 4)], 0, H * 0.45, 0, W * 2, H * 1.05, D * 2, { ry: range(b, 0, 6.3), tint });
  b.add('rock', pick(b, b.rocks), W * 0.6, H * 0.2, D * 0.4, W * 0.7, H * 0.5, D * 0.6, { tint });
}

/** Mesa: steep banded sandstone butte with a flat cap and scree at its foot. */
export function mesa(b, k) {
  const { W, D, H } = k, bands = [0xc07a50, 0xa85a3a, 0xd09060, 0xb06848];
  for (let i = 0; i < 3; i++) {
    const f = 1 - i * 0.1;
    b.add('rock', b.U.cyl8, 0, H * (0.2 + i * 0.3), 0, W * 1.8 * f, H * 0.42, D * 1.8 * f, { ry: range(b, 0, 6.3), tint: bands[i % 4] });
    for (let j = 0; j < 5; j++) {
      const a = (j / 5) * 6.28 + range(b, 0, 1);
      b.add('rock', pick(b, b.rocks), Math.cos(a) * W * 0.85 * f, H * (0.2 + i * 0.3), Math.sin(a) * D * 0.85 * f, W * 0.7, H * 0.42,
        D * 0.7, { ry: a, tint: bands[(i + j) % 4] });
    }
  }
  b.add('rock', b.U.cyl8, 0, H - 3, 0, W * 1.6, 6, D * 1.6, { tint: 0xc88a60 });
  for (let i = 0; i < 6; i++) {
    const a = range(b, 0, 6.3);
    b.add('rubble', pick(b, b.chips), Math.cos(a) * W * 1.05, 8, Math.sin(a) * D * 1.05, 30, 20, 24, { tint: 0xa86a48 });
  }
}

/** Ice wall: a row of jagged glassy blocks. */
export function icewall(b, k) {
  const long = k.W >= k.D, L = long ? k.W : k.D, T = long ? k.D : k.W;
  for (let t = -L + 12; t < L; t += range(b, 16, 26)) {
    const h = k.H * range(b, 0.6, 1.1);
    b.add('ice', pick(b, b.rocks), long ? t : range(b, -3, 3), h * 0.4, long ? range(b, -3, 3) : t, long ? 28 : T * 2.2, h, long ? T * 2.2 : 28,
      { ry: range(b, -0.4, 0.4), tint: pick(b, [0xdce6ea, 0xcfdde4, 0xe6edf0]) });
  }
}

// ---------- trees and bushes (instanced) ----------
// 'medium' and up: trunk + branches + alpha-cut leaf / needle cards with normals bent out of the crown; 'low': blob canopies.

const TREE_REF = { W: 14, D: 14, H: 180 };
const H = 180, W = 14;
const FOL = PROPS.foliage;
const useCards = (b) => PROPS.quality[b.ctx.quality?.name]?.cards !== false;

/** Leaf cluster: three crossed cards around (x, y, z), tinted per cluster, normals from the crown centre `c`. */
function cluster(b, x, y, z, size, c, tints, o = {}) {
  const tint = pick(b, tints), n = o.cards ?? 3;
  for (let i = 0; i < n; i++) {
    b.add('leaf', b.U.card, x, y, z, size * range(b, 0.85, 1.15), size * range(b, 0.75, 1.05), 1,
      { rx: range(b, -1.2, 1.2), ry: range(b, 0, 6.3), rz: range(b, 0, 6.3), tint, paint: true, sway: o.sway ?? 6, radial: c, radialK: 0.75, cast: true });
  }
}

/** Needle frond: a card lying along a branch from (x, y, z) toward yaw a, drooping by `droop`, length len. */
function frond(b, x, y, z, a, len, droop, c, tint, sway) {
  const th = -a - Math.PI / 2, cs = Math.cos(-th), sn = Math.sin(-th), dx = c[0] - x, dz = c[2] - z;
  const local = [dx * cs + dz * sn, c[1] - y, -dx * sn + dz * cs]; // crown centre in the frond's own frame
  b.sub(x, y, z, th, () => {
    b.add('needle', b.U.card, 0, Math.sin(droop) * len / 2, -Math.cos(droop) * len / 2, len * 0.62, len, 1,
      { rx: -Math.PI / 2 + droop, tint, paint: true, sway, radial: local, radialK: 0.65, cast: true });
  });
}

/** Tapered limb from a to b (radius r at its base). */
function limb(b, surf, ax, ay, az, bx, by, bz, r, o = {}) {
  b.beam(surf, ax, ay, az, bx, by, bz, r * 2, { geo: b.U.limb, depth: r * 2, sway: o.sway ?? 2, tint: o.tint });
}

function pineCards(b, snow, low) {
  const tints = FOL.leaves.pine;
  b.add('bark', b.U.taper, 0, H * 0.48, 0, W * 0.42, H * 0.96, W * 0.42, { sway: 1, tint: 0x8a7a6a });
  b.add('bark', b.U.cone6, 0, 3, 0, W * 0.75, 6, W * 0.75, { tint: 0x8a7a6a });
  const whorls = low ? 5 : 9, per = low ? 4 : 5;
  for (let i = 0; i < whorls; i++) {
    const t = i / (whorls - 1), y = H * (0.2 + t * 0.74), len = (1 - t) * 48 + 10;
    const c = [0, y - (snow ? 26 : 14), 0], a0 = range(b, 0, 6.3);
    for (let j = 0; j < per; j++) {
      const a = a0 + (j / per) * 6.28 + range(b, -0.3, 0.3), droop = range(b, -0.35, -0.12) - (1 - t) * 0.2;
      if (!low && t < 0.5) {
        limb(b, 'twig', 0, y, 0, Math.cos(a) * len * 0.7, y + Math.sin(droop) * len * 0.7, Math.sin(a) * len * 0.7, 1.1 * (1 - t * 0.6) + 0.4, { sway: 4 });
      }
      frond(b, 0, y + range(b, -2, 2), 0, a, len * (low ? 1.25 : 1), droop, c, pick(b, tints), 5);
      if (!low && len > 22) {
        frond(b, Math.cos(a) * len * 0.35, y + 2, Math.sin(a) * len * 0.35, a + range(b, -0.5, 0.5), len * 0.6, droop + 0.15, c, pick(b, tints), 5);
      }
    }
  }
  frond(b, 0, H * 0.92, 0, range(b, 0, 6.3), 22, 1.3, [0, H * 0.8, 0], tints[0], 5);
}

function broadCards(b, birch, low) {
  const tints = FOL.leaves[birch ? 'birch' : 'broad'], bark = birch ? 'birch' : 'bark';
  const trunkH = H * (birch ? 0.58 : 0.4), r0 = W * (birch ? 0.17 : 0.3), lean = range(b, -4, 4);
  limb(b, bark, 0, 0, 0, lean, trunkH, lean * 0.5, r0, { sway: 1 });
  if (!birch) b.add('bark', b.U.cone6, 0, 4, 0, r0 * 3.2, 9, r0 * 3.2);
  const c = [lean, H * (birch ? 0.7 : 0.62), lean * 0.5];
  const limbs = low ? 4 : birch ? 6 : 5;
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * 6.28 + range(b, -0.4, 0.4), y0 = trunkH * range(b, 0.75, 1), up = birch ? range(b, 1.1, 1.6) : range(b, 0.5, 0.9);
    const l = (birch ? 30 : 44) * range(b, 0.75, 1.1);
    const ex = lean + Math.cos(a) * l, ey = y0 + l * up, ez = lean * 0.5 + Math.sin(a) * l;
    limb(b, bark, lean, y0, lean * 0.5, ex, ey, ez, r0 * 0.55, { sway: 3 });
    const tips = low ? 1 : birch ? 3 : 3;
    for (let k = 0; k < tips; k++) {
      const a2 = a + range(b, -0.9, 0.9), l2 = l * range(b, 0.35, 0.6);
      const tx = ex + Math.cos(a2) * l2, ty = ey + l2 * range(b, 0.1, 0.6), tz = ez + Math.sin(a2) * l2;
      if (!low) limb(b, bark, ex, ey, ez, tx, ty, tz, r0 * 0.25, { sway: 4 });
      cluster(b, tx, ty, tz, (birch ? 26 : 38) * (low ? 1.6 : 1), c, tints, { cards: low ? 2 : 3 });
    }
    if (!low) cluster(b, (lean + ex) / 2 + range(b, -6, 6), (y0 + ey) / 2 + 8, (lean * 0.5 + ez) / 2 + range(b, -6, 6), birch ? 24 : 34, c, tints);
  }
  cluster(b, c[0], H * (birch ? 0.92 : 0.84), c[2], (birch ? 30 : 44) * (low ? 1.4 : 1), c, tints, { cards: low ? 2 : 3 });
}

// blob canopies ('low' quality)
function pineBlob(b, snow, low) {
  b.add('bark', b.U.taper, 0, H * 0.27, 0, W * 0.45, H * 0.55, W * 0.45, { sway: 1 });
  const tiers = low ? 2 : 4;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers, r = W * (2.7 - t * 2.1), y = H * (0.22 + t * 0.7), h = H * (low ? 0.5 : 0.34);
    b.add('needles', b.U.cone, 0, y + h * 0.35, 0, r * 2, h, r * 2,
      { ry: range(b, 0, 6.3), tint: pick(b, FOL.tints.pine), sway: 5, rx: range(b, -0.04, 0.04) });
  }
  if (snow) b.add('snow', b.U.cone6, 0, H * 0.75, 0, W * 2.2, H * 0.3, W * 2.2, { sway: 6 });
}

function broadBlob(b, birch, low) {
  const trunkH = birch ? H * 0.62 : H * 0.42;
  b.add(birch ? 'birch' : 'bark', b.U.taper, 0, trunkH / 2, 0, W * (birch ? 0.32 : 0.6), trunkH, W * (birch ? 0.32 : 0.6), { sway: 1.5 });
  const tints = FOL.leaves[birch ? 'birch' : 'broad'];
  const cr = W * (birch ? 1.9 : 2.9), cy = H * (birch ? 0.66 : 0.6), stretch = birch ? 1.35 : 0.9;
  b.add('foliage', b.U.blobs[0], 0, cy, 0, cr * 1.7, cr * 1.7 * stretch, cr * 1.7, { tint: tints[0], sway: 6 });
  if (!low) for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 6.28 + range(b, 0, 0.8), r = cr * range(b, 0.5, 0.75), sz = cr * range(b, 0.9, 1.25);
    b.add('foliage', b.U.blobs[(i + 1) % 4], Math.cos(a) * r, cy + range(b, -0.45, 0.4) * cr * stretch, Math.sin(a) * r, sz,
      sz * stretch * range(b, 0.8, 1), sz, { tint: pick(b, tints), sway: 6 });
  }
}

function deadTree(b, low) {
  b.add('bark', b.U.taper, 0, H * 0.42, 0, W * 0.5, H * 0.84, W * 0.5, { tint: 0x9a9a9a, sway: 1, rz: range(b, -0.05, 0.05) });
  for (let i = 0; i < (low ? 2 : 7); i++) {
    const y = H * range(b, 0.3, 0.8), a = range(b, 0, 6.3), l = W * range(b, 1.2, 2.4);
    const ex = Math.cos(a) * l, ez = Math.sin(a) * l, ey = y + l * range(b, 0.4, 0.9);
    limb(b, 'bark', 0, y, 0, ex, ey, ez, W * 0.07, { tint: 0x9a9a9a, sway: 3 });
    if (!low) for (let k = 0; k < 2; k++) {
      if (!chance(b, 0.7)) continue;
      const fx = ex * 1.45 + range(b, -7, 7), fy = ey + l * range(b, 0.2, 0.5), fz = ez * 1.45 + range(b, -7, 7);
      limb(b, 'bark', ex, ey, ez, fx, fy, fz, W * 0.035, { tint: 0x9a9a9a, sway: 4 });
    }
  }
}

function treeModel(b, v, low) {
  const style = v.replace(/\d$/, ''), cards = useCards(b);
  if (style === 'pine' || style === 'snowpine') (cards ? pineCards : pineBlob)(b, style === 'snowpine', low);
  else if (style === 'dead') deadTree(b, low);
  else (cards ? broadCards : broadBlob)(b, style === 'birch', low);
}

/** Tree (instanced, 3 variants per style); each placement gets a canopy tint. */
export const tree = {
  name: 'tree', lod: 'tree', ref: () => TREE_REF, spin: true,
  variant: (k) => `${k.style ?? 'pine'}${Math.floor(k.rnd.next() * 3)}`,
  tint: (k) => { const list = FOL.tints[k.style ?? 'pine'] ?? FOL.tints.broad; return list[Math.floor(k.rnd.next() * list.length)]; },
  model: (b, v) => treeModel(b, v, false),
  low: (b, v) => treeModel(b, v, true),
};

const BUSH_SURF = { green: 'foliage', dry: 'dry', snow: 'foliage' };

/** Bush (instanced): twiggy stems with leaf clusters ('low' quality: leafy blobs). */
export const bush = {
  name: 'bush', lod: 'bush', ref: () => ({ W: 20, D: 20, H: 30 }), spin: true,
  variant: (k) => `${k.style ?? 'green'}${Math.floor(k.rnd.next() * 2)}`,
  tint: (k) => { const list = FOL.tints[k.style ?? 'green'] ?? FOL.tints.green; return list[Math.floor(k.rnd.next() * list.length)]; },
  model(b, v) {
    const style = v.replace(/\d$/, ''), tints = FOL.leaves[style] ?? FOL.leaves.green;
    if (!useCards(b)) return bushBlob(b, style, tints, 4);
    const c = [0, 4, 0];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.28 + range(b, 0, 0.8), r = range(b, 4, 12), y = range(b, 8, 22);
      limb(b, 'twig', 0, 0, 0, Math.cos(a) * r, y, Math.sin(a) * r, 0.9, { sway: 2 });
      cluster(b, Math.cos(a) * r, y, Math.sin(a) * r, range(b, 15, 21), c, tints, { sway: 3, cards: 2 });
    }
    cluster(b, 0, 20, 0, 22, c, tints, { sway: 3 });
    if (style === 'snow') b.add('snow', b.U.dome, 0, 14, 0, 30, 12, 30, { sway: 3 });
  },
  low(b, v) {
    const style = v.replace(/\d$/, '');
    bushBlob(b, style, FOL.leaves[style] ?? FOL.leaves.green, 1);
  },
};

function bushBlob(b, style, tints, n) {
  const surf = BUSH_SURF[style] ?? 'foliage';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + range(b, 0, 1), r = n > 1 && i ? 9 : 0, sz = n > 1 ? range(b, 18, 26) : 36;
    b.add(surf, b.U.blobs[i % 4], Math.cos(a) * r, sz * 0.4, Math.sin(a) * r, sz, sz * 0.75, sz, { tint: pick(b, tints), sway: 3, paint: true });
    if (style === 'snow') b.add('snow', b.U.dome, Math.cos(a) * r, sz * 0.55, Math.sin(a) * r, sz * 0.8, sz * 0.3, sz * 0.8, { sway: 3 });
  }
}

// ---------- decor ----------

/** Tree stump with a pale cut face. */
export const stump = {
  name: 'stump', lod: 'small', spin: true,
  model(b) {
    b.add('bark', b.U.taper, 0, 3.5, 0, 9, 7, 9);
    b.cyl('wood', 0, 7, 0, 3.3, 0.4, { tint: 0xd8b888, cast: false });
    b.beam('bark', 2, 0.5, 0, 9, 0.4, 3, 1.6, { cast: false });
  },
};

/** Fallen log with branch stubs. */
export const log = {
  name: 'log', lod: 'small', spin: true,
  model(b) {
    b.add('bark', b.U.cyl8, 0, 3.4, 0, 7, 42, 7, { rz: Math.PI / 2 });
    for (const x of [-10, 6, 14]) b.beam('bark', x, 4, 0, x + 3, 9, 4, 1.2, { cast: false });
    b.cyl('wood', 21.2, 0, 0, 3, 0.4, { tint: 0xc8a878, cast: false });
  },
};

/** Tuft of grass blades. */
export const grass = {
  name: 'grass', lod: 'small', cast: false, spin: true, variant: (k) => `g${Math.floor(k.rnd.next() * 2)}`,
  model(b) {
    const tint = pick(b, [0xb8b090, 0x9aa080, 0xc8b890, 0x8a9a78]);
    for (let i = 0; i < 7; i++) {
      const h = range(b, 6, 13);
      b.add('dry', b.U.blade, range(b, -4, 4), h / 2, range(b, -4, 4), 1.6, h, 1.6, { rx: range(b, -0.35, 0.35), rz: range(b, -0.35, 0.35), tint, sway: 2 });
    }
  },
};

/** Wildflowers: grass with coloured heads. */
export const flowers = {
  name: 'flowers', lod: 'small', cast: false, spin: true, variant: (k) => `f${Math.floor(k.rnd.next() * 3)}`,
  model(b) {
    const head = pick(b, [0xe8d040, 0xd84a6a, 0xe8e8f0, 0x9a6ad8]);
    for (let i = 0; i < 8; i++) {
      const x = range(b, -6, 6), z = range(b, -6, 6), h = range(b, 5, 10);
      b.add('foliage', b.U.blade, x, h / 2, z, 1, h, 1, { tint: 0x6a8a4a, sway: 2 });
      b.add('foliage', b.U.ball6, x, h, z, 2.2, 1.6, 2.2, { tint: head, sway: 2 });
    }
  },
};

/** Reeds at the water's edge: tall blades and cattails. */
export const reeds = {
  name: 'reeds', lod: 'small', cast: false, spin: true,
  model(b) {
    for (let i = 0; i < 12; i++) {
      const x = range(b, -7, 7), z = range(b, -7, 7), h = range(b, 14, 26);
      b.add('dry', b.U.blade, x, h / 2, z, 1.4, h, 1.4, { tint: 0x9a9a5a, sway: 4, rx: range(b, -0.15, 0.15) });
      if (chance(b, 0.35)) b.add('bark', b.U.cyl8, x, h * 0.85, z, 1.6, 4, 1.6, { tint: 0x8a5a3a, sway: 4 });
    }
  },
};

/** Nature obstacle kinds and decor. */
export const NATURE = { rock, cliff, boulder, mesa, icewall, tree, bush };
export const NATURE_DECOR = { stump, log, grass, flowers, reeds };
