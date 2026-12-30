// Parts that every shape of the ark has: the rows of its hangars, the great lamp, its one gun, its engines, and the flank that was torn open. All of it lies in the hull.
import { Vector3 } from 'three';
import { ball, cyl, lathe } from '../../../models/kit.js';
import { KIND } from './bricks.js';

const PI = Math.PI;

/**
 * A launch deck: a row of n great mouths in a trench of the skin between v0 (its upper edge) and v1, from u0 to u1, `deep` under the skin: lit halls with craft in them, a bright sill, and lamps that lead out of
 * each. inner: the wall faces the middle of the ship, so that its lower edge comes first. Returns the middle of every mouth, [x, y, z] of ark space.
 */
export function launchDeck(k, skin, u0, u1, v0, v1, n, deep = 24, inner = false) {
  const w = (u1 - u0) / n, dv = v1 - v0, out = [], flat = { gap: 0, bevel: 0, wall: 2 }, port = v1 > 0.5, sill = port !== inner ? v0 : v1, up = port !== inner ? -dv : dv;
  const from = (a, b) => [sill - up * a, sill - up * b].sort((p, q) => p - q); // shares of the height above the sill
  for (let i = 0; i < n; i++) {
    const a = u0 + i * w, m = a + w / 2, span = (c, d) => [a + w * c, a + w * d];
    skin.plate(...span(0.13, 0.87), ...from(0.1, 0.9), { ...flat, lift: 1.5 - deep, m: 'bay', on: 'glow', shade: 0.34 });
    skin.plate(...span(0.15, 0.85), ...from(0.76, 0.86), { ...flat, lift: 4 - deep, m: 'bay', on: 'glow', shade: 1.3 });
    for (const [c, d, e] of [[0.18, 0.44, 0.2], [0.27, 0.35, 0.32], [0.5, 0.84, 0.18], [0.7, 0.77, 0.34]]) skin.plate(...span(c, d), ...from(0.1, e), { gap: 0, bevel: 2, wall: 8, lift: 10 - deep, m: 'dark' }); // craft on their stands
    skin.plate(...span(0.1, 0.9), ...from(0.0, 0.1), { gap: 0, bevel: 0, wall: deep, lift: 2, m: 'line', on: 'glow', shade: 0.75 }); // the lit sill
    for (const [c, d] of [[-0.04, 0.12], [0.88, 1.04]]) skin.plate(...span(c, d), v0, v1, { lift: 9, wall: deep + 9, gap: 0.6, bevel: 3, m: i % 3 ? 'plate' : 'white' });
    skin.plate(...span(0.12, 0.88), ...from(0.9, 1.0), { gap: 0, bevel: 1, lift: 6, wall: deep, m: 'red' });
    const v = (v0 + v1) / 2, normal = skin.normal(m, v), at = skin.lifted(m, v, normal, 4);
    out.push(at);
    for (let j = 0; j < 3; j++) k.light(skin.lifted(m, sill, normal, 14 + j * 16), 7, 'bay', 1.4, -j * 0.22);
  }
  return out;
}

/** The lamp: a core r wide with a lens ahead of it, in rings. */
export function greatLamp(k, [x, y, z], r) {
  k.body(ball(r, 2), { at: [x, y, z], m: 'lamp', on: 'glow' });
  k.body(lathe([[r * 1.02, -r * 0.2], [r * 1.3, -r * 0.3], [r * 1.36, r * 0.35], [r * 1.12, r * 0.4], [r * 1.02, -r * 0.2]], 24), { at: [x, y, z], rot: [0, 0, -PI / 2], m: 'steel' });
  k.body(lathe([[r * 1.3, -r * 0.7], [r * 1.62, -r * 0.8], [r * 1.66, -r * 0.1], [r * 1.42, 0], [r * 1.3, -r * 0.7]], 24), { at: [x, y, z], rot: [0, 0, -PI / 2], m: 'dark' });
}

/**
 * The gun against asteroids: the whole gap between the keels is its barrel. Rails of light run along both of its walls from the stern to the tips of the prows, through yoke after yoke that spans the gap; where the
 * back ends, the last ones stand free between the prows as pairs of claws, open above and below. wall(x, h): z of the wall at x and height h; roof(x): height of the ceiling, or null ahead of it; lines: heights of the rails (shares of the
 * room under the axis); axis(x): height of the line of fire. All that lights up as it charges is KIND.charge, with its share of the way from the mouth (0..1): the last `ahead` of it is the long barrel's.
 */
