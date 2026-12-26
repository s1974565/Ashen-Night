// Farm kinds: barns (red with a gambrel roof, metal with a curved roof), grain and cement silos, lit greenhouses,
// haystacks; decor crops (wheat, corn, cabbage, dead), hay bales. Repeated small kinds are instanced templates.
import { HALF_PI, pick, range, chance, door, ladder, lattice } from './parts.js';

/** Barn: plank or corrugated walls, gambrel or curved roof, big braced doors, hay loft, cupola. */
export function barn(b, k) {
  const W = k.W - 2, D = k.D - 2, red = k.style !== 'metal', wallH = k.H * 0.42, rise = k.H - wallH;
  b.box('concrete', 0, -6, 0, W * 2 + 2, 8, D * 2 + 2, { tint: 0x9a968c });
  b.box(red ? 'plank' : 'corrugated', 0, 2, 0, W * 2, wallH - 2, D * 2, { tint: red ? pick(b, [0xb04a34, 0x9a3a2a, 0x8a4a3a]) : 0xb0b4b0 });
  if (red) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('paint', sx * (W + 0.3), 2, sz * (D + 0.3), 2.2, wallH - 2, 2.2, { tint: 0xf0ece4, cast: false });
    const roof = pick(b, [0x5a5a5e, 0x7a3a2e, 0x4a4e52]), knee = D * 0.55, r1 = rise * 0.5, r2 = rise * 0.5;
    for (const s of [-1, 1]) {
      b.add('roofMetal', b.U.wedge, 0, wallH + r1 / 2, s * (knee + D) / 2, W * 2 + 6, r1, D - knee + 3, { ry: s > 0 ? 0 : Math.PI, tint: roof });
    }
    b.add('roofMetal', b.U.gable, 0, wallH + r1 + r2 / 2, 0, W * 2 + 6, r2, knee * 2 + 1, { tint: roof });
    for (const s of [-1, 1]) {
      b.add('plank', b.U.gable, s * (W + 0.2), wallH + r1 + r2 / 2 - 0.5, 0, 0.6, r2, knee * 2, { tint: 0xa04434 });
      b.box('plank', s * (W + 0.2), wallH - 0.5, 0, 0.6, r1, (knee + D) * 1.6, { tint: 0xa04434, cast: false });
    }
    // braced double doors and the hay loft
    const dh = wallH * 0.85, dw = Math.min(D * 0.7, 34);
    b.add('plank', b.U.plane, W + 0.7, 2 + dh / 2, 0, dw, dh, 1, { ry: HALF_PI, tint: 0x9a3a2a, cast: false });
    for (const s of [-1, 1]) {
      b.beam('paint', W + 1.2, 3, s * dw / 2, W + 1.2, 2 + dh, 0, 1.6, { tint: 0xf0ece4, cast: false });
      b.beam('paint', W + 1.2, 3, 0, W + 1.2, 2 + dh, s * dw / 2, 1.6, { tint: 0xf0ece4, cast: false });
    }
    b.box('paint', W + 1, 2 + dh, 0, 1.4, 2, dw + 2, { tint: 0xf0ece4, cast: false });
    b.add('glass', b.U.plane, W + 0.7, wallH + r1 * 0.8, 0, 12, 12, 1, { ry: HALF_PI });
    b.beam('timber', W, wallH + r1 + r2 * 0.6, 0, W + 10, wallH + r1 + r2 * 0.6, 0, 2);
    // cupola
    b.box('plank', 0, wallH + rise - 3, 0, 10, 10, 10, { tint: 0xf0ece4 });
    b.add('roofMetal', b.U.pyramid, 0, wallH + rise + 10, 0, 13, 6, 13, { tint: roof });
    b.beam('metalDark', 0, wallH + rise + 13, 0, 0, wallH + rise + 20, 0, 0.6);
    b.beam('metalDark', -4, wallH + rise + 18, 0, 4, wallH + rise + 18, 0, 0.5);
    // lean-to shed
    b.box('plank', -W * 0.3, 0, -D - 9, W * 0.9, wallH * 0.55, 16, { tint: 0x8a4a3a });
    b.add('roofMetal', b.U.wedge, -W * 0.3, wallH * 0.55 + 2, -D - 9, W * 0.9 + 3, 4, 18, { ry: Math.PI, tint: roof });
  } else {
    b.add('roofMetal', b.U.cyl, 0, wallH, 0, rise * 2, W * 2 + 4, D * 2 + 2, { rz: HALF_PI, tint: 0x9aa0a4 });
    b.add('corrugated', b.U.plane, W + 0.7, 2 + wallH * 0.45, 0, D * 1.1, wallH * 0.9, 1, { ry: HALF_PI, tint: 0x6a7470, cast: false });
    b.box('paint', W + 0.5, wallH * 0.9 + 2, 0, 1.2, 2, D * 1.1, { tint: 0xd8a030, cast: false });
  }
  b.lamp(W + 4, wallH * 0.9 + 4, red ? -18 : D * 0.6, 2.6, { intensity: 0.8 });
}

