// Banks of ash against what stands on a land where it has settled (`settled` of a place, config/render.js; numbers: PROPS.settled): low mounds at the foot of walls, cars and rocks,
// most of them in the lee, and the layer on roofs. Each belongs to the slot of what it lies on or against and goes with it.
import { PROPS } from '../../config/index.js';
import { hash2, valueNoise } from '../../core/noise.js';
import { sampleGrid } from '../../sim/terrain.js';
import { lerp, smoothstep } from '../../core/math.js';

const { drifts: D, layer: L } = PROPS.settled, NOT = new Set(D.not), SPOKES = 14, RINGS = 5;

/** A bank 1 wide, long and high, steepest halfway down and running out flat, so that its edge is not to be seen on ground that ash covers as well. */
function bank(THREE) {
  const at = [0, 1, 0], index = [];
  for (let r = 1; r <= RINGS; r++) for (let s = 0; s < SPOKES; s++) {
    const a = (s / SPOKES) * Math.PI * 2, d = r / RINGS, uneven = 0.5 + 0.09 * Math.sin(a * 3 + 1) * d;
    at.push(Math.cos(a) * d * uneven, (1 - d * d) ** 2, Math.sin(a) * d * uneven);
    const row = 1 + (r - 1) * SPOKES, next = (s + 1) % SPOKES, up = row - SPOKES;
    if (r === 1) index.push(0, row + next, row + s);
    else index.push(up + s, row + next, row + s, up + s, up + next, row + next);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
}

const LAYERS = 4; // shapes of a layer on a roof
/** One of them, on one slope: 1 long (x), 1 from the ridge (-z) to the eaves (+z) and 1 thick, soft at its edges, uneven, and all but the first bare in a streak where it has slid off. */
const layer = (kind) => (THREE) => {
  const NX = 16, NZ = 8, at = [], index = [], slid = (kind * 0.37 + 0.2) % 0.8 + 0.1, from = kind === 0 ? 9 : 0.15 + kind * 0.16;
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const u = i / NX, v = j / NZ, rim = Math.min(u, 1 - u, 1 - v) * 9, n = valueNoise(u * 5 + kind * 9, v * 3.4, 31), gone = v > from ? 1 - smoothstep(0.03, 0.09, Math.abs(u - slid - (n - 0.5) * 0.08)) : 0;
    const edge = rim < 1e-6; // straight down to the roof
    at.push(u - 0.5 + (edge ? 0 : (n - 0.5) * 0.03), edge ? -0.25 : (0.55 + 0.45 * smoothstep(0, 1, rim) + (n - 0.5) * 0.55) * (1 - gone) - gone * 0.4, v - 0.5);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
};

/** Ash on a slope of a roof in the current frame, where ash has settled: `long` along x, from the ridge at [y, z] down to the eaves at [y, z]. */
export function ashOnSlope(b, long, [y0, z0], [y1, z1]) {
  const settled = b.ctx.env?.look?.B?.settled;
  if (!settled) return;
  const kind = Math.floor(b.rand() * LAYERS), way = Math.sign(z1 - z0), dy = y0 - y1, dz = Math.abs(z1 - z0), run = Math.hypot(dy, dz), k = (run + L.over) / run;
  b.sub(0, 0, 0, way < 0 ? Math.PI : 0, () => b.add('drift', b.template(`ashlayer${kind}`, layer(kind)), 0, y0 - (dy * k) / 2, way * z0 + (dz * k) / 2, long + L.over * 2, L.roof, run * k,
    { rx: Math.atan2(dy, dz), tint: settled.color, cast: false }));
}

/** The same on a flat roof 2W × 2D at height y. */
export function ashOnFlat(b, W, D, y) {
  const settled = b.ctx.env?.look?.B?.settled;
  if (settled) b.add('drift', b.template('ashlayer0', layer(0)), 0, y, 0, W * 2, L.flat, D * 2, { tint: settled.color, cast: false });
}

/** A heap of it against something that stands on a roof, at local (x, y, z). */
export function ashHeap(b, x, y, z, wide, high) {
  const settled = b.ctx.env?.look?.B?.settled;
  if (settled) b.add('drift', b.template('drift', bank), x, y, z, wide, high, wide, { tint: settled.color, cast: false });
}

/** The sides of an obstacle as [outward x, y, distance from its middle, half length]; a round one has six. */
function sidesOf(o) {
  if (o.shape !== 'box') return Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + (o.rot || 0); return [Math.cos(a), Math.sin(a), o.r * 0.82, o.r * 0.55]; });
  const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0);
  return [[c, s, o.hw, o.hh], [-c, -s, o.hw, o.hh], [-s, c, o.hh, o.hw], [s, -c, o.hh, o.hw]];
}

/** records: of place.js. */
export function buildDrifts({ ctx, b, map, chunkOf }, records, { color, banks = D.grown }) {
  const [wx, wy] = map.weather?.wind ?? [1, 0], w = Math.hypot(wx, wy) || 1;
  const T = b.template('drift', bank);
  for (const { o, slot, base, H } of records) {
    const size = o.shape === 'box' ? Math.max(o.hw, o.hh) : o.r;
    if (NOT.has(o.kind) || size < D.r[0] || size > D.r[1]) continue;
    sidesOf(o).forEach(([nx, ny, off, half], side) => {
      const lee = (nx * wx + ny * wy) / w, pieces = Math.max(1, Math.round((half * 2) / D.piece)), one = (half * 2) / pieces;
      for (let i = 0; i < pieces; i++) {
        const rnd = (k) => hash2((o.id ?? 0) * 7 + side, i * 13 + k, 71);
        if (rnd(0) > lerp(D.luff, D.lee, lee * 0.5 + 0.5)) continue;
        const along = -half + (i + 0.5 + (rnd(1) - 0.5) * 0.4) * one, x = o.x + nx * off - ny * along, y = o.y + ny * off + nx * along;
        if (map.growth && sampleGrid(map.growth, x, y) > banks) continue;
        const ground = ctx.heightAt(x, y);
        if (Math.max(...[[16, 0], [-16, 0], [0, 16], [0, -16]].map(([dx, dy]) => Math.abs(ctx.heightAt(x + dx, y + dy) - ground))) > D.level || Math.abs(ground - base) > D.level * 1.5) continue; // no bank holds on a slope
        const long = Math.max(16, one * lerp(...D.along, rnd(2))), wide = Math.min(lerp(...D.wide, rnd(3)), size * 1.6), high = Math.min(lerp(...D.high, rnd(4)) * lerp(0.7, 1.15, lee * 0.5 + 0.5), H * 0.45);
        b.begin(x, ground - 0.4, y, -Math.atan2(ny, nx) + (rnd(5) - 0.5) * 0.3, { chunk: chunkOf(o.x, o.y), pid: slot, seed: (o.id ?? 0) * 31 + side * 7 + i, cast: false });
        b.add('drift', T, 0, 0, 0, wide, high, long * 1.4, { tint: color });
      }
    });
  }
}
