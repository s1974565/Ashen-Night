// What the capital is made of, as plain data for the 3D horizon (mesh.js) and the 2D backdrop: always the same city.
// Measured in units of RENDER.sky.capital.unit metres; x east, z south (away from the viewer, who stands in the north), y up.
//   masses, outside (the wall, on the ground there)  [{x, z, rings [{y, x, z, w, d}] (outlines from the foot up, w wide and d deep), seed, lit, glow, arm (of the Lantern: bare above its body, lit by the flame)}]
//   lights  [{x, y, z, kind, seed, way?}]     beams [{x, y, z, seed}]
import { CAPITAL, RENDER } from '../../../config/index.js';
import { clamp, lerp } from '../../../core/math.js';
import { hash2 } from '../../../core/noise.js';

const C = RENDER.sky.capital, RADIUS = CAPITAL.radius / C.unit, [SPREAD_X, SPREAD_Z] = C.spread;

const ring = (y, x, w, d = w, z = 0) => ({ y, x, w, d, z });
/** Steps going up: [width, height of its top, taper]. */
function terraces(steps, deep = 0.8) {
  const rings = [];
  let y = 0;
  for (const [w, top, taper = 0.94] of steps) {
    rings.push(ring(y, 0, w, w * deep), ring(top, 0, w * taper, w * taper * deep));
    y = top;
  }
  return rings;
}

/** The great ones by hand, each as outlines around its own middle, back to front. */
const DESIGNS = {
  // the Lantern: three blades around a shaft of light, on terraces a whole quarter lives on
  lantern: [
    { arm: true, rings: [ring(1000, 130, 560), ring(3200, 90, 400), ring(4900, 290, 270), ring(6100, 170, 160), ring(7250, 0, 30)] },
    { rings: [ring(1200, 0, 150), ring(4500, 0, 110)], glow: 1 },
    { arm: true, rings: [ring(900, -600, 660), ring(2100, -400, 460), ring(3800, -370, 350), ring(4750, -650, 260), ring(5750, -560, 180), ring(6650, -80, 40)] },
    { arm: true, rings: [ring(900, 630, 620), ring(2100, 450, 430), ring(3800, 410, 320), ring(4700, 670, 240), ring(5550, 600, 170), ring(6300, 210, 40)] },
    { rings: terraces([[4600, 280, 0.97], [3700, 640, 0.95], [2700, 1150, 0.92], [1750, 1700, 0.82]]) },
  ],
  mountain: [{ rings: terraces([[3300, 460], [2650, 1150], [2000, 1900], [1380, 2650], [800, 3300], [280, 3850, 0.6]]) }],
  slabs: [
    { rings: [ring(0, -640, 760, 440), ring(3100, -580, 640, 390), ring(4000, -500, 370, 300)] },
    { rings: [ring(0, 660, 820, 440), ring(2700, 610, 670, 390), ring(3350, 560, 440, 300)] },
    ...[[1230, 130], [2000, 105], [2700, 90]].map(([y, h]) => ({ rings: [ring(y, 0, 940, 120), ring(y + h, 0, 940, 120)], glow: 0.2 })),
  ],
  sail: [{ rings: [ring(0, 0, 1400, 400), ring(800, -50, 1240, 370), ring(1600, -180, 980, 320), ring(2400, -420, 650, 260), ring(3000, -720, 290, 180), ring(3300, -900, 60)] }],
  needle: [
    { rings: [ring(0, 0, 520), ring(1700, 0, 330), ring(3500, 0, 170), ring(4700, 0, 24)] },
    ...[[1400, 960], [2200, 720], [2900, 500]].map(([y, w]) => ({ rings: [ring(y, 0, w * 0.55), ring(y + 75, 0, w), ring(y + 140, 0, w * 0.9)], glow: 0.15 })),
  ],
  gate: [
    { rings: [ring(0, -950, 650, 490), ring(1400, -770, 560, 460), ring(2150, -400, 650, 430), ring(2500, -90, 590, 400)] },
    { rings: [ring(0, 950, 650, 490), ring(1400, 770, 560, 460), ring(2150, 400, 650, 430), ring(2750, 60, 510, 370), ring(3100, 30, 90)] },
  ],
  steps: [{ rings: terraces([[1900, 560], [1380, 1350], [950, 2000], [480, 2550]]) }],
  bastion: [{ rings: terraces([[3000, 330], [2300, 760], [1500, 1180], [700, 1560]]) }],
  blade: [{ rings: [ring(0, 0, 600), ring(1400, 0, 520), ring(2300, 90, 330), ring(2700, 130, 90)] }],
};