/** Grain silo (corrugated, domed, ladder cage, elevator leg) or a cluster of cement silos with a top gantry. */
export function silo(b, k) {
  const R = k.W, H = k.H;
  if (k.style === 'cement') {
    const r = R * 0.48;
    for (const [x, z] of [[-r, -r * 0.9], [r, -r * 0.9], [0, r * 0.9]]) {
      b.cyl('concrete', x, 0, z, r, H * 0.85, { tint: 0xc8c4bc });
      b.add('concrete', b.U.cone, x, H * 0.85 + 4, z, r * 2, 8, r * 2, { tint: 0xb8b4ac });
    }
    b.box('corrugated', 0, H * 0.85 + 4, 0, R * 1.2, 14, R * 1.1, { tint: 0x8a9098 });
    b.beam('metalDark', R * 0.6, H * 0.9, 0, R * 1.8, 12, 0, 6);
    lattice(b, 'metalDark', 5, 5, 0, 12, 1, 1);
    b.blink(0, H * 0.85 + 19, 0, 2.2);
    return;
  }
  const r = R * 0.82;
  b.box('concrete', 0, -4, 0, r * 2.3, 6, r * 2.3, { tint: 0x9a968c });
  b.cyl('corrugated', 0, 0, 0, r, H * 0.82, { tint: pick(b, [0xd8dcd8, 0xc0c8c8, 0xb8b0a0]) });
  for (let y = 20; y < H * 0.8; y += 26) b.cyl('metalLight', 0, y, 0, r + 0.6, 1.2, { cast: false });
  b.add('metalLight', b.U.dome, 0, H * 0.82, 0, r * 2, H * 0.18, r * 2);
  b.cyl('metalLight', 0, H, 0, 3, 4);
  ladder(b, r + 2, 0, 6, H * 0.84, { w: 5 });
  for (let y = 20; y < H * 0.82; y += 10) b.beam('metalDark', r + 5, y, -3, r + 5, y, 3, 0.6, { cast: false });
  // elevator leg and spout
  b.box('metal', -r - 6, 0, 0, 7, H * 1.02, 7, { tint: 0x8a9098 });
  b.beam('metalDark', -r - 6, H * 0.96, 0, 0, H * 0.94, 0, 2.2);
  b.box('metal', -r - 10, 0, r * 0.6, 14, 10, 12, { tint: 0x7a8288 });
}

/** Glass house on a low wall: frames, panes glowing magenta from grow lights, vents. */
export function greenhouse(b, k) {
  const W = k.W - 1, D = k.D - 1, wall = 8, rise = k.H - wall;
  b.box('concrete', 0, -3, 0, W * 2, wall + 3, D * 2, { tint: 0xa8a49c });
  const glow = { tint: pick(b, [0xe070ff, 0xc890ff, 0xff80d0]), glow: 0.22, cast: false };
  b.add('coolGlow', b.U.gable, 0, wall + rise * 0.55, 0, W * 2, rise * 0.9, D * 2, glow);
  for (const s of [-1, 1]) b.add('coolGlow', b.U.plane, 0, wall + rise * 0.05, s * D, W * 2, rise * 0.1, 1, { ...glow, ry: s > 0 ? 0 : Math.PI });
  for (let x = -W; x <= W + 0.1; x += 12) {
    for (const s of [-1, 1]) b.beam('metalLight', x, wall, s * D, x, wall + rise * 0.1, s * D, 0.9, { cast: false });
    for (const s of [-1, 1]) b.beam('metalLight', x, wall + rise * 0.1, s * D, x, wall + rise, 0, 0.9, { cast: false });
  }
  b.beam('metalLight', -W, wall + rise, 0, W, wall + rise, 0, 1.2, { cast: false });
  for (const s of [-1, 1]) b.beam('metalLight', -W, wall + rise * 0.1, s * D, W, wall + rise * 0.1, s * D, 0.9, { cast: false });
  b.light(0, wall + 6, 0, glow.tint, 0.35, 0.6);
  door(b, W, 0, HALF_PI, 1, 0, { surf: 'glass', w: 8, h: 18, lamp: false });
}

// ---------- instanced ----------

const HAY_REF = { W: 20, D: 20, H: 22 };

