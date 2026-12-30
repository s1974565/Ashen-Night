// The shape of a section of the swarm's roof: a crust metres thick from rim to rim and down into the walls of the pit, broken into pieces that fit into each other without a
// gap (pieces.js) and fall one by one, with rubble in between; folds, stalactites, roots and sacs on its underside, pillars up to it.
import { BREACH, RENDER } from '../../config/index.js';
import { channels } from '../look.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { fbm, ridged, valueNoise } from '../../core/noise.js';
import { panelIn, roofOver, roofPanels, roofUnder, shaft, strays } from '../../core/roof.js';
import { cutUp } from './pieces.js';
import { createShell } from './shell.js';

const R = RENDER.roof, { beyond: BEYOND, end: END } = BREACH.roof, [W] = BREACH.arena, OUT = BEYOND + R.rim.out;
const linear = (hex) => channels(hex).map((c) => (c / 255) ** 2.2);
const [FLESH, CRUST, RAW, BONE] = [R.flesh.map(linear), R.crust.map(linear), linear(R.raw), linear(R.bone)];

const LIP = [0, 0.12, 0.27, 0.42, 0.58, 0.74, 0.88, 1]; // shares of its thickness at which the broken face of the lip is modelled; the others are seen only as they fall

/** One of the colours, blended by n (0..1). */
function blend(colors, n, k) {
  const at = clamp(n, 0, 0.999) * (colors.length - 1), i = Math.floor(at), t = at - i;
  return colors[i].map((c, j) => lerp(c, colors[i + 1][j], t) * k);
}

/** The surfaces over a pit whose ground is ground(x, y): under(x, y) and over(x, y), absolute. Beyond the arena they go down into its walls, or to the ground where those are cut through. */
function surfaces(ground) {
  const rim = (x, y) => Math.max(smoothstep(0, 1, (Math.abs(x - W / 2) - W / 2 - BEYOND) / R.rim.out), smoothstep(0, 1, (END - y) / R.rim.north));
  const { across, deep, along, fine } = R.fold;
  return {
    under(x, y) {
      const fold = ridged(x / across, y / along, 51, 2) ** 2 * deep, h = roofUnder(x, y) + deep * 0.3 - fold - (fbm(x / 125, y / 125, 53, 3) - 0.3) * fine, s = rim(x, y);
      return s > 0 ? lerp(h, ground(x, y) - 80, s) : h;
    },
    over(x, y) {
      const h = roofOver(x, y) + (fbm(x / 95, y / 95, 57, 3) - 0.5) * R.crag, s = rim(x, y);
      return s > 0 ? lerp(h, ground(x, y) - 12, s) : h;
    },
  };
}

/** Where a point of the even lattice lies: no two pieces alike, and the lip winding and ragged. The same for both sections that meet there. */
function warp(x, y) {
  const { wide, by, fine, fineBy } = R.warp;
  return [x + (valueNoise(x / wide, y / wide, 61) - 0.5) * by + (valueNoise(x / fine, y / fine, 63) - 0.5) * fineBy,
    y + strays(x) + (valueNoise(x / wide, y / wide, 67) - 0.5) * by * 1.3 + (valueNoise(x / fine, y / fine, 69) - 0.5) * fineBy * 1.5];
}