/** Where they stand: design, x, z from the middle of the high quarter (before `spread`), size (below 0: mirrored). */
const GREAT = [
  ['lantern', 0, 0, 1], ['mountain', -5200, 2400, 1.25], ['slabs', 4700, 1500, 1.3], ['sail', -9400, 3000, 1.35], ['needle', 2500, -1500, 1.15], ['gate', 8900, 2600, 1.3],
  ['steps', -2700, -2900, 1.2], ['bastion', 6600, -3400, 1.35], ['blade', -7100, -2300, 1.5], ['needle', -3100, 5200, 1.35], ['mountain', 7000, 6800, -1.3], ['slabs', -11600, 800, -1],
  ['blade', 11300, -400, -1.3], ['steps', 3300, 6200, -1.9], ['sail', 1900, -5600, -0.9], ['gate', -7300, 7300, 1.5], ['blade', -1500, 2600, 1.6], ['bastion', -4400, -5200, -1.1],
  ['needle', 12600, 4200, -1.1], ['slabs', 9600, 8400, 1.35], ['mountain', -13600, 5200, 1], ['blade', 4900, -6200, 1.15], ['steps', -10200, -4600, 1.3], ['sail', 14600, 1200, 1.1],
].map(([id, x, z, size], i) => {
  const top = Math.max(...DESIGNS[id].flatMap(({ rings }) => rings.map(({ y }) => y))); // none comes near the Lantern
  return [id, x * SPREAD_X, C.middle + z * SPREAD_Z, i ? Math.sign(size) * Math.min(Math.abs(size) * C.great[0], (C.great[1] * (0.8 + 0.2 * hash2(i, 0, 73))) / top) : size];
});

function great() {
  return GREAT.flatMap(([id, x, z, size], g) => DESIGNS[id].map(({ rings, glow = 0, arm = false }, i) => {
    const s = Math.abs(size);
    return { x, z: z - i * 2, seed: hash2(g, i, 5), lit: C.lit.great, glow, arm, great: true,
      rings: rings.map((r) => ({ y: r.y * s * C.tall, x: x + r.x * size, z: z - i * 2, w: r.w * s, d: r.d * s })) };
  }));
}

/** The rest: towers gathered in the high quarter and, over the whole ground this side of the middle, a sea of roofs, lower toward the wall. */
function crowd() {
  const out = [];
  for (const { count, height, width, stray, wide, lit } of C.crowd) {
    for (let k = 0; k < count; k++) {
      const r = (j) => hash2(k + count * 31, j, 11);
      const a = r(1) * Math.PI * (wide ? 1 : 2), d = wide ? Math.sqrt(r(2)) * RADIUS * 0.985 : Math.sqrt(-2 * Math.log(1 - r(2) * 0.98));
      const x = wide ? Math.cos(a) * d : Math.cos(a) * d * stray[0], z = wide ? -Math.sin(a) * d : C.middle + Math.sin(a) * d * stray[1], far = Math.hypot(x, z) / RADIUS;
      if (far > 0.985) continue;
      const inner = 1 - Math.min(1, Math.hypot(x / 1.6, z - C.middle) / (RADIUS * 0.5)); // 1 in the high quarter
      const h = C.tall * lerp(...height, r(3) ** 2.2) * (wide ? 0.6 + 0.8 * inner : 1.15 - 0.25 * d), w = lerp(...width, r(4));
      const seed = r(7), share = lerp(...lit, r(9));
      if (wide && h < C.plain) { out.push({ x, z, rings: [ring(0, x, w, w * 0.8, z), ring(h, x, w, w * 0.8, z)], seed, lit: share, glow: 0, low: true }); continue; }
      const top = r(5), waist = 0.55 + top * 0.35, lean = x + (r(8) - 0.5) * w * 0.3;
      const rings = [ring(0, x, w, w * 0.8, z), ring(h * waist, x, w * lerp(0.86, 1, r(6)), w * 0.75, z)];
      if (top > 0.45) rings.push(ring(h * waist, lean, w * 0.62, w * 0.5, z));
      rings.push(ring(h, lean, w * (top > 0.8 ? 0.08 : 0.56), w * 0.4, z));
      out.push({ x, z, rings, seed, lit: share, glow: 0, low: r(10) > 0.35 || !!wide });
    }
  }
  return out;
}

