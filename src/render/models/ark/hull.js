// Two keels under one back: from outside one broad armoured hull with two prows, from below a long lit vault between the keels, glazed on both sides like a street. That vault
// is the barrel of its gun as well: the keels are its rails, it fires out between the prows. The lamp burns in the brow over it.
import { ARK } from '../../../config/index.js';
import { dice, KIND } from './bricks.js';
import { battery, bowGun, greatLamp, launchDeck, longBarrel, mended, nozzle } from './parts.js';
import { along, around, createSkin, smooth, steps } from './skin.js';

const { gallery, works } = KIND, LONG = 1400, PROW = 270;
/** Half of the outline amidships, [y, z] from the back over the flank +Z and the keel to the ceiling of the vault. */
const LINE = [[158, 0], [154, 110], [128, 236], [78, 338], [34, 384], [-14, 386], [-64, 366], [-126, 322], [-160, PROW], [-140, 214], [-76, 176], [-14, 138], [26, 80], [34, 0]];
const LENGTHS = LINE.map((p, i) => (i ? Math.hypot(p[0] - LINE[i - 1][0], p[1] - LINE[i - 1][1]) : 0)), SUM = LENGTHS.reduce((a, b) => a + b);
/** Where these points are around the ship (v). */
const AT = LENGTHS.map((_, i) => (0.5 * LENGTHS.slice(0, i + 1).reduce((a, b) => a + b)) / SUM);
const wide = along([[0, 0.8], [0.14, 0.98], [0.4, 1.04], [0.78, 0.98], [1, 0.8]]), high = along([[0, 0.3], [0.1, 0.66], [0.34, 1], [0.72, 1.08], [1, 0.82]]), slim = (u) => 1 - 0.55 * (1 - smooth(0, 0.2, u));

function outline(f) { // smooth through the points
  let i = 1; while (i < AT.length - 1 && AT[i] < f) i++;
  const t = (f - AT[i - 1]) / (AT[i] - AT[i - 1]), P = (j) => (j < 0 ? [LINE[1][0], -LINE[1][1]] : j >= LINE.length ? [LINE.at(-2)[0], -LINE.at(-2)[1]] : LINE[j]);
  const [a, b, c, d] = [P(i - 2), P(i - 1), P(i), P(i + 1)];
  return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3));
}
function surface(u, v) {
  const s = v > 0.5 ? -1 : 1, [y0, z0] = outline(v > 0.5 ? 1 - v : v), fore = 1 - smooth(0, 0.34, u), aft = smooth(0.84, 1, u);
  const z = (PROW + (z0 - PROW) * (z0 > PROW * 0.6 ? slim(u) : 1)) * wide(u), y = y0 * high(u);
  // the prows run ahead, the middle of the back lies between them; the stern leans back
  const back = 1 - Math.min(1, z0 / PROW) ** 1.6;
  return [LONG - 2 * LONG * u - 430 * back * fore + fore * 0.9 * Math.max(0, y) - aft * 0.7 * y, y - 20 * fore, s * z];
}
const middle = (u) => [LONG - 2 * LONG * u - 300 * (1 - smooth(0, 0.34, u)), 88 * high(u), 0];