/** Step generator: the crust of a section, piece by piece, each in the shell of the panel that its middle lies in: over(x, y). */
function* crust(shellAt, rng, { from, to }, { under, over }, ground, cell) {
  const nx = Math.round((W + 2 * OUT) / cell), north = to === END ? to - R.rim.north : to, ny = Math.max(4, Math.round((from - north) / cell));
  const X = [], U = [], O = []; // of the lattice, a row of points more all around for the normals
  for (let j = -1; j <= ny + 1; j++) {
    const row = Array.from({ length: nx + 3 }, (_, i) => warp(lerp(-OUT, W + OUT, (i - 1) / nx), lerp(from, north, j / ny)));
    X.push(row);
    U.push(row.map(([x, y]) => under(x, y)));
    O.push(row.map(([x, y]) => over(x, y)));
    if (j % 2 === 0) yield;
  }
  /** The normal of a surface at a point of the lattice. */
  const slope = (H, j, i, up) => {
    const [ax, ay] = X[j][i - 1], [bx, by] = X[j][i + 1], [cx, cy] = X[j - 1][i], [dx, dy] = X[j + 1][i], ah = H[j][i - 1], bh = H[j][i + 1], ch = H[j - 1][i], dh = H[j + 1][i];
    const e = [bx - ax, bh - ah, by - ay], f = [dx - cx, dh - ch, dy - cy], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], k = (up === n[1] > 0 ? 1 : -1) / Math.hypot(...n);
    return n.map((v) => v * k);
  };
  const skinOf = (colors, seed, k0, k1) => (_, [x, y, z]) => { const n = fbm(x / 170, z / 170 + y / 400, seed, 2); return blend(colors, (n - 0.25) * 2, lerp(k0, k1, valueNoise(x / 60, z / 60, seed + 5))); };
  const flesh = skinOf(FLESH, 71, 0.7, 1.15), rock = skinOf(CRUST, 73, 0.75, 1.2), broken = (t, p) => blend([FLESH[0], RAW, CRUST[2], CRUST[1], CRUST[0]], clamp(t + (fbm(p[0] / 160, p[1] / 45, 79, 2) - 0.5) * 0.9, 0, 1), 0.65 + 0.7 * valueNoise(p[0] / 40, (p[1] + p[2]) / 40, 75));
  const place = (a) => [Math.floor(a / (nx + 1)) + 1, (a % (nx + 1)) + 1]; // of a point of a piece, in the lists above
  const between = (a, h) => { // a point of the rock itself, at the share h of its thickness; where it breaks across it is as rough as its sides
    const [j, i] = place(a), [x, y] = X[j][i];
    return [x, lerp(U[j][i], O[j][i], h > 0 && h < 1 ? clamp(h + (fbm(x / 80, y / 80, 87, 2) - 0.5) * 0.7, 0.15, 0.85) : h), y];
  };
  const LEVEL = [0, 1, 0];
  /** One piece: its rock from the share h0 of the thickness up to h1. */
  const piece = ({ r, triangles, loops }, h0, h1) => {
    const own = [...new Set(triangles.flat())], number = new Map(own.map((a, k) => [a, k])), local = triangles.map((t) => t.map((a) => number.get(a)));
    const middle = own.reduce((sum, a) => between(a, (h0 + h1) / 2).map((v, k) => v / own.length + sum[k]), [0, 0, 0]), S = shellAt(middle[0], middle[2]);
    S.begin(middle, R.slab.sizes[0].r / r);
    const face = (h, up) => {
      const at = own.map((a) => between(a, h)), outer = h === (up ? 1 : 0);
      S.patch(at, own.map((a) => (outer ? slope(up ? O : U, ...place(a), up) : LEVEL.map((v) => (up ? v : -v)))), local, outer ? (up ? rock : flesh) : (_, p) => broken(h, p), { flip: !up, back: outer ? +up : 0.5 });
    };
    face(h0, false);
    face(h1, true);
    // around it, where it breaks off: bulging, so that it is rock and no cut
    for (const loop of loops) {
      const n = loop.length, points = loop.map((a) => X[place(a)[0]][place(a)[1]]), lip = loop.some((a) => a <= nx);
      const out = points.map((_, k) => { const [ax, ay] = points[(k + n - 1) % n], [bx, by] = points[(k + 1) % n], d = Math.hypot(bx - ax, by - ay) || 1; return [(ay - by) / d, (bx - ax) / d]; });
      S.skin((lip ? LIP : h1 - h0 < 1 ? [0, 0.5, 1] : [0, 0.3, 0.7, 1]).map((s) => loop.map((a, k) => {
        const [x, y, z] = between(a, h0 + (h1 - h0) * s === h1 ? h1 : lerp(h0, h1, s)), far = Math.sin(s * Math.PI) * R.bulge * (h1 - h0) * (1.9 * fbm(x / 90 + s * 1.6, z / 90 - s * 1.9, 77, 3) - 0.35);
        return [x + out[k][0] * far, y, z + out[k][1] * far];
      })), (s, p) => broken(lerp(h0, h1, s), p), { back: 0.5, flip: true, closed: true });
    }
  };
  const pieces = yield* cutUp(rng, nx, ny, (j, i) => X[j + 1][i + 1], R.slab);
  for (const [k, p] of pieces.entries()) {
    if (p.triangles.every((t) => t.every((a) => { const [j, i] = place(a); return O[j][i] < ground(...X[j][i]) - 15; }))) continue; // all of it in the wall of the pit
    const whole = p.r >= R.slab.split || p.loops.some((loop) => loop.some((a) => a <= nx));
    if (whole) piece(p, 0, 1);
    else for (const [h0, h1] of [[0, 0.5], [0.5, 1]]) piece(p, h0, h1);
    if (k % 8 === 0) yield;
  }
  // rubble that nobody sees until the rock around it breaks
  for (let k = 0; k < R.rubble.n; k++) {
    const j = rng.int(2, ny - 1), i = rng.int(2, nx - 1), [x, y] = X[j][i], r = rng.range(...R.rubble.size) * (rng.chance(0.15) ? 1.6 : 1), h = lerp(U[j][i], O[j][i], rng.range(0.4, 0.6));
    if (O[j][i] - U[j][i] < r * 3 || h < ground(x, y)) continue;
    const S = shellAt(x, y);
    S.begin([x, h, y], R.rubble.spin);
    S.rock([x, h, y], r, (_, p) => broken(rng.next(), p), 0.5);
  }
}