export function bowGun(k, { x0, x1, wall, roof, axis, tall, yokes, ahead }) {
  const way = (x) => ahead + ((1 - ahead) * (x1 - x)) / (x1 - x0), glow = (x, shade) => ({ m: 'gun', on: 'glow', shade, kind: KIND.charge, street: [way(x), way(x)] });
  const n = 44;
  k.mirror((s) => {
    for (let i = 0; i < n; i++) {
      const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n;
      for (const [h, w] of [[0.3, 15], [-0.3, 15]]) {
        const P = (x, inn) => { const y = axis(x) + h * tall(x); return [x, y, s * (wall(x, y) - inn)]; };
        k.beam(P(a, 2), P(b, 2), [14, w * 1.7], { m: 'dark' });
        k.beam(P(a, 10), P(b, 10), [5, w * 0.62], glow((a + b) / 2, 1.7));
      }
    }
  });
  for (const [x, long, thick, free] of yokes) {
    const y0 = axis(x), up = free ? tall(x) * 0.8 : roof(x) - y0 - 6, down = tall(x) * (free ? 0.8 : 0.72), m = free ? 28 : 20;
    const point = (a, inn) => { const c = Math.cos(a), h = Math.sin(a), y = y0 + h * (h > 0 ? up : down), z = c * (wall(x, y) + 4); return [y - Math.sign(h) * Math.abs(h) * inn, z - Math.sign(c) * Math.abs(c) ** 0.5 * inn]; };
    // a ring, or a yoke that is open below: from one keel over the ceiling to the other
    const from = free ? -Math.PI / 2 : -0.62, to = free ? Math.PI * 1.5 : Math.PI + 0.62;
    for (let i = 0; i < m; i++) {
      if (free && Math.abs(Math.cos(from + ((to - from) * (i + 0.5)) / m)) < 0.42) continue;
      const a = from + ((to - from) * i) / m, b = from + ((to - from) * (i + 1)) / m, seg = (inn, l, t, o, dx = 0) => {
        const [y1, z1] = point(a, inn), [y2, z2] = point(b, inn), [y3, z3] = point(a, inn + t), [y4, z4] = point(b, inn + t), p = [];
        for (const [y, z] of [[y1, z1], [y2, z2]]) p.push([x + dx - l / 2, y, z], [x + dx + l / 2, y, z]);
        for (const [y, z] of [[y3, z3], [y4, z4]]) p.push([x + dx - l / 2, y, z], [x + dx + l / 2, y, z]);
        k.hexa(p, o);
      };
      seg(-6, long, thick, { m: free ? (i % 7 === 3 ? 'white' : 'hull') : i % 5 === 2 ? 'white' : 'plate' });
      seg(thick - 6, long * 0.66, 5, { m: 'dark' });
      seg(thick - 1.5, long * 0.26, 3, glow(x, free ? 2.6 : 2.1));
      if (free) seg(-2, long * 0.16, thick * 0.6, glow(x, 2.2), long * 0.54);
    }
  }
}

/**
 * What stands out ahead of the prows: a long slender barrel, four rails held by ribs, narrower toward its mouth, open all round. from, to: [x, y, half its width]; ribs: how many, closer and closer toward the mouth;
 * ahead: share of the charging that is its own: rib after rib lights up.
 */
export function longBarrel(k, { from: [x0, y0, r0], to: [x1, y1, r1], ribs, ahead }) {
  const at = (u, a, more = 1) => { const r = (r0 + (r1 - r0) * u) * more; return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + Math.sin(a) * r, Math.cos(a) * r]; };
  const lit = (u, shade) => ({ m: 'gun', on: 'glow', shade, kind: KIND.charge, street: [ahead * (1 - u), ahead * (1 - u)] });
  const parts = 16, sides = 12;
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * (Math.PI / 2);
    for (let j = 0; j < parts; j++) {
      const u = j / parts, v = (j + 1) / parts, slim = 1 - 0.45 * u;
      k.beam(at(u, a), at(v, a), [20 * slim, 26 * slim], { m: j % 5 === 2 ? 'white' : 'plate' });
      k.beam(at(u, a, 0.8), at(v, a, 0.8), [7 * slim, 10 * slim], lit((u + v) / 2, 1.6));
    }
  }
  /** A ring round the barrel at u, `long` along it, between `inn` and `out` times its half width. */
  const ring = (u, long, inn, out, o) => {
    for (let i = 0; i < sides; i++) {
      const p = [];
      for (const more of [inn, out]) for (const a of [i, i + 1]) { const [x, y, z] = at(u, (a / sides) * Math.PI * 2, more); p.push([x - long / 2, y, z], [x + long / 2, y, z]); }
      k.hexa(p, o);
    }
  };
  for (let i = 0; i < ribs; i++) {
    const u = 1 - (1 - i / (ribs - 1)) ** 1.25, last = i === ribs - 1;
    ring(u, last ? 40 : 17, 1.02, last ? 1.62 : 1.38, { m: last || i % 4 === 0 ? 'white' : 'hull' });
    ring(u, last ? 15 : 7, last ? 1.6 : 1.36, last ? 1.7 : 1.44, lit(u, 2.6));
    ring(u, last ? 26 : 9, 0.95, 1.03, lit(u, 2.2));
  }
}