/** The quarters that have grown outside the wall: low houses, dense along its foot and beside the road, thinning out into the fields and around both its sides. */
function suburbs() {
  const { count, reach, turn, height, width, lit } = C.suburbs, out = [];
  for (let k = 0; k < count; k++) {
    const r = (j) => hash2(k, j, 83), a = (r(0) * 2 - 1) * turn, off = 900 - Math.log(1 - r(1) * 0.96) * reach * (0.45 + 1.1 * Math.abs(a / turn)), d = RADIUS + off;
    const x = Math.sin(a) * d, z = -Math.cos(a) * d, w = lerp(...width, r(2)), h = C.tall * lerp(...height, r(3) ** 2) * (1 + 0.9 * Math.abs(a / turn));
    if (Math.abs(x) < 260 + w) continue; // the road
    out.push({ x, z, rings: [ring(0, x, w, w * 0.8, z), ring(h, x, w * lerp(0.5, 1, r(4)), w * 0.8, z)], seed: r(5), lit: lerp(...lit, r(6)), glow: 0, low: true, outside: true });
  }
  return out;
}

/** Quarters beyond the middle, rows of great shapes one behind the other. */
function behind() {
  const { rows, count, height, width, from, step, span } = C.behind, out = [];
  for (let row = 0; row < rows; row++) {
    for (let k = 0; k < count; k++) {
      const r = (j) => hash2(k, j, 61 + row), wide = span * (1 + row * 0.3), x = lerp(-wide, wide, (k + r(0)) / count), edge = 1 - Math.abs(x) / wide;
      const h = C.tall * lerp(...height, r(1) ** 1.6) * (0.35 + 0.65 * Math.min(1, edge * 2.2)) * (1 + row * 0.1), w = lerp(...width, r(2)), z = from + step * (row + r(3) * 0.8);
      const lean = x + (r(4) - 0.5) * w * 0.4, slim = lerp(0.2, 0.7, r(5));
      out.push({ x, z, rings: [ring(0, x, w, w, z), ring(h * 0.6, x, w * 0.85, w, z), ring(h * 0.6, lean, w * slim, w, z), ring(h, lean, w * slim * (r(6) < 0.4 ? 0.1 : 0.8), w, z)], seed: r(7), lit: 0.2, glow: 0, low: true });
    }
  }
  return out;
}

