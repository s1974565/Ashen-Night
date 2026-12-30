import type { Bricks, Block } from './bricks.ts';
import type { Skin } from './skin.ts';
// Parts that every shape of the ark has: the rows of its hangars, the great lamp, its one gun, its engines, and the flank that was torn open. All of it lies in the hull.
import { Vector3 } from 'three';
import { ball, cyl, lathe } from '../../../models/kit.ts';
import { KIND } from './bricks.ts';

interface Bow {
  x0: number; x1: number; wall: (posX: number, posY: number) => number; roof: (posX: number) => number;
  axis: (posX: number) => number; tall: (posX: number) => number; yokes: [number, number, number, boolean?][]; ahead: number;
}

const PI = Math.PI;

/**
 * A launch deck: a row of n great mouths in a trench of the skin between v0 (its upper edge) and v1, from u0 to u1, `deep` under the skin: lit halls with craft in them, a bright sill, and lamps that lead out of
 * each. inner: the wall faces the middle of the ship, so that its lower edge comes first. Returns the middle of every mouth, [x, y, z] of ark space.
 */
export function launchDeck(bricks: Bricks, skin: Skin, u0: number, u1: number, v0: number, v1: number, count: number, deep = 24, inner = false) {
  const width = (u1 - u0) / count, dv = v1 - v0, out = [], flat = { gap: 0, bevel: 0, wall: 2 }, port = v1 > 0.5, sill = port !== inner ? v0 : v1, up = port !== inner ? -dv : dv;
  const from = (start: number, end: number) => ([sill - up * start, sill - up * end] as [number, number]).sort((point, nextPoint) => point - nextPoint); // shares of the height above the sill
  for (let index = 0; index < count; index++) {
    const start = u0 + index * width, middle = start + width / 2, span = (color: number, depth: number): [number, number] => [start + width * color, start + width * depth];
    skin.plate(...span(0.13, 0.87), ...from(0.1, 0.9), { ...flat, lift: 1.5 - deep, m: 'bay', on: 'glow', shade: 0.34 });
    skin.plate(...span(0.15, 0.85), ...from(0.76, 0.86), { ...flat, lift: 4 - deep, m: 'bay', on: 'glow', shade: 1.3 });
    for (const [color, depth, entry] of [[0.18, 0.44, 0.2], [0.27, 0.35, 0.32], [0.5, 0.84, 0.18], [0.7, 0.77, 0.34]]) skin.plate(
      ...span(color, depth), ...from(0.1, entry), { gap: 0, bevel: 2, wall: 8, lift: 10 - deep, m: 'dark' }
    ); // craft on their stands
    skin.plate(...span(0.1, 0.9), ...from(0.0, 0.1), { gap: 0, bevel: 0, wall: deep, lift: 2, m: 'line', on: 'glow', shade: 0.75 }); // the lit sill
    for (const [color, depth] of [[-0.04, 0.12], [0.88, 1.04]]) skin.plate(...span(color, depth), v0, v1, { lift: 9, wall: deep + 9, gap: 0.6, bevel: 3, m: index % 3 ? 'plate' : 'white' });
    skin.plate(...span(0.12, 0.88), ...from(0.9, 1.0), { gap: 0, bevel: 1, lift: 6, wall: deep, m: 'red' });
    const across = (v0 + v1) / 2, normal = skin.normal(middle, across), at = skin.lifted(middle, across, normal, 4);
    out.push(at);
    for (let row = 0; row < 3; row++) bricks.light(skin.lifted(middle, sill, normal, 14 + row * 16), 7, 'bay', 1.4, -row * 0.22);
  }
  return out;
}

