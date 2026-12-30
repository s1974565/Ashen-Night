// The swarm's own land: walls, mounds and spires of overlapping shell, eggs, arches of ribs, rows of plates to hide behind, and what lies
// between them. Grown, not built: every shape is a tube or a stack of tiers with a sway of its own, a few variants each.
import { PROPS } from '../../config/index.js';
import { valueNoise } from '../../core/noise.js';
import { pick, range, chance } from './parts.js';

const H = PROPS.hive, TAU = Math.PI * 2;
const isLow = (b) => b.ctx.quality?.name === 'low';

// ---------- shapes ----------

/** Geometry from rings of points (each `sides` long, closed) and the rows [a, b] of rings with a skin between them. */
function skin(THREE, rings, rows, sides) {
  const g = new THREE.BufferGeometry(), idx = [];
  for (const [a, c] of rows) for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, a0 = a * sides + i, a1 = a * sides + j, c0 = c * sides + i, c1 = c * sides + j;
    idx.push(a0, c0, a1, a1, c0, c1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(rings.flat(2), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * A body of overlapping scales like a pine cone's turned over: 1 high, about 1 wide at the foot. waist(t): its radius (1: the foot's) at
 * height t; every one of the `tiers` has `plates` of them, `cols` faces wide with a keel down the middle, each hanging over the tier below;
 * sway: how far the top wanders; core: the flesh's share of the radius. Nothing closes the gap under the scales: what is inside (see grown) shines through.
 */
function shellGeometry(THREE, { seed, tiers, plates, cols, waist, sway }) {
  const pos = [], idx = [], noise = (x, y) => valueNoise(x * 1.7 + seed * 5.3, y * 2.3 + seed, seed) - 0.5;
  const point = (a, y, r) => {
    const k = r * 0.5 * (1 + 0.3 * noise(Math.cos(a) + 3, Math.sin(a) + y * 2)), bend = y * y * sway;
    pos.push(Math.cos(a) * k + Math.cos(seed * 2.4) * bend, y, Math.sin(a) * k + Math.sin(seed * 2.4) * bend);
  };
  /** Faces between a row of points and the next one. */
  const band = (row, next) => {
    for (let i = 0; i < cols; i++) idx.push(row + i, next + i, row + i + 1, row + i + 1, next + i, next + i + 1);
  };
  const h = 1 / tiers, row = cols + 1;
  for (let t = 0; t < tiers; t++) for (let p = 0; p < plates; p++) {
    const y0 = t * h, middle = ((p + (t % 2) / 2 + 0.12 * noise(p, t)) / plates) * TAU, lift = h * noise(p * 3, t * 5) * 0.3, n = pos.length / 3;
    // [height, radius] of its rows: the lip, the belly, where the next tier covers it
    for (const [y, r, hang] of [[0, 1.16, 1], [0.5, 1.12, 0.2], [1.12, 0.8, 0]]) {
      for (let i = 0; i <= cols; i++) {
        const u = (i / cols) * 2 - 1, up = y0 + y * h + lift;
        point(middle + (u * 1.12 * Math.PI) / plates, up - hang * h * 0.42 * (1 - u * u), waist(Math.min(1, Math.max(0, up))) * (r - 0.17 * Math.abs(u) ** 1.4));
      }
    }
    band(n, n + row);
    band(n + row, n + row * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A tube along path(t) -> [x, y] in the XY plane, radius(t) thick, t from 0 to 1. */
function tubeGeometry(THREE, { path, radius, steps, sides }) {
  const rings = [], rows = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps, [x, y] = path(t), [x0, y0] = path(Math.max(0, t - 0.01)), [x1, y1] = path(Math.min(1, t + 0.01));
    const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (y1 - y0) / l, ny = -(x1 - x0) / l, r = radius(t);
    rings.push(Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * TAU;
      return [x + nx * Math.cos(a) * r, y + ny * Math.cos(a) * r, Math.sin(a) * r];
    }));
    if (s) rows.push([s - 1, s]);
  }
  return skin(THREE, rings, rows, sides);
}

const SHELLS = {
  wall: { tiers: 6, plates: 7, cols: 4, sway: 0.14, core: 0.45, waist: (t) => 1.1 - 0.62 * t ** 1.6 },
  mound: { tiers: 3, plates: 6, cols: 3, sway: 0.06, core: 0.45, waist: (t) => 1.08 * Math.sqrt(1 - t * t * 0.9) },
  spire: { tiers: 9, plates: 5, cols: 2, sway: 0.22, core: 0.35, waist: (t) => 1.25 - 1.05 * Math.sqrt(t) + 0.28 * Math.sin(t * 9) * (1 - t) },
};
const VARIANTS = 4;

/** One of the variants of a shell, fewer tiers and sides on 'low'. */
function shell(b, kind, variant, low) {
  const S = SHELLS[kind], thin = low ? { tiers: Math.ceil(S.tiers * 0.7), plates: S.plates - 1, cols: Math.min(3, S.cols) } : {};
  return b.template(`hive:${kind}${variant}${low ? 'L' : ''}`, (THREE) => shellGeometry(THREE, { ...S, ...thin, seed: variant + 1 }));
}

/** The glowing flesh inside a shell. */
const core = (b, kind, variant) => b.template(`hive:core${kind}${variant}`, (THREE) => tubeGeometry(THREE, {
  path: (t) => [t * t * SHELLS[kind].sway, t * 0.97], radius: (t) => SHELLS[kind].waist(t) * SHELLS[kind].core * (t < 1 ? 1 : 0.1), steps: 5, sides: 8,
}));

/** A shell with its flesh, w wide, h high and d deep, standing at (x, z) a little in the ground. */
function grown(b, kind, x, z, w, h, d, { variant = Math.floor(b.rand() * VARIANTS), low = isLow(b), ry = range(b, 0, TAU), tint } = {}) {
  b.add('chitin', shell(b, kind, variant, low), x, -h * 0.02, z, w, h, d, { ry, tint });
  b.add('hiveGlow', core(b, kind, variant), x, -h * 0.02, z, w, h, d, { ry: ry - (variant + 1) * 2.4, cast: false });
}

/** A thorn 1 long that bends toward +X, thick end down. */
const thorn = (b) => b.template('hive:thorn', (THREE) => tubeGeometry(THREE, {
  path: (t) => [0.34 * t * t, t], radius: (t) => 0.075 * (1 - t) + 0.002, ...(isLow(b) ? { steps: 3, sides: 3 } : { steps: 5, sides: 5 }),
}));

/** A root 1 long that creeps along +X and dives at both ends. */
const creeper = (b) => b.template('hive:root', (THREE) => tubeGeometry(THREE, {
  path: (t) => [t - 0.5, 0.07 * Math.sin(t * Math.PI) + 0.05 * Math.sin(t * 11)], radius: (t) => 0.055 * (1 - 0.8 * t), ...(isLow(b) ? { steps: 6, sides: 4 } : { steps: 9, sides: 5 }),
}));

const tone = (b) => pick(b, H.tones);

/** Thorns around a shell of radius R whose lips are at heights `at`, leaning outward. */
function thorns(b, R, at, len) {
  for (const [y, r] of at) {
    const a = range(b, 0, TAU), l = len * range(b, 0.7, 1.2);
    b.sub(Math.cos(a) * R * r, y, Math.sin(a) * R * r, -a, () => b.add('chitin', thorn(b), 0, 0, 0, l, l, l, { rz: -0.7, tint: H.tones[1] }));
  }
}

/** Roots that run out from the foot of something of radius R. */
function roots(b, R, n) {
  for (let i = 0; i < n; i++) {
    const a = range(b, 0, TAU), l = R * range(b, 0.8, 1.4), d = R * 0.7 + l / 2;
    b.add('sinew', creeper(b), Math.cos(a) * d, 0, Math.sin(a) * d, l, l * 1.3, l * 1.6, { ry: -a, tint: tone(b) });
  }
}

// ---------- merged: walls, mounds, plates ----------

/** A stretch of wall: one great shell with lesser ones grown against it, thorns on its lips. */
export function hiveWall(b, { W, D, H: h }) {
  grown(b, 'wall', 0, 0, W * 2.1, h * 1.06, D * 2.1, { tint: tone(b) });
  for (let i = 0; i < (isLow(b) ? 1 : 2); i++) {
    const a = range(b, 0, TAU), s = range(b, 0.5, 0.72);
    grown(b, 'wall', Math.cos(a) * W * 0.62, Math.sin(a) * D * 0.62, W * 2 * s, h * range(b, 0.5, 0.82), D * 2 * s, { tint: tone(b) });
  }
  thorns(b, W, [[h * 0.6, 0.62], [h * 0.8, 0.44], [h * 0.95, 0.2]], h * 0.26);
  roots(b, W, isLow(b) ? 1 : 3);
}

/** A low mound of plates (rocks and boulders of the hive). */
export function hiveMound(b, { W, D, H: h }) {
  grown(b, 'mound', 0, 0, W * 2.1, h * 1.05, D * 2.1, { tint: tone(b) });
  if (chance(b, 0.6)) {
    const a = range(b, 0, TAU);
    grown(b, 'mound', Math.cos(a) * W * 0.8, Math.sin(a) * D * 0.8, W, h * 0.6, D, { tint: tone(b) });
  }
  thorns(b, W, [[h * 0.5, 0.75], [h * 0.75, 0.4]], h * 0.45);
  roots(b, W, isLow(b) ? 1 : 2);
}

/** Plates in a row like a back that is half buried, a thorn on every other one. */
function scutes(b, { W, D, H: h }) {
  const n = Math.max(2, Math.round((W * 2) / 17)), step = (W * 2) / n;
  for (let i = 0; i < n; i++) {
    const x = -W + step * (i + 0.5), s = range(b, 0.85, 1.1);
    b.add('chitin', b.U.dome, x, -2, 0, step * 1.7, (h + 2) * 2 * s, D * 2.6, { rz: 0.16, tint: tone(b) });
    if (i % 2) b.add('chitin', thorn(b), x, h * 0.8, 0, h, h, h, { tint: H.tones[1] });
  }
}

// ---------- instanced ----------

/** A leaning spire with holes that shine dimly. */
const spire = {
  name: 'spire', lod: 'tree', ref: () => H.spire, spin: true, variant: (k) => `v${Math.floor(k.rnd.next() * VARIANTS)}`,
  tint: (k) => H.tones[Math.floor(k.rnd.next() * H.tones.length)],
  model: (b, v) => spireModel(b, Number(v.slice(1)), isLow(b)),
  low: (b, v) => spireModel(b, Number(v.slice(1)), true),
};

function spireModel(b, variant, low) {
  const { W, H: h } = H.spire;
  grown(b, 'spire', 0, 0, W * 2, h, W * 2, { variant, low, ry: 0 });
  const lean = SHELLS.spire.sway * W * 2, seed = variant + 1;
  for (let i = 0; i < (low ? 4 : 9); i++) {
    const t = range(b, 0.2, 0.8), a = range(b, 0, TAU), r = W * SHELLS.spire.waist(t) * 0.92, bend = t * t * lean, s = range(b, 7, 12) * (1.2 - t);
    b.add('hiveGlow', b.U.ball6, Math.cos(a) * r + Math.cos(seed * 2.4) * bend, h * t, Math.sin(a) * r + Math.sin(seed * 2.4) * bend, s, s * 1.8, s,
      { cast: false, paint: true });
  }
  if (!low) roots(b, W, 4);
}

/** A heap of eggs, some of them near hatching. */
const eggs = {
  name: 'eggs', lod: 'bush', ref: () => H.eggs, spin: true, variant: (k) => `v${Math.floor(k.rnd.next() * VARIANTS)}`,
  model: (b, v) => eggHeap(b, H.eggs.W, H.eggs.H, 6, isLow(b) ? b.U.ball6 : b.U.ball),
  low: (b) => eggHeap(b, H.eggs.W, H.eggs.H, 4, b.U.ball6),
};

function eggHeap(b, R, h, n, ball) {
  for (let i = 0; i < n; i++) {
    const a = (i / (n - 1)) * TAU + range(b, -0.3, 0.3), d = i ? R * 0.62 : 0, s = i ? range(b, 0.6, 0.85) : 1, w = R * 0.95 * s;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, lean = { rx: Math.sin(a) * 0.25 * (i ? 1 : 0), rz: -Math.cos(a) * 0.25 * (i ? 1 : 0) };
    b.add('eggshell', ball, x, h * 0.42 * s, z, w, h * s, w, { ...lean, tint: pick(b, H.shells) });
    if (i % 2 === 0) b.add('broodGlow', b.U.ball6, x, h * 0.62 * s, z, w * 0.72, h * 0.66 * s, w * 0.72, { ...lean, cast: false });
  }
  b.add('resin', b.U.ball6, 0, 0, 0, R * 2.3, 3, R * 2.1, { cast: false });
}

/** Half an arch: a rib that swings out and then over the way (+X), barbs down its back. */
const rib = {
  name: 'rib', lod: 'tree', ref: () => H.rib,
  model: (b) => ribModel(b, isLow(b) ? 14 : 22, isLow(b) ? 6 : 8), low: (b) => ribModel(b, 10, 5),
};

const ribPath = (t) => {
  const { H: h, reach, belly } = H.rib, a = t * Math.PI * 0.5;
  return [reach * (1 - Math.cos(a)) ** 1.15 - belly * Math.sin(t * Math.PI) * (1 - t), h * Math.sin(a)];
};

function ribModel(b, steps, sides) {
  const { W } = H.rib, geo = b.template(`hive:rib${steps}`, (THREE) => tubeGeometry(THREE, {
    path: ribPath, radius: (t) => W * (1.05 - 0.75 * t) * (Math.round(t * steps) % 2 ? 0.94 : 1.12), steps, sides,
  }));
  b.add('chitin', geo, 0, -4, 0, 1, 1, 1, { tint: H.bone });
  for (let i = 1; i < 6; i++) {
    const t = i * 0.14, [x, y] = ribPath(t), l = 46 * (1 - t * 0.6);
    b.add('chitin', thorn(b), x - W * 0.5, y, 0, l, l, l, { ry: Math.PI, rz: 0.9 - t, tint: H.tones[1] });
  }
  grown(b, 'mound', 0, 0, W * 4, 44, W * 4, { variant: 0, low: sides < 8, ry: 0 });
  roots(b, W * 2, isLow(b) ? 2 : 4);
}

// ---------- rubble ----------

/** One broken plate lying at (x, z), s long. */
const plate = (b, surface, x, y, z, s, tint) => b.add(surface, b.U.dome, x, y, z, s, s * 0.35, s * 0.7,
  { rx: range(b, -0.5, 0.5), ry: range(b, 0, TAU), rz: range(b, -0.5, 0.5), tint });

/** Plates in a heap over spilled resin; fall: { a, len }: something tall leaves plates all along its way down. */
export function hiveRubble(b, kind, W, D, h, fall) {
  const burst = kind === 'eggs', surface = burst ? 'eggshell' : 'chitin', tints = burst ? H.shells : H.tones;
  b.add('resin', pick(b, b.U.blobs), 0, 0, 0, W * 2.4, 4, D * 2.4, { cast: false });
  if (!burst) b.add('chitin', shell(b, 'mound', 1, true), 0, -h * 0.1, 0, W * 1.7, h * 1.1, D * 1.7, { tint: H.tones[1] });
  for (let i = 0, n = Math.min(16, 5 + Math.round((W * D) / 400)); i < n; i++) {
    const s = range(b, 0.3, 0.6) * Math.min(W + D, 90) * (burst ? 0.6 : 0.8);
    plate(b, surface, range(b, -1, 1) * W, burst ? 1 : h * 0.15, range(b, -1, 1) * D, s, pick(b, tints));
  }
  if (!fall || !['pillar', 'spire', 'rib'].includes(kind)) return;
  for (let t = 0.2; t < 0.95; t += 0.09) {
    const d = fall.len * t;
    plate(b, 'chitin', Math.cos(fall.a) * d + range(b, -8, 8), 1, Math.sin(fall.a) * d + range(b, -8, 8), W * range(b, 0.8, 1.5) * (1.2 - t), tone(b));
  }
}

export const HIVE = { spire, eggs, rib, scutes };

// ---------- decor ----------

const small = (name, model, o = {}) => ({ name, lod: 'small', spin: true, cast: false, variant: (k) => `v${Math.floor(k.rnd.next() * 3)}`, model, ...o });

/** Two or three small eggs. */
const egg = small('egg', (b) => {
  for (let i = 0; i < 3; i++) {
    const a = i * 2.2 + range(b, 0, 0.6), s = range(b, 0.6, 1);
    b.add('eggshell', b.U.ball6, Math.cos(a) * 7, 5 * s, Math.sin(a) * 7, 10 * s, 14 * s, 10 * s, { rx: range(b, -0.3, 0.3), tint: pick(b, H.shells) });
  }
});

/** A pool of resin with a skin of its own. */
const resin = small('resin', (b) => {
  b.add('resin', pick(b, b.U.blobs), 0, 0, 0, 46, 5, 34, { ry: range(b, 0, TAU) });
  b.add('resin', pick(b, b.U.blobs), range(b, 14, 24), 0, range(b, -14, 14), 24, 4, 20, {});
});

const root = small('root', (b) => {
  for (let i = 0; i < 3; i++) {
    const l = range(b, 60, 110);
    b.add('sinew', creeper(b), range(b, -14, 14), -1, (i - 1) * 9, l, l * 0.9, l * 0.9, { ry: range(b, -0.7, 0.7), tint: tone(b) });
  }
});

/** The shed shell of a machine-sized insect: empty plates and legs drawn up. */
const husk = small('husk', (b) => {
  for (let i = 0; i < 3; i++) b.add('eggshell', b.U.dome, (i - 1) * 11, 1, 0, 17 - i * 2, 20 - i * 3, 18 - i * 2, { rz: 0.2, tint: H.husk });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    b.add('eggshell', thorn(b), (i - 1) * 9, 2, s * 7, 22, 22, 22, { ry: s * -1.57, rz: -0.9, tint: H.husk });
  }
});

export const HIVE_DECOR = { egg, resin, root, husk };