/** Haystack: a raked mound, or round bales stacked two high. */
export const haystack = {
  name: 'haystack', lod: 'bush', ref: () => HAY_REF,
  variant: (k) => (k.rnd.next() < 0.5 ? 'mound' : 'bales'),
  model(b, v) {
    if (v === 'mound') {
      b.add('hay', b.U.blobs[0], 0, 9, 0, 40, 26, 38, { sway: 0 });
      b.add('hay', b.U.dome, 0, 14, 0, 30, 14, 30);
      b.beam('timber', 0, 0, 0, 2, 30, 1, 1.2, { cast: false });
      return;
    }
    for (const [x, z] of [[-10, -9], [10, -9], [-10, 9], [10, 9]]) b.add('hay', b.U.cyl, x, 8, z, 16, 18, 16, { rx: HALF_PI });
    b.add('hay', b.U.cyl, 0, 22, -4, 16, 18, 16, { rx: HALF_PI, ry: 0.3 });
  },
};

const CROP = { wheat: 'crop', corn: 'crop', cabbage: 'foliage', dead: 'dry' };
const CROP_TINT = { wheat: 0xc4ad72, corn: 0x86a058, cabbage: 0x7e9c68, dead: 0x968464 };

/** Crop patch (decor): rows of wheat, corn stalks, cabbage heads or dead stalks; sways in the wind. */
export const crop = {
  name: 'crop', lod: 'crop', cast: false, spin: true,
  variant: (k) => `${k.style ?? 'wheat'}${Math.floor(k.rnd.next() * 2)}`,
  model(b, v) {
    const style = v.replace(/\d$/, ''), surf = CROP[style] ?? 'crop', tint = CROP_TINT[style];
    for (let row = -2; row <= 2; row++) for (let i = -3; i <= 3; i++) {
      const x = i * 7 + range(b, -2, 2), z = row * 9 + range(b, -2, 2);
      if (style === 'cabbage') {
        b.add(surf, pick(b, b.U.blobs), x, 2.5, z, 6, 4.5, 6, { tint, sway: 0 });
      } else if (style === 'corn') {
        if ((i + row) % 2) continue;
        const h = range(b, 22, 30);
        b.add('crop', b.U.blade, x, h / 2, z, 1.6, h, 1.6, { tint, sway: 4 });
        for (let l = 0; l < 3; l++) {
          const a = range(b, 0, 6.3), y = h * (0.3 + l * 0.2);
          b.beam('crop', x, y, z, x + Math.cos(a) * 8, y + 3, z + Math.sin(a) * 8, 1.2, { tint, sway: 4, depth: 0.3 });
        }
        b.add('hay', b.U.cyl8, x + 1, h * 0.6, z, 1.8, 6, 1.8, { tint: 0xe8d070, sway: 4 });
      } else {
        const h = style === 'dead' ? range(b, 5, 9) : range(b, 11, 16);
        for (let j = 0; j < 3; j++) b.add(surf, b.U.blade, x + range(b, -2, 2), h / 2, z + range(b, -2, 2), 1.5, h, 1.5,
          { tint, sway: style === 'dead' ? 1 : 3, rx: range(b, -0.25, 0.25) + (style === 'dead' ? 0.6 : 0), rz: range(b, -0.25, 0.25) });
      }
    }
    if (style !== 'cabbage') b.box('soil', 0, -0.5, 0, 52, 0.8, 46, { cast: false, tint: 0x7a6a58 });
  },
  low(b, v) {
    const style = v.replace(/\d$/, ''), h = style === 'corn' ? 22 : style === 'cabbage' ? 4 : style === 'dead' ? 6 : 12;
    for (let row = -2; row <= 2; row++) b.add(CROP[style] ?? 'crop', b.U.gable, 0, h / 2, row * 9, 50, h, 6, { tint: CROP_TINT[style], sway: 2, cast: false });
  },
};

/** Round hay bale lying on its side (some wrapped in white film). */
export const haybale = {
  name: 'haybale', lod: 'small', spin: true,
  variant: (k) => (k.rnd.next() < 0.3 ? 'wrapped' : 'hay'),
  model(b, v) {
    const wrap = v === 'wrapped' ? { tint: pick(b, [0xd8d8d2, 0x3a4a34, 0x232325]), rough: 0.45 } : {};
    b.add(v === 'wrapped' ? 'rubber' : 'hay', b.U.cyl, 0, 7.5, 0, 15, 16, 15, { rz: HALF_PI, ...wrap });
    if (chance(b, 0.5)) b.add('hay', b.U.blobs[1], 9, 1, 3, 8, 2, 6, { cast: false });
  },
};

/** Farm obstacle kinds and decor. */
export const RURAL = { barn, silo, greenhouse, haystack };
export const RURAL_DECOR = { crop, haybale };