/** What hangs from the underside: stalactites, roots, some with a sac of light at the end, most of all along the lip. */
function hangings(shellAt, rng, { from, to }, { under }, k) {
  const H = R.hanging, tone = (c, k0, k1) => (t) => c.map((v) => v * lerp(k0, k1, t));
  const spot = (y) => { const x = rng.range(-BEYOND * 0.5, W + BEYOND * 0.5); return [x, y + strays(x)]; }, place = () => spot(lerp(from - 60, to + 60, rng.next())), lip = () => spot(from - rng.range(25, 130));
  /** Cone of stone and slime, thick where it grows out of the rock. */
  const drip = ([x, y], long) => {
    const top = under(x, y) + 34, r = 9 + long * rng.range(0.13, 0.2), lean = [rng.range(-0.1, 0.1) * long, rng.range(-0.1, 0.1) * long], bump = rng.range(0, 9);
    const S = shellAt(x, y);
    S.begin([x, top - long * 0.3, y]);
    S.tube([0, 0.1, 0.25, 0.5, 0.75, 1].map((t) => [x + lean[0] * t, top - (long + 34) * t, y + lean[1] * t]),
      (t, a) => Math.max(0.5, r * ((1 - t) ** 1.5 + 0.9 * Math.max(0, 0.2 - t) * 4) * (1 + 0.18 * Math.sin(a * 3 + bump + t * 5))), 7, tone(rng.pick(FLESH), 0.8, 1.35));
  };
  const root = ([x, y], long, thick, sac) => {
    const top = under(x, y) + 20, lean = rng.range(-0.12, 0.12) * long, at = (h) => [x + lean * (h / long) ** 2, top - h, y];
    const S = shellAt(x, y);
    S.begin([x, top - long * 0.3, y]);
    S.tube([0, 0.3, 0.7, 1].map((t) => at(t * (long + 20))), (t) => (sac ? 0.5 : 1 - t * 0.95) * thick + (1 - t) ** 4 * thick * 2, 5, tone(BONE, 0.7, 0.9));
    if (sac) S.tube([-0.4, 0.6, 1.7, 2.4].map((h) => at(long + 20 + sac * h)), (t) => sac * [0.35, 1, 0.8, 0.05][Math.round(t * 3)], 6, tone(BONE, 1, 1), { glow: 1 });
  };
  for (let i = 0; i < H.drips * k; i++) drip(place(), rng.range(...H.drip) * (rng.chance(0.2) ? 1.5 : 1));
  for (let i = 0; i < H.lip * k; i++) (rng.chance(0.6) ? drip(lip(), rng.range(...H.drip)) : root(lip(), rng.range(...H.root), rng.range(4, 9), 0));
  for (let i = 0; i < H.roots * k; i++) root(place(), rng.range(...H.root), rng.range(3, 7), rng.chance(H.sacs) ? rng.range(...H.sac) : 0);
}

