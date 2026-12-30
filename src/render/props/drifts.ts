import type * as Three from 'three';
import type { Obstacle } from '../../sim/terrain.ts';
import type { Builder } from './builder.ts';
import type { Settled } from './shader.ts';
import type { PropRecord, PropSite } from './place.ts';
// Banks of ash against what stands on a land where it has settled (`settled` of a place, config/presentation/render.ts; numbers: PROPS.settled): low mounds at the foot of walls, cars and rocks,
// most of them in the lee, and the layer on roofs. Each belongs to the slot of what it lies on or against and goes with it.
import { PROPS } from '../../config/index.ts';
import { hash2, valueNoise } from '../../core/noise.ts';
import { sampleGrid } from '../../sim/terrain.ts';
import { lerp, smoothstep } from '../../core/math.ts';

const { drifts, layer: sceneLayer } = PROPS.settled, NOT = new Set(drifts.not), SPOKES = 14, RINGS = 5;

/** A bank 1 wide, long and high, steepest halfway down and running out flat, so that its edge is not to be seen on ground that ash covers as well. */
function bank(THREE: typeof Three) {
  const at = [0, 1, 0], index: number[] = [];
  for (let ring = 1; ring <= RINGS; ring++) for (let side = 0; side < SPOKES; side++) {
    const angle = (side / SPOKES) * Math.PI * 2, distance = ring / RINGS, uneven = 0.5 + 0.09 * Math.sin(angle * 3 + 1) * distance;
    at.push(Math.cos(angle) * distance * uneven, (1 - distance * distance) ** 2, Math.sin(angle) * distance * uneven);
    const row = 1 + (ring - 1) * SPOKES, next = (side + 1) % SPOKES, up = row - SPOKES;
    if (ring === 1) index.push(0, row + next, row + side);
    else index.push(up + side, row + next, row + side, up + side, up + next, row + next);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  return geometry;
}

const LAYERS = 4; // shapes of a layer on a roof
/** One of them, on one slope: 1 long (x), 1 from the ridge (-z) to the eaves (+z) and 1 thick, soft at its edges, uneven, and all but the first bare in a streak where it has slid off. */
const layer = (kind: number) => (THREE: typeof Three) => {
  const NX = 16, NZ = 8, at: number[] = [], index: number[] = [], slid = (kind * 0.37 + 0.2) % 0.8 + 0.1, from = kind === 0 ? 9 : 0.15 + kind * 0.16;
  for (let row = 0; row <= NZ; row++) for (let localIndex = 0; localIndex <= NX; localIndex++) {
    const along = localIndex / NX, across = row / NZ, rim = Math.min(along, 1 - along, 1 - across) * 9, noise = valueNoise(along * 5 + kind * 9, across * 3.4, 31), gone = across > from ? 1 - smoothstep(0.03, 0.09, Math.abs(along - slid - (noise - 0.5) * 0.08)) : 0;
    const edge = rim < 1e-6; // straight down to the roof
    at.push(along - 0.5 + (edge ? 0 : (noise - 0.5) * 0.03), edge ? -0.25 : (0.55 + 0.45 * smoothstep(0, 1, rim) + (noise - 0.5) * 0.55) * (1 - gone) - gone * 0.4, across - 0.5);
  }
  for (let row = 0; row < NZ; row++) for (let localIndex = 0; localIndex < NX; localIndex++) {
    const nearLeft = row * (NX + 1) + localIndex, nearRight = nearLeft + 1, farLeft = nearLeft + NX + 1, farRight = farLeft + 1;
    index.push(nearLeft, farLeft, nearRight, nearRight, farLeft, farRight);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  return geometry;
};

/** Ash on a slope of a roof in the current frame, where ash has settled: `long` along x, from the ridge at [y, z] down to the eaves at [y, z]. */
export function ashOnSlope(builder: Builder, long: number, [y0, z0]: readonly number[], [y1, z1]: readonly number[]) {
  const settled = builder.ctx.env?.look?.B?.settled;
  if (!settled) return;
  const kind = Math.floor(builder.rand() * LAYERS), way = Math.sign(z1 - z0), dy = y0 - y1, dz = Math.abs(z1 - z0), run = Math.hypot(dy, dz), offset = (run + sceneLayer.over) / run;
  builder.sub(0, 0, 0, way < 0 ? Math.PI : 0, () => builder.add('drift', builder.template(`ashlayer${kind}`, layer(kind)), 0, y0 - (dy * offset) / 2, way * z0 + (dz * offset) / 2, long + sceneLayer.over * 2, sceneLayer.roof, run * offset,
    { rx: Math.atan2(dy, dz), tint: settled.color, cast: false }));
}

/** The same on a flat roof 2W × 2D at height y. */
export function ashOnFlat(builder: Builder, halfWidth: number, halfDepth: number, posY: number) {
  const settled = builder.ctx.env?.look?.B?.settled;
  if (settled) builder.add('drift', builder.template('ashlayer0', layer(0)), 0, posY, 0, halfWidth * 2, sceneLayer.flat, halfDepth * 2, { tint: settled.color, cast: false });
}

/** A heap of it against something that stands on a roof, at local (x, y, z). */
export function ashHeap(builder: Builder, posX: number, posY: number, posZ: number, wide: number, high: number) {
  const settled = builder.ctx.env?.look?.B?.settled;
  if (settled) builder.add('drift', builder.template('drift', bank), posX, posY, posZ, wide, high, wide, { tint: settled.color, cast: false });
}

/** The sides of an obstacle as [outward x, y, distance from its middle, half length]; a round one has six. */
function sidesOf(obstacle: Obstacle) {
  if (obstacle.shape !== 'box') return Array.from(
    { length: 6 },
    (_, index) => { const angle = (index / 6) * Math.PI * 2 + (obstacle.rot || 0); return [Math.cos(angle), Math.sin(angle), obstacle.r * 0.82, obstacle.r * 0.55]; }
  );
  const cosine = Math.cos(obstacle.rot || 0), sine = Math.sin(obstacle.rot || 0);
  return [[cosine, sine, obstacle.hw, obstacle.hh], [-cosine, -sine, obstacle.hw, obstacle.hh], [-sine, cosine, obstacle.hh, obstacle.hw], [sine, -cosine, obstacle.hh, obstacle.hw]];
}

/** records: of place.ts. */
export function buildDrifts({ ctx, b: builder, map, chunkOf }: PropSite, records: PropRecord[], { color, banks = drifts.grown }: Settled) {
  const [wx, wy] = map.weather?.wind ?? [1, 0], windLength = Math.hypot(wx, wy) || 1;
  const template = builder.template('drift', bank);
  for (const { o: obstacle, slot, base, H: height } of records) {
    const size = obstacle.shape === 'box' ? Math.max(obstacle.hw, obstacle.hh) : obstacle.r;
    if (NOT.has(obstacle.kind) || size < drifts.r[0] || size > drifts.r[1]) continue;
    sidesOf(obstacle).forEach(([nx, ny, off, half], side) => {
      const lee = (nx * wx + ny * wy) / windLength, pieces = Math.max(1, Math.round((half * 2) / drifts.piece)), one = (half * 2) / pieces;
      for (let index = 0; index < pieces; index++) {
        const rnd = (seed: number) => hash2((obstacle.id ?? 0) * 7 + side, index * 13 + seed, 71);
        if (rnd(0) > lerp(drifts.luff, drifts.lee, lee * 0.5 + 0.5)) continue;
        const along = -half + (index + 0.5 + (rnd(1) - 0.5) * 0.4) * one, posX = obstacle.x + nx * off - ny * along, posY = obstacle.y + ny * off + nx * along;
        if (map.growth && sampleGrid(map.growth, posX, posY) > banks) continue;
        const ground = ctx.heightAt(posX, posY);
        if (Math.max(...[[16, 0], [-16, 0], [0, 16], [0, -16]].map(([dx, dy]) => Math.abs(ctx.heightAt(posX + dx, posY + dy) - ground))) > drifts.level || Math.abs(ground - base) > drifts.level * 1.5) continue; // no bank holds on a slope
        const long = Math.max(16, one * lerp(...drifts.along, rnd(2))), wide = Math.min(lerp(...drifts.wide, rnd(3)), size * 1.6), high = Math.min(
          lerp(...drifts.high, rnd(4)) * lerp(0.7, 1.15, lee * 0.5 + 0.5), height * 0.45
        );
        builder.begin(
          posX, ground - 0.4, posY, -Math.atan2(ny, nx) + (rnd(5) - 0.5) * 0.3,
          { chunk: chunkOf(obstacle.x, obstacle.y), pid: slot, seed: (obstacle.id ?? 0) * 31 + side * 7 + index, cast: false }
        );
        builder.add('drift', template, 0, 0, 0, wide, high, long * 1.4, { tint: color });
      }
    });
  }
}