/** The wall at its foot, around the side we see, with its towers and the gate our road leads to. */
function wall() {
  const out = [], { arc, step, height, tower, gate } = C.wall, R = RADIUS, n = Math.ceil((arc * 2 * R) / step);
  for (let i = 0; i < n; i++) {
    const a = lerp(-arc, arc, (i + 0.5) / n), x = Math.sin(a) * R, z = -Math.cos(a) * R, w = (Math.cos(a) * arc * 2 * R) / n + 6;
    const big = Math.abs(x) < step * 0.6, high = i % 3 === 0 ? tower : height;
    out.push({ x, z, wide: true, rings: [ring(0, x, w, 60, z), ring(height, x, w, 40, z)], seed: hash2(i, 1, 17), lit: 0.05, glow: 0, wall: true });
    if (i % 3 === 0 || big) {
      const t = big ? gate : high;
      out.push({ x, z: z - 8, rings: [ring(0, x, t * 0.5, 90, z - 8), ring(t * 0.8, x, t * 0.36, 80, z - 8), ring(t, x, t * 0.44, 80, z - 8)], seed: hash2(i, 2, 17), lit: 0.3, glow: 0, wall: true });
    }
  }
  return out;
}

const topOf = ({ rings }) => rings[rings.length - 1];

function lightsOn(masses) {
  const out = [], put = (kind, x, y, z, seed, way) => out.push({ kind, x, y, z, seed, way }), L = C.lights;
  masses.forEach((m, i) => {
    const top = topOf(m), r = (j) => hash2(i, j, 23);
    if (m.wall) {
      if (m.wide && Math.abs(m.x) < RADIUS * 0.93) for (let k = 0; k < 3; k++) put('wall', m.x + (k - 1) * top.w * 0.33, C.wall.height + 6, m.z - 40, r(k));
      else if (r(5) < L.guns) put('gun', top.x, top.y + 10, m.z - 30, r(6));
      return;
    }
    if (top.y > L.warnFrom) put('warn', top.x, top.y + 8, m.z - 10, r(1));
    if (m.x > 0 && !m.great && r(2) < L.emergency) put('emergency', top.x, top.y * (0.2 + 0.8 * r(3)), m.z - m.rings[0].d / 2 - 5, r(4));
    if (m.x > 0 && r(8) < L.fires) put('fire', m.x, 40 + r(9) * 160, m.z - m.rings[0].d / 2 - 8, r(10));
  });
  put('lamp', 0, C.flame * C.tall, GREAT[0][2] - 20, 0.5);
  // what flies: on lanes from one great tower to another, and a few on their own way around
  for (let k = 0; k < L.lanes; k++) {
    const r = (j) => hash2(k, j, 29), [, ax, az] = GREAT[Math.floor(r(0) * GREAT.length)], [, bx, bz] = GREAT[Math.floor(r(1) * GREAT.length)];
    const y = lerp(500, 2600, r(2)), z = Math.min(az, bz) - 1100 * r(3), x = ax - 1400, dx = bx + 1400 - x;
    if (Math.abs(dx) > 2400) for (let i = 0; i < L.perLane; i++) put('traffic', x, y + r(i + 9) * 40, z, i / L.perLane + r(4), [dx, 0, 0]);
  }
  for (let k = 0; k < L.flyers; k++) {
    const r = (j) => hash2(k, j, 37);
    put('flyer', lerp(-30000, 30000, r(0)), lerp(900, 5000, r(1)), C.middle + lerp(-14000, 9000, r(2)), r(3), [lerp(-8000, 8000, r(4)), lerp(-500, 800, r(5)), lerp(-1500, 1500, r(6))]);
  }
  return out;
}

/** The whole city. density 0..1: how much of the crowd stands. */
export function capitalPlan(density = 1) {
  const some = (list, j) => list.filter((_, i) => hash2(i, j, 41) < density), order = (list) => list.sort((a, b) => b.z - a.z);
  const masses = order([...behind(), ...great(), ...some(crowd(), 0), ...wall()]);
  const roofs = masses.filter((m) => !m.great && !m.wall && topOf(m).y > 900);
  const beams = Array.from({ length: C.lights.beams }, (_, k) => {
    const m = roofs[Math.floor(hash2(k, 1, 43) * roofs.length)];
    return { x: topOf(m).x, y: topOf(m).y, z: m.z, seed: clamp(hash2(k, 2, 43), 0, 1) };
  });
  return { masses, outside: order(some(suburbs(), 2)), lights: lightsOn(masses), beams };
}