/** The lamp: a core r wide with a lens ahead of it, in rings. */
export function greatLamp(bricks: Bricks, [posX, posY, posZ]: readonly number[], radius: number) {
  bricks.body(ball(radius, 2), { at: [posX, posY, posZ], m: 'lamp', on: 'glow' });
  bricks.body(
    lathe([[radius * 1.02, -radius * 0.2], [radius * 1.3, -radius * 0.3], [radius * 1.36, radius * 0.35], [radius * 1.12, radius * 0.4], [radius * 1.02, -radius * 0.2]], 24),
    { at: [posX, posY, posZ], rot: [0, 0, -PI / 2], m: 'steel' }
  );
  bricks.body(
    lathe([[radius * 1.3, -radius * 0.7], [radius * 1.62, -radius * 0.8], [radius * 1.66, -radius * 0.1], [radius * 1.42, 0], [radius * 1.3, -radius * 0.7]], 24),
    { at: [posX, posY, posZ], rot: [0, 0, -PI / 2], m: 'dark' }
  );
}

/**
 * The gun against asteroids: the whole gap between the keels is its barrel. Rails of light run along both of its walls from the stern to the tips of the prows, through yoke after yoke that spans the gap; where the
 * back ends, the last ones stand free between the prows as pairs of claws, open above and below. wall(x, h): z of the wall at x and height h; roof(x): height of the ceiling, or null ahead of it; lines: heights of the rails (shares of the
 * room under the axis); axis(x): height of the line of fire. All that lights up as it charges is KIND.charge, with its share of the way from the mouth (0..1): the last `ahead` of it is the long barrel's.
 */
export function bowGun(bricks: Bricks, { x0, x1, wall, roof, axis, tall, yokes, ahead }: Bow) {
  const way = (posX: number) => ahead + ((1 - ahead) * (x1 - posX)) / (x1 - x0), glow = (posX: number, shade: number): Block => ({
    m: 'gun', on: 'glow', shade, kind: KIND.charge, street: [way(posX), way(posX)]
  });
  const count = 44;
  bricks.mirror((side) => {
    for (let index = 0; index < count; index++) {
      const start = x0 + ((x1 - x0) * index) / count, end = x0 + ((x1 - x0) * (index + 1)) / count;
      for (const [height, width] of [[0.3, 15], [-0.3, 15]]) {
        const pointAt = (posX: number, inn: number) => { const posY = axis(posX) + height * tall(posX); return [posX, posY, side * (wall(posX, posY) - inn)]; };
        bricks.beam(pointAt(start, 2), pointAt(end, 2), [14, width * 1.7], { m: 'dark' });
        bricks.beam(pointAt(start, 10), pointAt(end, 10), [5, width * 0.62], glow((start + end) / 2, 1.7));
      }
    }
  });
  for (const [posX, long, thick, free] of yokes) {
    const y0 = axis(posX), up = free ? tall(posX) * 0.8 : roof(posX) - y0 - 6, down = tall(posX) * (free ? 0.8 : 0.72), segments = free ? 28 : 20;
    const point = (angle: number, inn: number) => { const cosine = Math.cos(angle), height = Math.sin(angle), posY = y0 + height * (height > 0 ? up : down), posZ = cosine * (wall(posX, posY) + 4); return [posY - Math.sign(height) * Math.abs(height) * inn, posZ - Math.sign(cosine) * Math.abs(cosine) ** 0.5 * inn]; };
    // a ring, or a yoke that is open below: from one keel over the ceiling to the other
    const from = free ? -Math.PI / 2 : -0.62, to = free ? Math.PI * 1.5 : Math.PI + 0.62;
    for (let index = 0; index < segments; index++) {
      if (free && Math.abs(Math.cos(from + ((to - from) * (index + 0.5)) / segments)) < 0.42) continue;
      const start = from + ((to - from) * index) / segments, end = from + ((to - from) * (index + 1)) / segments, seg = (inn: number, length: number, progress: number, block: Block, dx = 0) => {
        const [y1, z1] = point(start, inn), [y2, z2] = point(end, inn), [y3, z3] = point(start, inn + progress), [y4, z4] = point(end, inn + progress), localPoint = [];
        for (const [posY, posZ] of [[y1, z1], [y2, z2]]) localPoint.push([posX + dx - length / 2, posY, posZ], [posX + dx + length / 2, posY, posZ]);
        for (const [posY, posZ] of [[y3, z3], [y4, z4]]) localPoint.push([posX + dx - length / 2, posY, posZ], [posX + dx + length / 2, posY, posZ]);
        bricks.hexa(localPoint, block);
      };
      seg(-6, long, thick, { m: free ? (index % 7 === 3 ? 'white' : 'hull') : index % 5 === 2 ? 'white' : 'plate' });
      seg(thick - 6, long * 0.66, 5, { m: 'dark' });
      seg(thick - 1.5, long * 0.26, 3, glow(posX, free ? 2.6 : 2.1));
      if (free) seg(-2, long * 0.16, thick * 0.6, glow(posX, 2.2), long * 0.54);
    }
  }
}