export function listArk(k) {
  const r = dice(8), skin = createSkin(k, surface, middle), TORN = [0.44, 0.6], fold = (v) => (v > 0.5 ? 1 - v : v), DECK = [AT[6] + 0.016, AT[8] - 0.016], SLIT = [AT[4] - 0.006, AT[5] + 0.006], GUN = 0.474, BAYS = [AT[9] - 0.002, AT[10] + 0.004], WALL = [AT[10] + 0.009, AT[12] - 0.012];
  const half = [...new Set([...AT, 0.03, 0.09, 0.145, SLIT[0], SLIT[0] + 0.002, SLIT[1] - 0.002, SLIT[1], WALL[0], (WALL[0] + WALL[1]) / 2, WALL[1], GUN - 0.003, GUN, ...DECK, DECK[0] + 0.0015, DECK[1] - 0.0015, ...BAYS, BAYS[0] + 0.0015, BAYS[1] - 0.0015])].sort((a, b) => a - b);
  const vs = [...half, ...half.toReversed().slice(1).map((v) => 1 - v)], within = (f, [a, b]) => f > a + 1e-3 && f < b - 1e-3, lit = (u) => u > 0.1 && u < 0.93;
  skin.core(steps(0, 1, 90), vs, (u, v) => (fold(v) >= GUN - 1e-6 && u > 0.2 && u < 0.8 ? 30 : within(fold(v), SLIT) ? 26 : (within(fold(v), DECK) || within(fold(v), BAYS)) && u > 0.17 && u < 0.89 ? 30 : 8), (u, v) => {
    const f = fold(v);
    if (within(f, SLIT)) return { m: 'hull', kind: gallery, street: 1 };
    return within(f, WALL) && lit(u) ? { m: 'dark', kind: gallery, street: 0.35 } : { m: 'dark', kind: works, street: 0.75 };
  });
  const hole = (a, b, s) => (s > 0 ? around(a, b, TORN) : [[a, b]]), fine = { round: 70, long: 56 };
  skin.band(0.008, 0.994, 0, 0.032, { ...fine, m: 'white', shade: 0.9, lift: 13, wall: 20, tile: 0.27, kind: 0, gap: 1.5 });
  skin.band(0.008, 0.994, 0.032, 0.088, { ...fine, m: 'plate', lift: 9, tile: 0.18, shift: 0.3, kind: 0 });
  skin.band(0.008, 0.99, 0.088, AT[3], { ...fine, m: 'hull', lift: 10, tile: 0.15, shift: 0.55, skip: hole });
  skin.band(0.008, 0.985, AT[3], SLIT[0], { ...fine, m: 'plate', lift: 15, wall: 26, bevel: 5, tile: 0.22, shift: 0.1, skip: hole });
  skin.band(0.008, 0.985, SLIT[1], DECK[0], { ...fine, m: 'plate', lift: 12, wall: 24, bevel: 4, tile: 0.2, shift: 0.42, shade: 0.92 });
  for (const [a, b] of [[0.008, 0.18], [0.505, 0.555], [0.88, 0.985]]) skin.band(a, b, ...DECK, { ...fine, m: 'hull', lift: 9, tile: 0.14, shift: 0.2 });
  skin.band(0.008, 0.985, DECK[1], AT[8] + 0.016, { ...fine, m: 'white', shade: 0.85, lift: 12, tile: 0.24, shift: 0.5, kind: 0 }); // the shoes of the keels
  skin.band(0.008, 0.985, AT[8] + 0.016, BAYS[0], { ...fine, m: 'plate', lift: 8, tile: 0.17, shift: 0.15, shade: 0.9 });
  skin.band(0.008, 0.985, WALL[1], GUN, { ...fine, m: 'plate', lift: 7, tile: 0.2, shift: 0.35, shade: 0.9 });
  skin.band(0.008, 0.985, BAYS[1], WALL[0], { m: 'white', shade: 0.85, lift: 9, tile: 0.2, kind: 0, gap: 1 });
  for (const [a, b] of [[0.008, 0.18], [0.5, 0.56], [0.88, 0.985]]) skin.band(a, b, ...BAYS, { ...fine, m: 'hull', lift: 8, tile: 0.3 });
  for (const [a, b] of [[0.008, 0.1], [0.93, 0.985]]) skin.band(a, b, ...WALL, { ...fine, m: 'hull', lift: 8, tile: 0.3 });
  for (const [a, b] of [[0.008, 0.19], [0.81, 0.985]]) skin.band(a, b, GUN, 0.5, { m: 'plate', lift: 4, gap: 0, bevel: 0, tile: 0.3 });
  for (let u = 0.1; u < 0.931; u += 0.0208) skin.band(u - 0.0022, u + 0.0022, ...WALL, { m: 'steel', kind: 0, lift: 3, wall: 12, gap: 0, tile: 1 });
  const bays = [1, -1].flatMap((s) => [[0.18, 0.505, 8, DECK], [0.555, 0.88, 8, DECK], [0.18, 0.5, 9, BAYS], [0.56, 0.88, 9, BAYS]].flatMap(([a, b, n, [c, d]]) => launchDeck(k, skin, a, b, ...(s > 0 ? [c, d] : [1 - d, 1 - c]), n, 30, c === BAYS[0])));
  mended(k, skin, r, ...TORN, 0.088, SLIT[0]);
  // the gun: the walls of the vault are the inner sides of the keels, found on the skin
  const inner = [...Array(9)].map((_, i) => AT[8] + ((AT[12] - AT[8]) * i) / 8), sheet = steps(0, 1, 60).map((u) => inner.map((v) => surface(u, v)));
  const wall = (x, y) => { // z of the skin there: from the row of points nearest along, then by height
    let z = 0, best = Infinity;
    for (const row of sheet) for (let j = 0; j + 1 < row.length; j++) {
      const [p, q] = [row[j], row[j + 1]], t = Math.min(1, Math.max(0, (y - p[1]) / (q[1] - p[1] || 1))), d = Math.hypot(p[0] + (q[0] - p[0]) * t - x, 3 * (p[1] + (q[1] - p[1]) * t - y));
      if (d < best) { best = d; z = p[2] + (q[2] - p[2]) * t; }
    }
    return z;
  };
  const uOf = (x) => (LONG - x) / (2 * LONG), axis = (x) => -46 * high(uOf(x)) - 8, tall = (x) => 104 * high(uOf(x)), ROOF = LONG - 520, TIP = LONG - 6;
  const { ahead: AHEAD, share: SHARE, wide: [BORE, MOUTH], ribs: RIBS, pivot: [, y] } = ARK.barrel;
  k.turning(() => longBarrel(k, { from: [LONG - 300, y, BORE], to: [LONG + AHEAD, y, MOUTH], ribs: RIBS, ahead: SHARE }));
  bowGun(k, {
    x0: -LONG + 170, x1: TIP, ahead: SHARE, wall, axis, tall, roof: (x) => surface(uOf(x), 0.5)[1],
    yokes: [...steps(-LONG + 260, ROOF - 60, 13).map((x) => [x, 34, 20, false]), [ROOF + 130, 54, 26, true], [ROOF + 270, 50, 24, true], [ROOF + 395, 46, 22, true], [TIP - 22, 56, 24, true]],
  });
  const gun = [LONG + AHEAD + 26, y, 0];
  for (const s of [1, -1]) for (let i = 0; i < 7; i++) battery(k, skin, 0.14 + i * 0.12, s > 0 ? AT[8] + 0.001 : 1 - AT[8] - 0.001, 30, s * (0.5 + ((i * 0.37) % 0.6)));
  skin.cap(0, 30, vs, { m: 'dark', kind: works, street: 0.5 }); skin.cap(1, 46, vs, { m: 'dark', kind: works, street: 0.15 });
  const lamp = [LONG - 404, 46, 0];
  greatLamp(k, lamp, 40);
  k.mirror((s) => k.beam([LONG - 420, 48, s * 30], [LONG - 560, 56, s * 60], [30, 34], { m: 'plate' }));
  k.mirror((s) => { nozzle(k, -LONG - 4, 70, s * 60, 44); nozzle(k, -LONG + 6, 40, s * 168, 44); nozzle(k, -LONG + 40, -62, s * 232, 36); });
  for (let i = 1; i < 14; i++) for (const s of [1, -1]) k.light(skin.lifted(i / 14, s > 0 ? AT[8] : 1 - AT[8], [0, -1, 0], 12), 9, 'run');
  for (const s of [1, -1]) { k.light([LONG + 10, -10, s * PROW * 0.8], 26, s > 0 ? 'starboard' : 'port', 0.7); k.light(skin.lifted(0.98, 0.5 - s * 0.3, [0, 0, s], 14), 18, s > 0 ? 'starboard' : 'port', 0.7, 0.5); }
  return { lamp, gun, bays };
}
