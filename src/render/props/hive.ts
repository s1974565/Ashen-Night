import type * as Three from 'three';
import type { Builder } from './builder.ts';
import type { Template } from './templates.ts';
import type { ObstacleShape, DecorShape, Placement, InstanceModel } from './place.ts';
// The swarm's own land: walls, mounds and spires of overlapping shell, eggs, arches of ribs, rows of plates to hide behind, and what lies
// between them. Grown, not built: every shape is a tube or a stack of tiers with a sway of its own, a few variants each.
import { PROPS } from '../../config/index.ts';
import { valueNoise } from '../../core/noise.ts';
import { pick, range, chance } from './parts.ts';

interface ShellOptions { seed: number; tiers: number; plates: number; cols: number; waist: (height: number) => number; sway: number }
interface TubeOptions { path: (progress: number) => number[]; radius: (progress: number) => number; steps: number; sides: number }

const hive = PROPS.hive, TAU = Math.PI * 2;
const isLow = (builder: Builder) => builder.ctx.quality?.name === 'low';

// ---------- shapes ----------

/** Geometry from rings of points (each `sides` long, closed) and the rows [a, b] of rings with a skin between them. */
function skin(THREE: typeof Three, rings: number[][][], rows: number[][], sides: number) {
  const geometry = new THREE.BufferGeometry(), idx: number[] = [];
  for (const [angle, color] of rows) for (let index = 0; index < sides; index++) {
    const step = (index + 1) % sides, a0 = angle * sides + index, a1 = angle * sides + step, c0 = color * sides + index, c1 = color * sides + step;
    idx.push(a0, c0, a1, a1, c0, c1);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(rings.flat(2), 3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A body of overlapping scales like a pine cone's turned over: 1 high, about 1 wide at the foot. waist(t): its radius (1: the foot's) at
 * height t; every one of the `tiers` has `plates` of them, `cols` faces wide with a keel down the middle, each hanging over the tier below;
 * sway: how far the top wanders; core: the flesh's share of the radius. Nothing closes the gap under the scales: what is inside (see grown) shines through.
 */
function shellGeometry(THREE: typeof Three, { seed, tiers, plates, cols, waist, sway }: ShellOptions) {
  const pos: number[] = [], idx: number[] = [], noise = (posX: number, posY: number) => valueNoise(posX * 1.7 + seed * 5.3, posY * 2.3 + seed, seed) - 0.5;
  const point = (angle: number, posY: number, radius: number) => {
    const offset = radius * 0.5 * (1 + 0.3 * noise(Math.cos(angle) + 3, Math.sin(angle) + posY * 2)), bend = posY * posY * sway;
    pos.push(Math.cos(angle) * offset + Math.cos(seed * 2.4) * bend, posY, Math.sin(angle) * offset + Math.sin(seed * 2.4) * bend);
  };
  /** Faces between a row of points and the next one. */
  const band = (row: number, next: number) => {
    for (let index = 0; index < cols; index++) idx.push(row + index, next + index, row + index + 1, row + index + 1, next + index, next + index + 1);
  };
  const height = 1 / tiers, row = cols + 1;
  for (let progress = 0; progress < tiers; progress++) for (let localPoint = 0; localPoint < plates; localPoint++) {
    const y0 = progress * height, middle = ((localPoint + (progress % 2) / 2 + 0.12 * noise(localPoint, progress)) / plates) * TAU, lift = height * noise(localPoint * 3, progress * 5) * 0.3, count = pos.length / 3;
    // [height, radius] of its rows: the lip, the belly, where the next tier covers it
    for (const [posY, radius, hang] of [[0, 1.16, 1], [0.5, 1.12, 0.2], [1.12, 0.8, 0]]) {
      for (let index = 0; index <= cols; index++) {
        const along = (index / cols) * 2 - 1, up = y0 + posY * height + lift;
        point(middle + (along * 1.12 * Math.PI) / plates, up - hang * height * 0.42 * (1 - along * along), waist(Math.min(1, Math.max(0, up))) * (radius - 0.17 * Math.abs(along) ** 1.4));
      }
    }
    band(count, count + row);
    band(count + row, count + row * 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

/** A tube along path(t) -> [x, y] in the XY plane, radius(t) thick, t from 0 to 1. */
function tubeGeometry(THREE: typeof Three, { path, radius, steps, sides }: TubeOptions) {
  const rings = [], rows = [];
  for (let side = 0; side <= steps; side++) {
    const progress = side / steps, [posX, posY] = path(progress), [x0, y0] = path(Math.max(0, progress - 0.01)), [x1, y1] = path(Math.min(1, progress + 0.01));
    const length = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (y1 - y0) / length, ny = -(x1 - x0) / length, localRadius = radius(progress);
    rings.push(Array.from({ length: sides }, (_, index) => {
      const angle = (index / sides) * TAU;
      return [posX + nx * Math.cos(angle) * localRadius, posY + ny * Math.cos(angle) * localRadius, Math.sin(angle) * localRadius];
    }));
    if (side) rows.push([side - 1, side]);
  }
  return skin(THREE, rings, rows, sides);
}

const SHELLS = {
  wall: { tiers: 6, plates: 7, cols: 4, sway: 0.14, core: 0.45, waist: (progress: number) => 1.1 - 0.62 * progress ** 1.6 },
  mound: { tiers: 3, plates: 6, cols: 3, sway: 0.06, core: 0.45, waist: (progress: number) => 1.08 * Math.sqrt(1 - progress * progress * 0.9) },
  spire: { tiers: 9, plates: 5, cols: 2, sway: 0.22, core: 0.35, waist: (progress: number) => 1.25 - 1.05 * Math.sqrt(progress) + 0.28 * Math.sin(progress * 9) * (1 - progress) },
};
const VARIANTS = 4;

/** One of the variants of a shell, fewer tiers and sides on 'low'. */
function shell(builder: Builder, kind: keyof typeof SHELLS, variant: number, low: boolean) {
  const localShell = SHELLS[kind], thin = low ? { tiers: Math.ceil(localShell.tiers * 0.7), plates: localShell.plates - 1, cols: Math.min(3, localShell.cols) } : {};
  return builder.template(`hive:${kind}${variant}${low ? 'L' : ''}`, (THREE) => shellGeometry(THREE, { ...localShell, ...thin, seed: variant + 1 }));
}

/** The glowing flesh inside a shell. */
const core = (builder: Builder, kind: keyof typeof SHELLS, variant: number) => builder.template(`hive:core${kind}${variant}`, (THREE) => tubeGeometry(THREE, {
  path: (progress: number) => [progress * progress * SHELLS[kind].sway, progress * 0.97], radius: (progress: number) => SHELLS[kind].waist(progress) * SHELLS[kind].core * (progress < 1 ? 1 : 0.1), steps: 5, sides: 8,
}));

/** A shell with its flesh, w wide, h high and d deep, standing at (x, z) a little in the ground. */
function grown(
  builder: Builder, kind: keyof typeof SHELLS, posX: number, posZ: number, width: number, height: number,
  depth: number,
  { variant = Math.floor(builder.rand() * VARIANTS), low = isLow(builder), ry = range(builder, 0, TAU), tint }: { variant?: number; low?: boolean; ry?: number; tint?: number } = {}
) {
  builder.add('chitin', shell(builder, kind, variant, low), posX, -height * 0.02, posZ, width, height, depth, { ry, tint });
  builder.add('hiveGlow', core(builder, kind, variant), posX, -height * 0.02, posZ, width, height, depth, { ry: ry - (variant + 1) * 2.4, cast: false });
}

/** A thorn 1 long that bends toward +X, thick end down. */
const thorn = (builder: Builder) => builder.template('hive:thorn', (THREE) => tubeGeometry(THREE, {
  path: (progress: number) => [0.34 * progress * progress, progress], radius: (progress: number) => 0.075 * (1 - progress) + 0.002, ...(isLow(builder) ? { steps: 3, sides: 3 } : { steps: 5, sides: 5 }),
}));

/** A root 1 long that creeps along +X and dives at both ends. */
const creeper = (builder: Builder) => builder.template('hive:root', (THREE) => tubeGeometry(THREE, {
  path: (progress: number) => [
    progress - 0.5, 0.07 * Math.sin(progress * Math.PI) + 0.05 * Math.sin(progress * 11)
  ], radius: (progress: number) => 0.055 * (1 - 0.8 * progress), ...(isLow(builder) ? { steps: 6, sides: 4 } : { steps: 9, sides: 5 }),
}));

const tone = (builder: Builder) => pick(builder, hive.tones);

/** Thorns around a shell of radius R whose lips are at heights `at`, leaning outward. */
function thorns(builder: Builder, radius: number, at: number[][], len: number) {
  for (const [posY, localRadius] of at) {
    const angle = range(builder, 0, TAU), length = len * range(builder, 0.7, 1.2);
    builder.sub(
      Math.cos(angle) * radius * localRadius, posY, Math.sin(angle) * radius * localRadius, -angle,
      () => builder.add('chitin', thorn(builder), 0, 0, 0, length, length, length, { rz: -0.7, tint: hive.tones[1] })
    );
  }
}

/** Roots that run out from the foot of something of radius R. */
function roots(builder: Builder, radius: number, count: number) {
  for (let index = 0; index < count; index++) {
    const angle = range(builder, 0, TAU), length = radius * range(builder, 0.8, 1.4), distance = radius * 0.7 + length / 2;
    builder.add('sinew', creeper(builder), Math.cos(angle) * distance, 0, Math.sin(angle) * distance, length, length * 1.3, length * 1.6, { ry: -angle, tint: tone(builder) });
  }
}

// ---------- merged: walls, mounds, plates ----------

/** A stretch of wall: one great shell with lesser ones grown against it, thorns on its lips. */
export function hiveWall(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  grown(builder, 'wall', 0, 0, halfWidth * 2.1, height * 1.06, halfDepth * 2.1, { tint: tone(builder) });
  for (let index = 0; index < (isLow(builder) ? 1 : 2); index++) {
    const angle = range(builder, 0, TAU), scale = range(builder, 0.5, 0.72);
    grown(
      builder, 'wall', Math.cos(angle) * halfWidth * 0.62, Math.sin(angle) * halfDepth * 0.62,
      halfWidth * 2 * scale, height * range(builder, 0.5, 0.82), halfDepth * 2 * scale, { tint: tone(builder) }
    );
  }
  thorns(builder, halfWidth, [[height * 0.6, 0.62], [height * 0.8, 0.44], [height * 0.95, 0.2]], height * 0.26);
  roots(builder, halfWidth, isLow(builder) ? 1 : 3);
}

/** A low mound of plates (rocks and boulders of the hive). */
export function hiveMound(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  grown(builder, 'mound', 0, 0, halfWidth * 2.1, height * 1.05, halfDepth * 2.1, { tint: tone(builder) });
  if (chance(builder, 0.6)) {
    const angle = range(builder, 0, TAU);
    grown(builder, 'mound', Math.cos(angle) * halfWidth * 0.8, Math.sin(angle) * halfDepth * 0.8, halfWidth, height * 0.6, halfDepth, { tint: tone(builder) });
  }
  thorns(builder, halfWidth, [[height * 0.5, 0.75], [height * 0.75, 0.4]], height * 0.45);
  roots(builder, halfWidth, isLow(builder) ? 1 : 2);
}

/** Plates in a row like a back that is half buried, a thorn on every other one. */
function scutes(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  const count = Math.max(2, Math.round((halfWidth * 2) / 17)), step = (halfWidth * 2) / count;
  for (let index = 0; index < count; index++) {
    const posX = -halfWidth + step * (index + 0.5), scale = range(builder, 0.85, 1.1);
    builder.add('chitin', builder.U.dome, posX, -2, 0, step * 1.7, (height + 2) * 2 * scale, halfDepth * 2.6, { rz: 0.16, tint: tone(builder) });
    if (index % 2) builder.add('chitin', thorn(builder), posX, height * 0.8, 0, height, height, height, { tint: hive.tones[1] });
  }
}

// ---------- instanced ----------

/** A leaning spire with holes that shine dimly. */
const spire = {
  name: 'spire', lod: 'tree', ref: () => hive.spire, spin: true, variant: (placement: Placement) => `v${Math.floor(placement.rnd.next() * VARIANTS)}`,
  tint: (placement: Placement) => hive.tones[Math.floor(placement.rnd.next() * hive.tones.length)],
  model: (builder: Builder, variant: string) => spireModel(builder, Number(variant.slice(1)), isLow(builder)),
  low: (builder: Builder, variant: string) => spireModel(builder, Number(variant.slice(1)), true),
};

function spireModel(builder: Builder, variant: number, low: boolean) {
  const { W: halfWidth, H: height } = hive.spire;
  grown(builder, 'spire', 0, 0, halfWidth * 2, height, halfWidth * 2, { variant, low, ry: 0 });
  const lean = SHELLS.spire.sway * halfWidth * 2, seed = variant + 1;
  for (let index = 0; index < (low ? 4 : 9); index++) {
    const progress = range(builder, 0.2, 0.8), angle = range(builder, 0, TAU), radius = halfWidth * SHELLS.spire.waist(progress) * 0.92, bend = progress * progress * lean, size = range(builder, 7, 12) * (1.2 - progress);
    builder.add('hiveGlow', builder.U.ball6, Math.cos(angle) * radius + Math.cos(seed * 2.4) * bend, height * progress, Math.sin(angle) * radius + Math.sin(seed * 2.4) * bend, size, size * 1.8, size,
      { cast: false, paint: true });
  }
  if (!low) roots(builder, halfWidth, 4);
}

/** A heap of eggs, some of them near hatching. */
const eggs = {
  name: 'eggs', lod: 'bush', ref: () => hive.eggs, spin: true, variant: (placement: Placement) => `v${Math.floor(placement.rnd.next() * VARIANTS)}`,
  model: (builder: Builder, variant: string) => eggHeap(builder, hive.eggs.W, hive.eggs.H, 6, isLow(builder) ? builder.U.ball6 : builder.U.ball),
  low: (builder: Builder) => eggHeap(builder, hive.eggs.W, hive.eggs.H, 4, builder.U.ball6),
};

function eggHeap(builder: Builder, radius: number, height: number, count: number, ball: Template) {
  for (let index = 0; index < count; index++) {
    const angle = (index / (count - 1)) * TAU + range(builder, -0.3, 0.3), distance = index ? radius * 0.62 : 0, scale = index ? range(builder, 0.6, 0.85) : 1, width = radius * 0.95 * scale;
    const posX = Math.cos(angle) * distance, posZ = Math.sin(angle) * distance, lean = { rx: Math.sin(angle) * 0.25 * (index ? 1 : 0), rz: -Math.cos(angle) * 0.25 * (index ? 1 : 0) };
    builder.add('eggshell', ball, posX, height * 0.42 * scale, posZ, width, height * scale, width, { ...lean, tint: pick(builder, hive.shells) });
    if (index % 2 === 0) builder.add('broodGlow', builder.U.ball6, posX, height * 0.62 * scale, posZ, width * 0.72, height * 0.66 * scale, width * 0.72, { ...lean, cast: false });
  }
  builder.add('resin', builder.U.ball6, 0, 0, 0, radius * 2.3, 3, radius * 2.1, { cast: false });
}

/** Half an arch: a rib that swings out and then over the way (+X), barbs down its back. */
const rib = {
  name: 'rib', lod: 'tree', ref: () => hive.rib,
  model: (builder: Builder) => ribModel(builder, isLow(builder) ? 14 : 22, isLow(builder) ? 6 : 8), low: (builder: Builder) => ribModel(builder, 10, 5),
};

const ribPath = (progress: number) => {
  const { H: height, reach, belly } = hive.rib, angle = progress * Math.PI * 0.5;
  return [reach * (1 - Math.cos(angle)) ** 1.15 - belly * Math.sin(progress * Math.PI) * (1 - progress), height * Math.sin(angle)];
};

function ribModel(builder: Builder, steps: number, sides: number) {
  const { W: halfWidth } = hive.rib, geo = builder.template(`hive:rib${steps}`, (THREE) => tubeGeometry(THREE, {
    path: ribPath, radius: (progress: number) => halfWidth * (1.05 - 0.75 * progress) * (Math.round(progress * steps) % 2 ? 0.94 : 1.12), steps, sides,
  }));
  builder.add('chitin', geo, 0, -4, 0, 1, 1, 1, { tint: hive.bone });
  for (let index = 1; index < 6; index++) {
    const progress = index * 0.14, [posX, posY] = ribPath(progress), length = 46 * (1 - progress * 0.6);
    builder.add('chitin', thorn(builder), posX - halfWidth * 0.5, posY, 0, length, length, length, { ry: Math.PI, rz: 0.9 - progress, tint: hive.tones[1] });
  }
  grown(builder, 'mound', 0, 0, halfWidth * 4, 44, halfWidth * 4, { variant: 0, low: sides < 8, ry: 0 });
  roots(builder, halfWidth * 2, isLow(builder) ? 2 : 4);
}

// ---------- rubble ----------

/** One broken plate lying at (x, z), s long. */
const plate = (builder: Builder, surface: string, posX: number, posY: number, posZ: number, side: number, tint: number) => builder.add(surface, builder.U.dome, posX, posY, posZ, side, side * 0.35, side * 0.7,
  { rx: range(builder, -0.5, 0.5), ry: range(builder, 0, TAU), rz: range(builder, -0.5, 0.5), tint });

/** Plates in a heap over spilled resin; fall: { a, len }: something tall leaves plates all along its way down. */
export function hiveRubble(builder: Builder, kind: string, halfWidth: number, halfDepth: number, height: number, fall: { a: number; len: number } | null) {
  const burst = kind === 'eggs', surface = burst ? 'eggshell' : 'chitin', tints = burst ? hive.shells : hive.tones;
  builder.add('resin', pick(builder, builder.U.blobs), 0, 0, 0, halfWidth * 2.4, 4, halfDepth * 2.4, { cast: false });
  if (!burst) builder.add('chitin', shell(builder, 'mound', 1, true), 0, -height * 0.1, 0, halfWidth * 1.7, height * 1.1, halfDepth * 1.7, { tint: hive.tones[1] });
  for (let index = 0, count = Math.min(16, 5 + Math.round((halfWidth * halfDepth) / 400)); index < count; index++) {
    const scale = range(builder, 0.3, 0.6) * Math.min(halfWidth + halfDepth, 90) * (burst ? 0.6 : 0.8);
    plate(builder, surface, range(builder, -1, 1) * halfWidth, burst ? 1 : height * 0.15, range(builder, -1, 1) * halfDepth, scale, pick(builder, tints));
  }
  if (!fall || !['pillar', 'spire', 'rib'].includes(kind)) return;
  for (let progress = 0.2; progress < 0.95; progress += 0.09) {
    const distance = fall.len * progress;
    plate(
      builder, 'chitin', Math.cos(fall.a) * distance + range(builder, -8, 8), 1,
      Math.sin(fall.a) * distance + range(builder, -8, 8),
      halfWidth * range(builder, 0.8, 1.5) * (1.2 - progress), tone(builder)
    );
  }
}

export const HIVE = { spire, eggs, rib, scutes };

// ---------- decor ----------

const small = (name: string, model: (builder: Builder) => void, options: Partial<InstanceModel<DecorShape>> = {}) => ({
  name, lod: 'small', spin: true, cast: false,
  variant: (placement: Placement) => `v${Math.floor(placement.rnd.next() * 3)}`, model, ...options
});

/** Two or three small eggs. */
const egg = small('egg', (builder) => {
  for (let index = 0; index < 3; index++) {
    const angle = index * 2.2 + range(builder, 0, 0.6), scale = range(builder, 0.6, 1);
    builder.add(
      'eggshell', builder.U.ball6, Math.cos(angle) * 7, 5 * scale, Math.sin(angle) * 7, 10 * scale, 14 * scale,
      10 * scale, { rx: range(builder, -0.3, 0.3), tint: pick(builder, hive.shells) }
    );
  }
});

/** A pool of resin with a skin of its own. */
const resin = small('resin', (builder) => {
  builder.add('resin', pick(builder, builder.U.blobs), 0, 0, 0, 46, 5, 34, { ry: range(builder, 0, TAU) });
  builder.add('resin', pick(builder, builder.U.blobs), range(builder, 14, 24), 0, range(builder, -14, 14), 24, 4, 20, {});
});

const root = small('root', (second) => {
  for (let index = 0; index < 3; index++) {
    const length = range(second, 60, 110);
    second.add('sinew', creeper(second), range(second, -14, 14), -1, (index - 1) * 9, length, length * 0.9, length * 0.9, { ry: range(second, -0.7, 0.7), tint: tone(second) });
  }
});

/** The shed shell of a machine-sized insect: empty plates and legs drawn up. */
const husk = small('husk', (builder) => {
  for (let index = 0; index < 3; index++) builder.add('eggshell', builder.U.dome, (index - 1) * 11, 1, 0, 17 - index * 2, 20 - index * 3, 18 - index * 2, { rz: 0.2, tint: hive.husk });
  for (const side of [-1, 1]) for (let index = 0; index < 3; index++) {
    builder.add('eggshell', thorn(builder), (index - 1) * 9, 2, side * 7, 22, 22, 22, { ry: side * -1.57, rz: -0.9, tint: hive.husk });
  }
});

export const HIVE_DECOR = { egg, resin, root, husk };