/**
 * What stands out ahead of the prows: a long slender barrel, four rails held by ribs, narrower toward its mouth, open all round. from, to: [x, y, half its width]; ribs: how many, closer and closer toward the mouth;
 * ahead: share of the charging that is its own: rib after rib lights up.
 */
export function longBarrel(bricks: Bricks, { from: [x0, y0, r0], to: [x1, y1, r1], ribs, ahead }: { from: number[]; to: number[]; ribs: number; ahead: number }) {
  const at = (along: number, angle: number, more = 1) => { const radius = (r0 + (r1 - r0) * along) * more; return [
    x0 + (x1 - x0) * along, y0 + (y1 - y0) * along + Math.sin(angle) * radius, Math.cos(angle) * radius
  ]; };
  const lit = (along: number, shade: number): Block => ({ m: 'gun', on: 'glow', shade, kind: KIND.charge, street: [ahead * (1 - along), ahead * (1 - along)] });
  const parts = 16, sides = 12;
  for (let index = 0; index < 4; index++) {
    const angle = (index + 0.5) * (Math.PI / 2);
    for (let row = 0; row < parts; row++) {
      const along = row / parts, across = (row + 1) / parts, slim = 1 - 0.45 * along;
      bricks.beam(at(along, angle), at(across, angle), [20 * slim, 26 * slim], { m: row % 5 === 2 ? 'white' : 'plate' });
      bricks.beam(at(along, angle, 0.8), at(across, angle, 0.8), [7 * slim, 10 * slim], lit((along + across) / 2, 1.6));
    }
  }
  /** A ring round the barrel at u, `long` along it, between `inn` and `out` times its half width. */
  const ring = (along: number, long: number, inn: number, out: number, block: Block) => {
    for (let index = 0; index < sides; index++) {
      const point = [];
      for (const more of [inn, out]) for (const angle of [index, index + 1]) { const [posX, posY, posZ] = at(along, (angle / sides) * Math.PI * 2, more); point.push(
        [posX - long / 2, posY, posZ], [posX + long / 2, posY, posZ]
      ); }
      bricks.hexa(point, block);
    }
  };
  for (let index = 0; index < ribs; index++) {
    const along = 1 - (1 - index / (ribs - 1)) ** 1.25, last = index === ribs - 1;
    ring(along, last ? 40 : 17, 1.02, last ? 1.62 : 1.38, { m: last || index % 4 === 0 ? 'white' : 'hull' });
    ring(along, last ? 15 : 7, last ? 1.6 : 1.36, last ? 1.7 : 1.44, lit(along, 2.6));
    ring(along, last ? 26 : 9, 0.95, 1.03, lit(along, 2.2));
  }
}

