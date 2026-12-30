import * as swatch from '../../theme/materials.ts';
import type { Builder, PieceOptions } from './builder.ts';
import type { ObstacleShape, Placement } from './place.ts';
// Nature: weathered stones (ash, red, granite, ice), cliffs, boulders, mesas, ice walls (merged, indestructible); trees
// (pine, broad, birch, dead, snow pine) and bushes as instanced templates (leaf / needle cards on branches from 'medium',
// blob canopies on 'low') that sway in the wind and topple when destroyed; decor stumps, logs, grass, flowers and reeds.
import { PROPS } from '../../config/index.ts';
import { hiveMound, hiveWall } from './hive.ts';
import { pick, range, chance, stoneTint } from './parts.ts';

const ROCK: Record<string, [number, string]> = { ash: [swatch.gray648, 'rock'], red: [swatch.flame595, 'rock'], granite: [swatch.gray687, 'rock'], ice: [swatch.steel919, 'ice'] };

const BANDS = [swatch.umber720, swatch.umber582, swatch.umber779, swatch.umber523, swatch.umber669]; // the layers of the mine

/** Lumpy rock with one or two side stones. */
export function rock(builder: Builder, shape: ObstacleShape) {
  if (shape.style === 'chitin') return hiveMound(builder, shape);
  const [hex, surf] = ROCK[shape.style!] ?? ROCK.ash, { W: halfWidth, D: halfDepth, H: height } = shape;
  const tint = mix(hex, stoneTint(builder));
  builder.add(surf, pick(builder, builder.rocks), 0, height * 0.32, 0, halfWidth * 2.1, height * 1.35, halfDepth * 2.1, { ry: range(builder, 0, 6.3), tint });
  for (let index = 0; index < Math.floor(builder.rand() * 3); index++) {
    const angle = range(builder, 0, 6.3), radius = range(builder, 0.25, 0.45);
    builder.add(surf, pick(builder, builder.rocks), Math.cos(angle) * halfWidth * 0.95, height * radius * 0.3, Math.sin(angle) * halfDepth * 0.95, halfWidth * radius * 2,
      height * radius * 1.2, halfDepth * radius * 2, { ry: range(builder, 0, 6.3), tint });
  }
}