/** A battery on the skin at (u, v): a low round mount, a turret on it and its two long barrels, `size` across, turned by `yaw` about the way out of the skin. */
export function battery(k, skin, u, v, size, yaw) {
  const n = new Vector3(...skin.normal(u, v)), base = new Vector3(...skin.at(u, v)).addScaledVector(n, 7), ahead = new Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize().applyAxisAngle(n, yaw), side = n.clone().cross(ahead);
  const at = (f, o, h) => base.clone().addScaledVector(ahead, f * size).addScaledVector(side, o * size).addScaledVector(n, h * size).toArray();
  k.beam(at(0, 0, -0.3), at(0, 0, 0.22), [size * 1.1, size * 1.1], { m: 'dark' });
  k.beam(at(-0.42, 0, 0.4), at(0.4, 0, 0.36), [size * 0.8, size * 0.42], { m: 'plate' });
  k.beam(at(-0.44, 0, 0.62), at(0.1, 0, 0.6), [size * 0.5, size * 0.12], { m: 'red' });
  for (const s of [-0.2, 0.2]) { k.beam(at(0.3, s, 0.38), at(1.5, s, 0.44), [size * 0.14, size * 0.14], { m: 'hull' }); k.beam(at(1.36, s, 0.434), at(1.54, s, 0.442), [size * 0.2, size * 0.2], { m: 'dark' }); }
  k.light(at(-0.1, 0, 0.66), 5, 'port');
}

/** An engine at the stern, r wide, blowing toward -X, sunk into it. */
export function nozzle(k, x, y, z, r) {
  k.body(lathe([[r * 0.8, r * 0.4], [r * 1.02, r * 0.3], [r * 1.06, -r * 0.2], [r * 0.96, -r * 0.24], [r * 0.8, r * 0.4]], 24), { at: [x, y, z], rot: [0, 0, -PI / 2], m: 'dark' });
  k.body(cyl(r * 0.94, r * 0.94, 2, 24), { at: [x + r * 0.2, y, z], rot: [0, 0, PI / 2], m: 'drive', on: 'glow', shade: 0.55 });
  k.body(cyl(r * 0.5, r * 0.5, 2, 20), { at: [x + r * 0.16, y, z], rot: [0, 0, PI / 2], m: 'drive', on: 'glow', shade: 1.6 });
}

const PATCHES = ['rust', 'hull', 'plate', 'deck', 'rust', 'hull', 'bone', 'plate', 'ochre', 'deck', 'teal'];
/** Where the flank was torn open and mended: the open core with its ribs, and long plates of whatever was at hand laid over most of it; the middle of the wound is still open. */
export function mended(k, skin, r, u0, u1, v0, v1, hard) {
  for (let u = u0 + 0.004; u < u1; u += 0.011) skin.plate(u, u + 0.0018, v0, v1, { lift: 0, wall: 8, gap: 0, bevel: 0.5, m: r() < 0.3 ? 'rust' : 'dark', kind: KIND.works, hard });
  const nv = Math.max(2, Math.round((v1 - v0) / 0.0135));
  for (let j = 0; j < nv; j++) {
    const c = v0 + ((v1 - v0) * j) / nv, d = c + ((v1 - v0) / nv) * (r() < 0.25 ? 1.9 : 1.02);
    for (let u = u0 - 0.012 * r(); u < u1;) {
      const long = 0.012 + 0.034 * r() ** 1.5, mid = (u + long / 2 - u0) / (u1 - u0) - 0.5, off = (j + 0.5) / nv - 0.5;
      if (r() > 0.1 + 0.95 * Math.max(0, 1 - Math.hypot(mid * 2.6, off * 2.2) * 1.25)) skin.plate(u, Math.min(u + long, u1 + 0.012), c, Math.min(v1, d), { lift: 2.5 + r() * 5, wall: 4, gap: 0.5, bevel: 0.8, m: PATCHES[Math.floor(r() * PATCHES.length)], shade: 0.65 + r() * 0.3, hard });
      u += long;
    }
  }
}
