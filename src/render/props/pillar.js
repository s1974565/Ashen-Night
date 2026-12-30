// The stump of a pillar that held up the swarm's roof (sim/worldgen/pillars.js): rock and flesh grown together, wide at the foot, broken off with a ragged top; some of them round a mast of the old mine.
import { PROPS } from '../../config/index.js';
import { fbm } from '../../core/noise.js';
import { waist } from '../../core/roof.js';
import { pick, range } from './parts.js';

const { pillar: REF, tones: TONES } = PROPS.hive, TAU = Math.PI * 2, VARIANTS = 3;

/** 1 high, its foot 1 in radius: folds run up it, the top is torn; its faces keep their edges. */
function stumpGeometry(THREE, seed, rings, sides) {
  const point = (t, j) => {
    const a = (j / sides) * TAU, c = Math.cos(a), s = Math.sin(a), fold = 1 + 0.5 * (fbm(c * 1.5 + seed * 7, s * 1.5 + t * 1.6, 91, 3) - 0.5) * 2 + 0.13 * Math.sin(a * 4 + seed * 3 + t * 5) + 0.06 * Math.sin(a * 9 - t * 7), lean = 0.22 * t * t;
    const torn = t === 1 ? 0.75 * (fbm(c * 1.9 + seed, s * 1.9, 93, 2) - 0.5) * 2 - 0.1 : 0, r = waist(t) * fold;
    return [c * r + Math.cos(seed * 2.1) * lean, t + torn * (REF.W / REF.H) * 2, s * r + Math.sin(seed * 2.1) * lean];
  };
  const pos = [], quad = (a, b, c, d) => pos.push(...a, ...c, ...b, ...b, ...c, ...d);
  for (let k = 0; k < rings; k++) for (let j = 0; j < sides; j++) quad(point(k / rings, j), point(k / rings, j + 1), point((k + 1) / rings, j), point((k + 1) / rings, j + 1));
  const hollow = [0.06, 0.93, -0.04]; // the break: sunk in the middle
  for (let j = 0; j < sides; j++) pos.push(...point(1, j), ...hollow, ...point(1, j + 1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function model(b, v, low) {
  const steel = v.startsWith('steel'), seed = Number(v.at(-1)) + (steel ? 5 : 1), { W, H } = REF;
  b.add('rock', b.template(`pillar:${seed}${low ? 'L' : ''}`, (THREE) => stumpGeometry(THREE, seed, low ? 4 : 11, low ? 9 : 19)), 0, -6, 0, W, H + 6, W, { tint: REF.rock[seed % REF.rock.length] });
  for (let i = 0; i < (low ? 2 : 6); i++) { // roots that climb it out of the ground, thinner the higher
    const a = (i / 6) * TAU + range(b, -0.3, 0.3), turn = range(b, -0.5, 0.5), up = range(b, 0.35, 0.9), at = (t) => { const r = W * (waist(t * up) * 1.02 + 0.7 * (1 - t) ** 4), w = a + turn * t; return [Math.cos(w) * r, H * up * t - 8 * (1 - t), Math.sin(w) * r]; };
    for (let k = 0; k < 4; k++) b.beam('chitin', ...at(k / 4), ...at((k + 1.1) / 4), W * 0.2 * (1 - k * 0.19), { geo: b.U.cyl8, tint: pick(b, TONES) });
  }
  for (let i = 0; i < (low ? 2 : 6); i++) { // what still glows in its cracks
    const t = range(b, 0.12, 0.8), a = range(b, 0, TAU), r = W * waist(t) * 0.96, s = range(b, 5, 9);
    b.add('hiveGlow', b.U.ball6, Math.cos(a) * r, H * t, Math.sin(a) * r, s, s * 3.2, s, { cast: false, paint: true });
  }
  if (!steel) return;
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.box('rust', x * W * 0.3, 0, z * W * 0.3, 5, H * range(b, 1.08, 1.3), 5, {});
  for (let k = 0; k < (low ? 1 : 3); k++) for (const side of [-1, 1]) { b.box('rust', 0, H * (0.92 + k * 0.1), side * W * 0.3, W * 0.62, 3, 3, { rz: 0.4 * side }); b.box('rust', side * W * 0.3, H * (0.96 + k * 0.1), 0, 3, 3, W * 0.62, {}); }
}

export const pillar = {
  name: 'pillar', lod: 'tree', ref: () => REF, spin: true, variant: (k) => `${k.style ?? 'grown'}${Math.floor(k.rnd.next() * VARIANTS)}`,
  model: (b, v) => model(b, v, b.ctx.quality?.name === 'low'), low: (b, v) => model(b, v, true),
};