/** Multiply two sRGB hex colours. */
function mix(angle: number, b2: number) {
  const ch = (side: number) => Math.round((((angle >> side) & 255) * ((b2 >> side) & 255)) / 255);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Cliff block: overlapping slabs leaning on each other in layers (strata), scree at its foot. */
export function cliff(builder: Builder, shape: ObstacleShape) {
  if (shape.style === 'chitin') return hiveWall(builder, shape);
  if (shape.biome === 'hive') return stub(builder, shape);
  const { W: halfWidth, D: halfDepth, H: height } = shape, tint = stoneTint(builder);
  const layers = 4;
  const turn = range(builder, 0, 6.3); // pillars side by side all around, as wide as what keeps one out: also where the ground beside it lies halfway up
  for (let index = 0; index < 8; index++) {
    const angle = turn + (index / 8) * 6.283, wide = range(builder, 0.7, 0.82), distance = 1.02 - wide / 2, localHeight = height * range(builder, 0.86, 1.06);
    builder.add(
      'rock', pick(builder, builder.rocks), Math.cos(angle) * halfWidth * distance, localHeight * 0.42,
      Math.sin(angle) * halfDepth * distance, halfWidth * wide * 1.15, localHeight * 1.16,
      halfDepth * wide * 1.15,
      { ry: range(builder, 0, 6.3), rz: range(builder, -0.06, 0.06), rx: range(builder, -0.06, 0.06), tint: mix(tint, pick(builder, [swatch.white, swatch.stone910, swatch.gray880])) }
    );
  }
  for (let index = 0; index < layers; index++) {
    const factor = 1 - index * 0.16, posY = (height / layers) * index, count = 2 + Math.floor(builder.rand() * 2);
    for (let row = 0; row < count; row++) {
      const ox = range(builder, -0.35, 0.35) * halfWidth * factor, oz = range(builder, -0.35, 0.35) * halfDepth * factor;
      builder.add('rock', pick(builder, builder.rocks), ox, posY + (height / layers) * 0.55, oz, halfWidth * range(builder, 1.2, 1.7) * factor,
        (height / layers) * range(builder, 1.6, 2.2), halfDepth * range(builder, 1.2, 1.7) * factor,
        { ry: range(builder, 0, 6.3), rz: range(builder, -0.15, 0.15), tint: mix(tint, pick(builder, [swatch.white, swatch.stone910, swatch.gray880])) });
    }
  }
  for (let index = 0; index < 6; index++) {
    const angle = range(builder, 0, 6.3), sz = range(builder, 0.25, 0.5);
    builder.add('rubble', pick(builder, builder.chips), Math.cos(angle) * halfWidth * range(builder, 0.9, 1.25), range(builder, 2, 8), Math.sin(angle) * halfDepth * range(builder, 0.9, 1.25),
      halfWidth * sz, height * 0.1 * sz * 2, halfDepth * sz, { ry: angle, tint });
  }
}

/** What a mine left standing between its cuts: a broad block of layered rock with broken ones leaning on it, scree at its foot. */
function stub(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  const block = (
    posX: number, posZ: number, wide: number, high: number, index: number
  ) => builder.add('rock', pick(builder, builder.rocks), posX, high * 0.42, posZ, halfWidth * 2 * wide, high * 1.3, halfDepth * 2 * wide,
    { ry: range(builder, 0, 6.3), rz: range(builder, -0.1, 0.1), rx: range(builder, -0.1, 0.1), tint: mix(BANDS[index % BANDS.length], stoneTint(builder)) });
  const first = Math.floor(builder.rand() * BANDS.length), turn = range(builder, 0, 6.3);
  block(0, 0, 1.12, height, first);
  for (let index = 0; index < 4; index++) {
    const angle = turn + index * 1.57 + range(builder, -0.5, 0.5), distance = range(builder, 0.55, 0.85);
    block(Math.cos(angle) * halfWidth * distance, Math.sin(angle) * halfDepth * distance, range(builder, 0.5, 0.75), height * range(builder, 0.3, 0.75), first + 1 + index);
  }
  for (let index = 0; index < 8; index++) {
    const angle = range(builder, 0, 6.3), sz = range(builder, 0.2, 0.5);
    builder.add(
      'rock', pick(builder, builder.chips), Math.cos(angle) * halfWidth * range(builder, 1, 1.4),
      range(builder, 2, 8), Math.sin(angle) * halfDepth * range(builder, 1, 1.4), halfWidth * sz,
      halfWidth * sz * 0.6, halfDepth * sz, { ry: angle, tint: BANDS[index % 2] }
    );
  }
}

/** Big rounded boulder, split by a crack. */
export function boulder(builder: Builder, shape: ObstacleShape) {
  if (shape.style === 'chitin') return hiveMound(builder, shape);
  const { W: halfWidth, D: halfDepth, H: height } = shape, tint = stoneTint(builder);
  builder.add('rock', builder.U.blobs[Math.floor(builder.rand() * 4)], 0, height * 0.45, 0, halfWidth * 2, height * 1.05, halfDepth * 2, { ry: range(builder, 0, 6.3), tint });
  builder.add('rock', pick(builder, builder.rocks), halfWidth * 0.6, height * 0.2, halfDepth * 0.4, halfWidth * 0.7, height * 0.5, halfDepth * 0.6, { tint });
}

/** Mesa: steep banded sandstone butte with a flat cap and scree at its foot. */
export function mesa(builder: Builder, shape: ObstacleShape) {
  const { W: halfWidth, D: halfDepth, H: height } = shape, bands = [swatch.orange644, swatch.flame553, swatch.orange706, swatch.flame591];
  for (let index = 0; index < 3; index++) {
    const factor = 1 - index * 0.1;
    builder.add(
      'rock', builder.U.cyl8, 0, height * (0.2 + index * 0.3), 0, halfWidth * 1.8 * factor, height * 0.42,
      halfDepth * 1.8 * factor, { ry: range(builder, 0, 6.3), tint: bands[index % 4] }
    );
    for (let row = 0; row < 5; row++) {
      const angle = (row / 5) * 6.28 + range(builder, 0, 1);
      builder.add('rock', pick(builder, builder.rocks), Math.cos(angle) * halfWidth * 0.85 * factor, height * (0.2 + index * 0.3), Math.sin(angle) * halfDepth * 0.85 * factor, halfWidth * 0.7, height * 0.42,
        halfDepth * 0.7, { ry: angle, tint: bands[(index + row) % 4] });
    }
  }
  builder.add('rock', builder.U.cyl8, 0, height - 3, 0, halfWidth * 1.6, 6, halfDepth * 1.6, { tint: swatch.orange686 });
  for (let index = 0; index < 6; index++) {
    const angle = range(builder, 0, 6.3);
    builder.add('rubble', pick(builder, builder.chips), Math.cos(angle) * halfWidth * 1.05, 8, Math.sin(angle) * halfDepth * 1.05, 30, 20, 24, { tint: swatch.orange584 });
  }
}

/** Ice wall: a row of jagged glassy blocks. */
export function icewall(builder: Builder, shape: ObstacleShape) {
  const long = shape.W >= shape.D, length = long ? shape.W : shape.D, thickness = long ? shape.D : shape.W;
  for (let along = -length + 12; along < length; along += range(builder, 16, 26)) {
    const height = shape.H * range(builder, 0.6, 1.1);
    builder.add('ice', pick(builder, builder.rocks), long ? along : range(builder, -3, 3), height * 0.4, long ? range(builder, -3, 3) : along, long ? 28 : thickness * 2.2, height, long ? thickness * 2.2 : 28,
      { ry: range(builder, -0.4, 0.4), tint: pick(builder, [swatch.steel919, swatch.steel889, swatch.steel942]) });
  }
}

// ---------- trees and bushes (instanced) ----------
// 'medium' and up: trunk + branches + alpha-cut leaf / needle cards with normals bent out of the crown; 'low': blob canopies.

const TREE_REF = { W: 14, D: 14, H: 180 };
const height = 180, halfWidth = 14;
const FOL = PROPS.foliage;
const useCards = (builder: Builder) => PROPS.quality[builder.ctx.quality?.name]?.cards !== false;

/** Leaf cluster: three crossed cards around (x, y, z), tinted per cluster, normals from the crown centre `c`. */
function cluster(
  builder: Builder, posX: number, posY: number, posZ: number, size: number, color: readonly number[],
  tints: readonly number[], options: { cards?: number; sway?: number } = {}
) {
  const tint = pick(builder, tints), count = options.cards ?? 3;
  for (let index = 0; index < count; index++) {
    builder.add('leaf', builder.U.card, posX, posY, posZ, size * range(builder, 0.85, 1.15), size * range(builder, 0.75, 1.05), 1,
      { rx: range(builder, -1.2, 1.2), ry: range(builder, 0, 6.3), rz: range(builder, 0, 6.3), tint, paint: true, sway: options.sway ?? 6, radial: color, radialK: 0.75, cast: true });
  }
}

/** Needle frond: a card lying along a branch from (x, y, z) toward yaw a, drooping by `droop`, length len. */
function frond(builder: Builder, posX: number, posY: number, posZ: number, angle: number, len: number, droop: number, color: readonly number[], tint: number, sway: number) {
  const th = -angle - Math.PI / 2, cs = Math.cos(-th), sn = Math.sin(-th), dx = color[0] - posX, dz = color[2] - posZ;
  const local = [dx * cs + dz * sn, color[1] - posY, -dx * sn + dz * cs]; // crown centre in the frond's own frame
  builder.sub(posX, posY, posZ, th, () => {
    builder.add('needle', builder.U.card, 0, Math.sin(droop) * len / 2, -Math.cos(droop) * len / 2, len * 0.62, len, 1,
      { rx: -Math.PI / 2 + droop, tint, paint: true, sway, radial: local, radialK: 0.65, cast: true });
  });
}

/** Tapered limb from a to b (radius r at its base). */
function limb(builder: Builder, surf: string, ax: number, ay: number, az: number, bx: number, by: number, bz: number, radius: number, options: PieceOptions = {}) {
  builder.beam(surf, ax, ay, az, bx, by, bz, radius * 2, { geo: builder.U.limb, depth: radius * 2, sway: options.sway ?? 2, tint: options.tint });
}

function pineCards(builder: Builder, snow: boolean, low: boolean) {
  const tints = FOL.leaves.pine;
  builder.add('bark', builder.U.taper, 0, height * 0.48, 0, halfWidth * 0.42, height * 0.96, halfWidth * 0.42, { sway: 1, tint: swatch.stone590 });
  builder.add('bark', builder.U.cone6, 0, 3, 0, halfWidth * 0.75, 6, halfWidth * 0.75, { tint: swatch.stone590 });
  const whorls = low ? 5 : 9, per = low ? 4 : 5;
  for (let index = 0; index < whorls; index++) {
    const progress = index / (whorls - 1), posY = height * (0.2 + progress * 0.74), len = (1 - progress) * 48 + 10;
    const center = [0, posY - (snow ? 26 : 14), 0], a0 = range(builder, 0, 6.3);
    for (let row = 0; row < per; row++) {
      const angle = a0 + (row / per) * 6.28 + range(builder, -0.3, 0.3), droop = range(builder, -0.35, -0.12) - (1 - progress) * 0.2;
      if (!low && progress < 0.5) {
        limb(builder, 'twig', 0, posY, 0, Math.cos(angle) * len * 0.7, posY + Math.sin(droop) * len * 0.7, Math.sin(angle) * len * 0.7, 1.1 * (1 - progress * 0.6) + 0.4, { sway: 4 });
      }
      frond(builder, 0, posY + range(builder, -2, 2), 0, angle, len * (low ? 1.25 : 1), droop, center, pick(builder, tints), 5);
      if (!low && len > 22) {
        frond(builder, Math.cos(angle) * len * 0.35, posY + 2, Math.sin(angle) * len * 0.35, angle + range(builder, -0.5, 0.5), len * 0.6, droop + 0.15, center, pick(builder, tints), 5);
      }
    }
  }
  frond(builder, 0, height * 0.92, 0, range(builder, 0, 6.3), 22, 1.3, [0, height * 0.8, 0], tints[0], 5);
}

function broadCards(builder: Builder, birch: boolean, low: boolean) {
  const tints = FOL.leaves[birch ? 'birch' : 'broad'], bark = birch ? 'birch' : 'bark';
  const trunkH = height * (birch ? 0.58 : 0.4), r0 = halfWidth * (birch ? 0.17 : 0.3), lean = range(builder, -4, 4);
  limb(builder, bark, 0, 0, 0, lean, trunkH, lean * 0.5, r0, { sway: 1 });
  if (!birch) builder.add('bark', builder.U.cone6, 0, 4, 0, r0 * 3.2, 9, r0 * 3.2);
  const center = [lean, height * (birch ? 0.7 : 0.62), lean * 0.5];
  const limbs = low ? 4 : birch ? 6 : 5;
  for (let index = 0; index < limbs; index++) {
    const angle = (index / limbs) * 6.28 + range(builder, -0.4, 0.4), y0 = trunkH * range(builder, 0.75, 1), up = birch ? range(builder, 1.1, 1.6) : range(builder, 0.5, 0.9);
    const length = (birch ? 30 : 44) * range(builder, 0.75, 1.1);
    const ex = lean + Math.cos(angle) * length, ey = y0 + length * up, ez = lean * 0.5 + Math.sin(angle) * length;
    limb(builder, bark, lean, y0, lean * 0.5, ex, ey, ez, r0 * 0.55, { sway: 3 });
    const tips = low ? 1 : birch ? 3 : 3;
    for (let column = 0; column < tips; column++) {
      const a2 = angle + range(builder, -0.9, 0.9), l2 = length * range(builder, 0.35, 0.6);
      const tx = ex + Math.cos(a2) * l2, ty = ey + l2 * range(builder, 0.1, 0.6), tz = ez + Math.sin(a2) * l2;
      if (!low) limb(builder, bark, ex, ey, ez, tx, ty, tz, r0 * 0.25, { sway: 4 });
      cluster(builder, tx, ty, tz, (birch ? 26 : 38) * (low ? 1.6 : 1), center, tints, { cards: low ? 2 : 3 });
    }
    if (!low) cluster(builder, (lean + ex) / 2 + range(builder, -6, 6), (y0 + ey) / 2 + 8, (lean * 0.5 + ez) / 2 + range(builder, -6, 6), birch ? 24 : 34, center, tints);
  }
  cluster(builder, center[0], height * (birch ? 0.92 : 0.84), center[2], (birch ? 30 : 44) * (low ? 1.4 : 1), center, tints, { cards: low ? 2 : 3 });
}

// blob canopies ('low' quality)
function pineBlob(builder: Builder, snow: boolean, low: boolean) {
  builder.add('bark', builder.U.taper, 0, height * 0.27, 0, halfWidth * 0.45, height * 0.55, halfWidth * 0.45, { sway: 1 });
  const tiers = low ? 2 : 4;
  for (let index = 0; index < tiers; index++) {
    const progress = index / tiers, radius = halfWidth * (2.7 - progress * 2.1), posY = height * (0.22 + progress * 0.7), localHeight = height * (low ? 0.5 : 0.34);
    builder.add('needles', builder.U.cone, 0, posY + localHeight * 0.35, 0, radius * 2, localHeight, radius * 2,
      { ry: range(builder, 0, 6.3), tint: pick(builder, FOL.tints.pine), sway: 5, rx: range(builder, -0.04, 0.04) });
  }
  if (snow) builder.add('snow', builder.U.cone6, 0, height * 0.75, 0, halfWidth * 2.2, height * 0.3, halfWidth * 2.2, { sway: 6 });
}

function broadBlob(builder: Builder, birch: boolean, low: boolean) {
  const trunkH = birch ? height * 0.62 : height * 0.42;
  builder.add(birch ? 'birch' : 'bark', builder.U.taper, 0, trunkH / 2, 0, halfWidth * (birch ? 0.32 : 0.6), trunkH, halfWidth * (birch ? 0.32 : 0.6), { sway: 1.5 });
  const tints = FOL.leaves[birch ? 'birch' : 'broad'];
  const cr = halfWidth * (birch ? 1.9 : 2.9), cy = height * (birch ? 0.66 : 0.6), stretch = birch ? 1.35 : 0.9;
  builder.add('foliage', builder.U.blobs[0], 0, cy, 0, cr * 1.7, cr * 1.7 * stretch, cr * 1.7, { tint: tints[0], sway: 6 });
  if (!low) for (let index = 0; index < 4; index++) {
    const angle = (index / 4) * 6.28 + range(builder, 0, 0.8), radius = cr * range(builder, 0.5, 0.75), sz = cr * range(builder, 0.9, 1.25);
    builder.add('foliage', builder.U.blobs[(index + 1) % 4], Math.cos(angle) * radius, cy + range(builder, -0.45, 0.4) * cr * stretch, Math.sin(angle) * radius, sz,
      sz * stretch * range(builder, 0.8, 1), sz, { tint: pick(builder, tints), sway: 6 });
  }
}

function deadTree(builder: Builder, low: boolean) {
  builder.add('bark', builder.U.taper, 0, height * 0.42, 0, halfWidth * 0.5, height * 0.84, halfWidth * 0.5, { tint: swatch.gray686, sway: 1, rz: range(builder, -0.05, 0.05) });
  for (let index = 0; index < (low ? 2 : 7); index++) {
    const posY = height * range(builder, 0.3, 0.8), angle = range(builder, 0, 6.3), length = halfWidth * range(builder, 1.2, 2.4);
    const ex = Math.cos(angle) * length, ez = Math.sin(angle) * length, ey = posY + length * range(builder, 0.4, 0.9);
    limb(builder, 'bark', 0, posY, 0, ex, ey, ez, halfWidth * 0.07, { tint: swatch.gray686, sway: 3 });
    if (!low) for (let column = 0; column < 2; column++) {
      if (!chance(builder, 0.7)) continue;
      const fx = ex * 1.45 + range(builder, -7, 7), fy = ey + length * range(builder, 0.2, 0.5), fz = ez * 1.45 + range(builder, -7, 7);
      limb(builder, 'bark', ex, ey, ez, fx, fy, fz, halfWidth * 0.035, { tint: swatch.gray686, sway: 4 });
    }
  }
}

function treeModel(builder: Builder, variant: string, low: boolean) {
  const style = variant.replace(/\d$/, ''), cards = useCards(builder);
  if (style === 'pine' || style === 'snowpine') (cards ? pineCards : pineBlob)(builder, style === 'snowpine', low);
  else if (style === 'dead') deadTree(builder, low);
  else (cards ? broadCards : broadBlob)(builder, style === 'birch', low);
}

/** Tree (instanced, 3 variants per style); each placement gets a canopy tint. */
export const tree = {
  name: 'tree', lod: 'tree', ref: () => TREE_REF, spin: true,
  variant: (placement: Placement) => `${placement.style ?? 'pine'}${Math.floor(placement.rnd.next() * 3)}`,
  tint: (placement: Placement) => { const list = FOL.tints[(placement.style ?? 'pine') as keyof typeof FOL.tints] ?? FOL.tints.broad; return list[Math.floor(placement.rnd.next() * list.length)]; },
  model: (builder: Builder, variant: string) => treeModel(builder, variant, false),
  low: (builder: Builder, variant: string) => treeModel(builder, variant, true),
};

const BUSH_SURF: Record<string, string> = { green: 'foliage', dry: 'dry', snow: 'foliage' };

/** Bush (instanced): twiggy stems with leaf clusters ('low' quality: leafy blobs). */
export const bush = {
  name: 'bush', lod: 'bush', ref: () => ({ W: 20, D: 20, H: 30 }), spin: true,
  variant: (placement: Placement) => `${placement.style ?? 'green'}${Math.floor(placement.rnd.next() * 2)}`,
  tint: (placement: Placement) => { const list = FOL.tints[(placement.style ?? 'green') as keyof typeof FOL.tints] ?? FOL.tints.green; return list[Math.floor(placement.rnd.next() * list.length)]; },
  model(builder: Builder, variant: string) {
    const style = variant.replace(/\d$/, ''), tints = FOL.leaves[style as keyof typeof FOL.leaves] ?? FOL.leaves.green;
    if (!useCards(builder)) return bushBlob(builder, style, tints, 4);
    const center = [0, 4, 0];
    for (let index = 0; index < 7; index++) {
      const angle = (index / 7) * 6.28 + range(builder, 0, 0.8), radius = range(builder, 4, 12), posY = range(builder, 8, 22);
      limb(builder, 'twig', 0, 0, 0, Math.cos(angle) * radius, posY, Math.sin(angle) * radius, 0.9, { sway: 2 });
      cluster(builder, Math.cos(angle) * radius, posY, Math.sin(angle) * radius, range(builder, 15, 21), center, tints, { sway: 3, cards: 2 });
    }
    cluster(builder, 0, 20, 0, 22, center, tints, { sway: 3 });
    if (style === 'snow') builder.add('snow', builder.U.dome, 0, 14, 0, 30, 12, 30, { sway: 3 });
  },
  low(builder: Builder, variant: string) {
    const style = variant.replace(/\d$/, '');
    bushBlob(builder, style, FOL.leaves[style as keyof typeof FOL.leaves] ?? FOL.leaves.green, 1);
  },
};

function bushBlob(builder: Builder, style: string, tints: readonly number[], count: number) {
  const surf = BUSH_SURF[style] ?? 'foliage';
  for (let index = 0; index < count; index++) {
    const angle = (index / count) * 6.28 + range(builder, 0, 1), radius = count > 1 && index ? 9 : 0, sz = count > 1 ? range(builder, 18, 26) : 36;
    builder.add(surf, builder.U.blobs[index % 4], Math.cos(angle) * radius, sz * 0.4, Math.sin(angle) * radius, sz, sz * 0.75, sz, { tint: pick(builder, tints), sway: 3, paint: true });
    if (style === 'snow') builder.add('snow', builder.U.dome, Math.cos(angle) * radius, sz * 0.55, Math.sin(angle) * radius, sz * 0.8, sz * 0.3, sz * 0.8, { sway: 3 });
  }
}

// ---------- decor ----------

/** Tree stump with a pale cut face. */
export const stump = {
  name: 'stump', lod: 'small', spin: true,
  model(builder: Builder) {
    builder.add('bark', builder.U.taper, 0, 3.5, 0, 9, 7, 9);
    builder.cyl('wood', 0, 7, 0, 3.3, 0.4, { tint: swatch.sand800, cast: false });
    builder.beam('bark', 2, 0.5, 0, 9, 0.4, 3, 1.6, { cast: false });
  },
};

/** Fallen log with branch stubs. */
export const log = {
  name: 'log', lod: 'small', spin: true,
  model(builder: Builder) {
    builder.add('bark', builder.U.cyl8, 0, 3.4, 0, 7, 42, 7, { rz: Math.PI / 2 });
    for (const posX of [-10, 6, 14]) builder.beam('bark', posX, 4, 0, posX + 3, 9, 4, 1.2, { cast: false });
    builder.cyl('wood', 21.2, 0, 0, 3, 0.4, { tint: swatch.sand749, cast: false });
  },
};

/** Tuft of grass blades. */
export const grass = {
  name: 'grass', lod: 'small', cast: false, spin: true, variant: (placement: Placement) => `g${Math.floor(placement.rnd.next() * 2)}`,
  model(builder: Builder) {
    const tint = pick(builder, [swatch.sand755, swatch.khaki692, swatch.sand786, swatch.sage664]);
    for (let index = 0; index < 7; index++) {
      const localHeight = range(builder, 6, 13);
      builder.add(
        'dry', builder.U.blade, range(builder, -4, 4), localHeight / 2, range(builder, -4, 4), 1.6, localHeight,
        1.6, { rx: range(builder, -0.35, 0.35), rz: range(builder, -0.35, 0.35), tint, sway: 2 }
      );
    }
  },
};

/** Wildflowers: grass with coloured heads. */
export const flowers = {
  name: 'flowers', lod: 'small', cast: false, spin: true, variant: (placement: Placement) => `f${Math.floor(placement.rnd.next() * 3)}`,
  model(builder: Builder) {
    const head = pick(builder, [swatch.yellow853, swatch.pink613, swatch.smoke933, swatch.violet622]);
    for (let index = 0; index < 8; index++) {
      const posX = range(builder, -6, 6), posZ = range(builder, -6, 6), localHeight = range(builder, 5, 10);
      builder.add('foliage', builder.U.blade, posX, localHeight / 2, posZ, 1, localHeight, 1, { tint: swatch.lime593, sway: 2 });
      builder.add('foliage', builder.U.ball6, posX, localHeight, posZ, 2.2, 1.6, 2.2, { tint: head, sway: 2 });
    }
  },
};

/** Reeds at the water's edge: tall blades and cattails. */
export const reeds = {
  name: 'reeds', lod: 'small', cast: false, spin: true,
  model(builder: Builder) {
    for (let index = 0; index < 12; index++) {
      const posX = range(builder, -7, 7), posZ = range(builder, -7, 7), localHeight = range(builder, 14, 26);
      builder.add('dry', builder.U.blade, posX, localHeight / 2, posZ, 1.4, localHeight, 1.4, { tint: swatch.yellow671, sway: 4, rx: range(builder, -0.15, 0.15) });
      if (chance(builder, 0.35)) builder.add('bark', builder.U.cyl8, posX, localHeight * 0.85, posZ, 1.6, 4, 1.6, { tint: swatch.umber513, sway: 4 });
    }
  },
};

/** Nature obstacle kinds and decor. */
export const NATURE = { rock, cliff, boulder, mesa, icewall, tree, bush };
export const NATURE_DECOR = { stump, log, grass, flowers, reeds };