/** A battery on the skin at (u, v): a low round mount, a turret on it and its two long barrels, `size` across, turned by `yaw` about the way out of the skin. */
export function battery(bricks: Bricks, skin: Skin, along: number, across: number, size: number, yaw: number) {
  const count = new Vector3(...skin.normal(along, across)), base = new Vector3(...skin.at(along, across)).addScaledVector(count, 7), ahead = new Vector3(1, 0, 0).addScaledVector(count, -count.x).normalize().applyAxisAngle(count, yaw), side = count.clone().cross(ahead);
  const at = (factor: number, offset: number, height: number) => base.clone().addScaledVector(ahead, factor * size).addScaledVector(side, offset * size).addScaledVector(count, height * size).toArray();
  bricks.beam(at(0, 0, -0.3), at(0, 0, 0.22), [size * 1.1, size * 1.1], { m: 'dark' });
  bricks.beam(at(-0.42, 0, 0.4), at(0.4, 0, 0.36), [size * 0.8, size * 0.42], { m: 'plate' });
  bricks.beam(at(-0.44, 0, 0.62), at(0.1, 0, 0.6), [size * 0.5, size * 0.12], { m: 'red' });
  for (const localSide of [-0.2, 0.2]) { bricks.beam(at(0.3, localSide, 0.38), at(1.5, localSide, 0.44), [size * 0.14, size * 0.14], { m: 'hull' }); bricks.beam(
    at(1.36, localSide, 0.434), at(1.54, localSide, 0.442), [size * 0.2, size * 0.2], { m: 'dark' }
  ); }
  bricks.light(at(-0.1, 0, 0.66), 5, 'port');
}

/** An engine at the stern, r wide, blowing toward -X, sunk into it. */
export function nozzle(bricks: Bricks, posX: number, posY: number, posZ: number, radius: number) {
  bricks.body(
    lathe([[radius * 0.8, radius * 0.4], [radius * 1.02, radius * 0.3], [radius * 1.06, -radius * 0.2], [radius * 0.96, -radius * 0.24], [radius * 0.8, radius * 0.4]], 24),
    { at: [posX, posY, posZ], rot: [0, 0, -PI / 2], m: 'dark' }
  );
  bricks.body(cyl(radius * 0.94, radius * 0.94, 2, 24), { at: [posX + radius * 0.2, posY, posZ], rot: [0, 0, PI / 2], m: 'drive', on: 'glow', shade: 0.55 });
  bricks.body(cyl(radius * 0.5, radius * 0.5, 2, 20), { at: [posX + radius * 0.16, posY, posZ], rot: [0, 0, PI / 2], m: 'drive', on: 'glow', shade: 1.6 });
}

const PATCHES = ['rust', 'hull', 'plate', 'deck', 'rust', 'hull', 'bone', 'plate', 'ochre', 'deck', 'teal'];
/** Where the flank was torn open and mended: the open core with its ribs, and long plates of whatever was at hand laid over most of it; the middle of the wound is still open. */
export function mended(bricks: Bricks, skin: Skin, radius: () => number, u0: number, u1: number, v0: number, v1: number, hard?: boolean) {
  for (let along = u0 + 0.004; along < u1; along += 0.011) skin.plate(
    along, along + 0.0018, v0, v1,
    { lift: 0, wall: 8, gap: 0, bevel: 0.5, m: radius() < 0.3 ? 'rust' : 'dark', kind: KIND.works, hard }
  );
  const nv = Math.max(2, Math.round((v1 - v0) / 0.0135));
  for (let row = 0; row < nv; row++) {
    const start = v0 + ((v1 - v0) * row) / nv, end = start + ((v1 - v0) / nv) * (radius() < 0.25 ? 1.9 : 1.02);
    for (let along = u0 - 0.012 * radius(); along < u1;) {
      const long = 0.012 + 0.034 * radius() ** 1.5, mid = (along + long / 2 - u0) / (u1 - u0) - 0.5, off = (row + 0.5) / nv - 0.5;
      if (radius() > 0.1 + 0.95 * Math.max(0, 1 - Math.hypot(mid * 2.6, off * 2.2) * 1.25)) skin.plate(
        along, Math.min(along + long, u1 + 0.012), start, Math.min(v1, end),
        { lift: 2.5 + radius() * 5, wall: 4, gap: 0.5, bevel: 0.8, m: PATCHES[Math.floor(radius() * PATCHES.length)], shade: 0.65 + radius() * 0.3, hard }
      );
      along += long;
    }
  }
}