/** What joins the pillars of the map (obstacles, of which only the stump outlasts the roof) to the ceiling, and roots as thick as a house from the walls up to it. */
function shafts(shellAt, rng, { from, to }, { under }, ground, pillars) {
  const P = R.shafts, tone = (t) => blend(FLESH, 0.3 + 0.5 * t, 0.95), bark = (t, [x, y, z]) => blend(FLESH, 0.3 + 0.5 * t, lerp(0.4, 0.95, smoothstep(0, 0.5, t)) * lerp(0.75, 1.25, valueNoise((x + z) / 14, y / 70, 77))); // darker toward the stump it stands on
  for (const { x, y, r, height } of pillars) {
    if (y - strays(x) > from + P.over || y - strays(x) <= to) continue;
    const foot = ground(x, y) + height * P.into, top = under(x, y) + 50, lean = [rng.range(-1, 1) * P.lean, rng.range(-1, 1) * P.lean], bump = rng.range(0, 9);
    if (top - foot < 60) continue;
    shellAt(x, y).tube(Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [x + lean[0] * t * t, lerp(foot, top, t), y + lean[1] * t * t]; }),
      (t, a) => r * shaft(t) * P.wide * (1 + 0.14 * Math.sin(a * 4 + bump + t * 3) + 0.08 * Math.sin(a * 7 - t * 9) + 0.07 * Math.sin(t * 13 + bump)), 14, bark, { run: 3 });
  }
  for (const side of [-1, 1]) for (let y = from - rng.range(60, 200); y > to + 60; y -= rng.range(...P.every)) {
    const bump = rng.range(0, 9), x1 = W / 2 + side * (W / 2 - rng.range(150, 900)), y1 = y - rng.range(-260, 260), x0 = W / 2 + side * (W / 2 + rng.range(180, 330)), low = ground(x0, y1) + rng.range(20, 160), r1 = rng.range(...P.root);
    shellAt(x1, y1).tube(Array.from({ length: 13 }, (_, i) => { const t = i / 12, px = lerp(x0, x1, t); return [px, lerp(low, under(x1, y1) + 24, Math.sin((t * Math.PI) / 2) ** 0.8), y1 + Math.sin(t * 5 + bump) * 30]; }),
      (t, a) => r1 * lerp(1.35, 0.8, t) * (1 + 0.12 * Math.sin(a * 3 + bump + t * 8)), 8, tone, { run: 4 });
  }
}

/**
 * Step generator: section `line` of the vault, {from, to}, as one geometry for each of its panels, west to east. ground(x, y); pillars: of the map [{x, y, r, height}]; quality: cell
 * of its lattice, share of what hangs from it.
 */
export function* sectionGeometries(line, span, ground, pillars, rng, { cell, share }) {
  const shells = new Map(), F = surfaces(ground), shellAt = (x, y) => shells.get(panelIn(line, x, y));
  roofPanels.forEach((p, i) => { if (p.line === line) shells.set(i, createShell(rng, ground, R.fall.spin)); });
  yield* crust(shellAt, rng, span, F, ground, cell);
  yield;
  hangings(shellAt, rng, span, F, share);
  yield;
  shafts(shellAt, rng, span, F, ground, pillars);
  yield;
  const all = [];
  for (const S of shells.values()) all.push(yield* S.geometry());
  return all;
}
