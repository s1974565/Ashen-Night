import type { HeightAt } from '../types.ts';
import type { Rng } from '../../core/rng.ts';
import type { Obstacle } from '../../sim/terrain.ts';
// The shape of a section of the swarm's roof: a crust metres thick from rim to rim and down into the walls of the pit, broken into pieces that fit into each other without a
// gap (pieces.ts) and fall one by one, with rubble in between; folds, stalactites, roots and sacs on its underside, pillars up to it.
import { BREACH, RENDER } from '../../config/index.ts';
import { channels } from '../look.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { fbm, ridged, valueNoise } from '../../core/noise.ts';
import { panelIn, roofOver, roofPanels, roofUnder, shaft, strays } from '../../core/world/roof.ts';
import { cutUp } from './pieces.ts';
import { createShell } from './shell.ts';

import type { Piece } from './pieces.ts';
type Span = { from: number; to: number };
type Surfaces = ReturnType<typeof surfaces>;
type ShellAt = (posX: number, posY: number) => ReturnType<typeof createShell>;

const roof = RENDER.roof, { beyond: BEYOND, end: END } = BREACH.roof, [halfWidth] = BREACH.arena, OUT = BEYOND + roof.rim.out;
const linear = (hex: number) => channels(hex).map((color) => (color / 255) ** 2.2);
const [FLESH, CRUST, RAW, BONE] = [roof.flesh.map(linear), roof.crust.map(linear), linear(roof.raw), linear(roof.bone)];

const LIP = [0, 0.12, 0.27, 0.42, 0.58, 0.74, 0.88, 1]; // shares of its thickness at which the broken face of the lip is modelled; the others are seen only as they fall

/** One of the colours, blended by n (0..1). */
function blend(colors: number[][], count: number, offset: number) {
  const at = clamp(count, 0, 0.999) * (colors.length - 1), index = Math.floor(at), progress = at - index;
  return colors[index].map((color, component) => lerp(color, colors[index + 1][component], progress) * offset);
}

/** The surfaces over a pit whose ground is ground(x, y): under(x, y) and over(x, y), absolute. Beyond the arena they go down into its walls, or to the ground where those are cut through. */
function surfaces(ground: HeightAt) {
  const rim = (posX: number, posY: number) => Math.max(
    smoothstep(0, 1, (Math.abs(posX - halfWidth / 2) - halfWidth / 2 - BEYOND) / roof.rim.out),
    smoothstep(0, 1, (END - posY) / roof.rim.north)
  );
  const { across, deep, along, fine } = roof.fold;
  return {
    under(posX: number, posY: number) {
      const fold = ridged(posX / across, posY / along, 51, 2) ** 2 * deep, height = roofUnder(posX, posY) + deep * 0.3 - fold - (fbm(posX / 125, posY / 125, 53, 3) - 0.3) * fine, side = rim(posX, posY);
      return side > 0 ? lerp(height, ground(posX, posY) - 80, side) : height;
    },
    over(posX: number, posY: number) {
      const height = roofOver(posX, posY) + (fbm(posX / 95, posY / 95, 57, 3) - 0.5) * roof.crag, side = rim(posX, posY);
      return side > 0 ? lerp(height, ground(posX, posY) - 12, side) : height;
    },
  };
}

/** Where a point of the even lattice lies: no two pieces alike, and the lip winding and ragged. The same for both sections that meet there. */
function warp(posX: number, posY: number): [number, number] {
  const { wide, by, fine, fineBy } = roof.warp;
  return [posX + (valueNoise(posX / wide, posY / wide, 61) - 0.5) * by + (valueNoise(posX / fine, posY / fine, 63) - 0.5) * fineBy,
    posY + strays(posX) + (valueNoise(posX / wide, posY / wide, 67) - 0.5) * by * 1.3 + (valueNoise(posX / fine, posY / fine, 69) - 0.5) * fineBy * 1.5];
}

/** Step generator: the crust of a section, piece by piece, each in the shell of the panel that its middle lies in: over(x, y). */
function* crust(shellAt: ShellAt, rng: Rng, { from, to }: Span, { under, over }: Surfaces, ground: HeightAt, cell: number) {
  const nx = Math.round((halfWidth + 2 * OUT) / cell), north = to === END ? to - roof.rim.north : to, ny = Math.max(4, Math.round((from - north) / cell));
  const vertices: [number, number][][] = [], templates: number[][] = [], outline: number[][] = []; // of the lattice, a row of points more all around for the normals
  for (let localRow = -1; localRow <= ny + 1; localRow++) {
    const row = Array.from({ length: nx + 3 }, (_, index) => warp(lerp(-OUT, halfWidth + OUT, (index - 1) / nx), lerp(from, north, localRow / ny)));
    vertices.push(row);
    templates.push(row.map(([posX, posY]) => under(posX, posY)));
    outline.push(row.map(([posX, posY]) => over(posX, posY)));
    if (localRow % 2 === 0) yield;
  }
  /** The normal of a surface at a point of the lattice. */
  const slope = (height: number[][], step: number, index: number, up: boolean) => {
    const [ax, ay] = vertices[step][index - 1], [bx, by] = vertices[step][index + 1], [cx, cy] = vertices[step - 1][index], [dx, dy] = vertices[step + 1][index], ah = height[step][index - 1], bh = height[step][index + 1], ch = height[step - 1][index], dh = height[step + 1][index];
    const entry = [bx - ax, bh - ah, by - ay], factor = [dx - cx, dh - ch, dy - cy], count = [
      entry[1] * factor[2] - entry[2] * factor[1], entry[2] * factor[0] - entry[0] * factor[2],
      entry[0] * factor[1] - entry[1] * factor[0]
    ], offset = (up === count[1] > 0 ? 1 : -1) / Math.hypot(...count);
    return count.map((across) => across * offset);
  };
  const skinOf = (colors: number[][], seed: number, k0: number, k1: number) => (_: number, [posX, posY, posZ]: number[]) => { const count = fbm(posX / 170, posZ / 170 + posY / 400, seed, 2); return blend(colors, (count - 0.25) * 2, lerp(k0, k1, valueNoise(posX / 60, posZ / 60, seed + 5))); };
  const flesh = skinOf(FLESH, 71, 0.7, 1.15), rock = skinOf(CRUST, 73, 0.75, 1.2), broken = (progress: number, point: readonly number[]) => blend(
    [FLESH[0], RAW, CRUST[2], CRUST[1], CRUST[0]],
    clamp(progress + (fbm(point[0] / 160, point[1] / 45, 79, 2) - 0.5) * 0.9, 0, 1),
    0.65 + 0.7 * valueNoise(point[0] / 40, (point[1] + point[2]) / 40, 75)
  );
  const place = (angle: number): [number, number] => [Math.floor(angle / (nx + 1)) + 1, (angle % (nx + 1)) + 1]; // of a point of a piece, in the lists above
  const between = (angle: number, height: number) => { // a point of the rock itself, at the share h of its thickness; where it breaks across it is as rough as its sides
    const [step, index] = place(angle), [posX, posY] = vertices[step][index];
    return [posX, lerp(templates[step][index], outline[step][index], height > 0 && height < 1 ? clamp(height + (fbm(posX / 80, posY / 80, 87, 2) - 0.5) * 0.7, 0.15, 0.85) : height), posY];
  };
  const LEVEL = [0, 1, 0];
  /** One piece: its rock from the share h0 of the thickness up to h1. */
  const piece = ({ r: radius, triangles, loops }: Piece, h0: number, h1: number) => {
    const own = [...new Set(triangles.flat())], number = new Map(own.map((angle, offset) => [angle, offset])), local = triangles.map((progress) => progress.map((angle) => number.get(angle)!));
    const middle = own.reduce((sum, angle) => between(angle, (h0 + h1) / 2).map((across, offset) => across / own.length + sum[offset]), [0, 0, 0]), shell = shellAt(middle[0], middle[2]);
    shell.begin(middle, roof.slab.sizes[0].r / radius);
    const face = (height: number, up: boolean) => {
      const at = own.map((angle) => between(angle, height)), outer = height === (up ? 1 : 0);
      shell.patch(
        at,
        own.map((angle) => (outer ? slope(up ? outline : templates, ...place(angle), up) : LEVEL.map((across) => (up ? across : -across)))),
        local, outer ? (up ? rock : flesh) : (_: number, point: number[]) => broken(height, point),
        { flip: !up, back: outer ? +up : 0.5 }
      );
    };
    face(h0, false);
    face(h1, true);
    // around it, where it breaks off: bulging, so that it is rock and no cut
    for (const loop of loops) {
      const count = loop.length, points = loop.map((angle) => vertices[place(angle)[0]][place(angle)[1]]), lip = loop.some((angle) => angle <= nx);
      const out = points.map((_, offset) => { const [ax, ay] = points[(offset + count - 1) % count], [bx, by] = points[(offset + 1) % count], distance = Math.hypot(bx - ax, by - ay) || 1; return [(ay - by) / distance, (bx - ax) / distance]; });
      shell.skin((lip ? LIP : h1 - h0 < 1 ? [0, 0.5, 1] : [0, 0.3, 0.7, 1]).map((side) => loop.map((angle, offset) => {
        const [posX, posY, posZ] = between(
          angle, h0 + (h1 - h0) * side === h1 ? h1 : lerp(h0, h1, side)
        ), far = Math.sin(side * Math.PI) * roof.bulge * (h1 - h0) * (1.9 * fbm(posX / 90 + side * 1.6, posZ / 90 - side * 1.9, 77, 3) - 0.35);
        return [posX + out[offset][0] * far, posY, posZ + out[offset][1] * far];
      })), (side, point) => broken(lerp(h0, h1, side), point), { back: 0.5, flip: true, closed: true });
    }
  };
  const pieces = yield* cutUp(rng, nx, ny, (step, index) => vertices[step + 1][index + 1], roof.slab);
  for (const [offset, point] of pieces.entries()) {
    if (point.triangles.every((progress) => progress.every((angle) => { const [step, index] = place(angle); return outline[step][index] < ground(...vertices[step][index]) - 15; }))) continue; // all of it in the wall of the pit
    const whole = point.r >= roof.slab.split || point.loops.some((loop) => loop.some((angle) => angle <= nx));
    if (whole) piece(point, 0, 1);
    else for (const [h0, h1] of [[0, 0.5], [0.5, 1]]) piece(point, h0, h1);
    if (offset % 8 === 0) yield;
  }
  // rubble that nobody sees until the rock around it breaks
  for (let column = 0; column < roof.rubble.n; column++) {
    const step = rng.int(2, ny - 1), index = rng.int(2, nx - 1), [posX, posY] = vertices[step][index], radius = rng.range(...roof.rubble.size) * (rng.chance(0.15) ? 1.6 : 1), height = lerp(templates[step][index], outline[step][index], rng.range(0.4, 0.6));
    if (outline[step][index] - templates[step][index] < radius * 3 || height < ground(posX, posY)) continue;
    const shell = shellAt(posX, posY);
    shell.begin([posX, height, posY], roof.rubble.spin);
    shell.rock([posX, height, posY], radius, (_, point) => broken(rng.next(), point), 0.5);
  }
}

/** What hangs from the underside: stalactites, roots, some with a sac of light at the end, most of all along the lip. */
function hangings(shellAt: ShellAt, rng: Rng, { from, to }: Span, { under }: Surfaces, offset: number) {
  const hanging = roof.hanging, tone = (color: number[], k0: number, k1: number) => (progress: number) => color.map((across) => across * lerp(k0, k1, progress));
  const spot = (posY: number) => { const posX = rng.range(-BEYOND * 0.5, halfWidth + BEYOND * 0.5); return [posX, posY + strays(posX)]; }, place = () => spot(lerp(from - 60, to + 60, rng.next())), lip = () => spot(from - rng.range(25, 130));
  /** Cone of stone and slime, thick where it grows out of the rock. */
  const drip = ([posX, posY]: readonly number[], long: number) => {
    const top = under(posX, posY) + 34, radius = 9 + long * rng.range(0.13, 0.2), lean = [rng.range(-0.1, 0.1) * long, rng.range(-0.1, 0.1) * long], bump = rng.range(0, 9);
    const shell = shellAt(posX, posY);
    shell.begin([posX, top - long * 0.3, posY]);
    shell.tube([0, 0.1, 0.25, 0.5, 0.75, 1].map((progress) => [posX + lean[0] * progress, top - (long + 34) * progress, posY + lean[1] * progress]),
      (progress, angle) => Math.max(
        0.5,
        radius * ((1 - progress) ** 1.5 + 0.9 * Math.max(0, 0.2 - progress) * 4) * (1 + 0.18 * Math.sin(angle * 3 + bump + progress * 5))
      ), 7, tone(rng.pick(FLESH), 0.8, 1.35));
  };
  const root = ([posX, posY]: readonly number[], long: number, thick: number, sac: number) => {
    const top = under(posX, posY) + 20, lean = rng.range(-0.12, 0.12) * long, at = (height: number) => [posX + lean * (height / long) ** 2, top - height, posY];
    const shell = shellAt(posX, posY);
    shell.begin([posX, top - long * 0.3, posY]);
    shell.tube(
      [0, 0.3, 0.7, 1].map((progress) => at(progress * (long + 20))),
      (progress) => (sac ? 0.5 : 1 - progress * 0.95) * thick + (1 - progress) ** 4 * thick * 2, 5,
      tone(BONE, 0.7, 0.9)
    );
    if (sac) shell.tube(
      [-0.4, 0.6, 1.7, 2.4].map((height) => at(long + 20 + sac * height)),
      (progress) => sac * [0.35, 1, 0.8, 0.05][Math.round(progress * 3)], 6, tone(BONE, 1, 1), { glow: 1 }
    );
  };
  for (let index = 0; index < hanging.drips * offset; index++) drip(place(), rng.range(...hanging.drip) * (rng.chance(0.2) ? 1.5 : 1));
  for (let index = 0; index < hanging.lip * offset; index++) (rng.chance(0.6) ? drip(lip(), rng.range(...hanging.drip)) : root(lip(), rng.range(...hanging.root), rng.range(4, 9), 0));
  for (let index = 0; index < hanging.roots * offset; index++) root(place(), rng.range(...hanging.root), rng.range(3, 7), rng.chance(hanging.sacs) ? rng.range(...hanging.sac) : 0);
}

/** What joins the pillars of the map (obstacles, of which only the stump outlasts the roof) to the ceiling, and roots as thick as a house from the walls up to it. */
function shafts(shellAt: ShellAt, rng: Rng, { from, to }: Span, { under }: Surfaces, ground: HeightAt, pillars: Obstacle[]) {
  const localShafts = roof.shafts, tone = (progress: number) => blend(FLESH, 0.3 + 0.5 * progress, 0.95), bark = (progress: number, [posX, posY, posZ]: readonly number[]) => blend(
    FLESH, 0.3 + 0.5 * progress,
    lerp(0.4, 0.95, smoothstep(0, 0.5, progress)) * lerp(0.75, 1.25, valueNoise((posX + posZ) / 14, posY / 70, 77))
  ); // darker toward the stump it stands on
  for (const { x: posX, y: posY, r: radius, height } of pillars) {
    if (posY - strays(posX) > from + localShafts.over || posY - strays(posX) <= to) continue;
    const foot = ground(posX, posY) + height * localShafts.into, top = under(posX, posY) + 50, lean = [rng.range(-1, 1) * localShafts.lean, rng.range(-1, 1) * localShafts.lean], bump = rng.range(0, 9);
    if (top - foot < 60) continue;
    shellAt(posX, posY).tube(Array.from(
      { length: 13 },
      (_, index) => { const progress = index / 12; return [posX + lean[0] * progress * progress, lerp(foot, top, progress), posY + lean[1] * progress * progress]; }
    ),
      (progress, angle) => radius! * shaft(progress) * localShafts.wide * (1 + 0.14 * Math.sin(angle * 4 + bump + progress * 3) + 0.08 * Math.sin(angle * 7 - progress * 9) + 0.07 * Math.sin(progress * 13 + bump)), 14, bark, { run: 3 });
  }
  for (const side of [-1, 1]) for (let posY = from - rng.range(60, 200); posY > to + 60; posY -= rng.range(...localShafts.every)) {
    const bump = rng.range(0, 9), x1 = halfWidth / 2 + side * (halfWidth / 2 - rng.range(150, 900)), y1 = posY - rng.range(-260, 260), x0 = halfWidth / 2 + side * (halfWidth / 2 + rng.range(180, 330)), low = ground(x0, y1) + rng.range(20, 160), r1 = rng.range(...localShafts.root);
    shellAt(x1, y1).tube(Array.from(
      { length: 13 },
      (_, index) => { const progress = index / 12, px = lerp(x0, x1, progress); return [px, lerp(low, under(x1, y1) + 24, Math.sin((progress * Math.PI) / 2) ** 0.8), y1 + Math.sin(progress * 5 + bump) * 30]; }
    ),
      (progress, angle) => r1 * lerp(1.35, 0.8, progress) * (1 + 0.12 * Math.sin(angle * 3 + bump + progress * 8)), 8, tone, { run: 4 });
  }
}

/**
 * Step generator: section `line` of the vault, {from, to}, as one geometry for each of its panels, west to east. ground(x, y); pillars: of the map [{x, y, r, height}]; quality: cell
 * of its lattice, share of what hangs from it.
 */
export function* sectionGeometries(line: number, span: Span, ground: HeightAt, pillars: Obstacle[], rng: Rng, { cell, share }: { cell: number; share: number }) {
  const shells = new Map<number, ReturnType<typeof createShell>>(), faces = surfaces(ground), shellAt = (posX: number, posY: number) => shells.get(panelIn(line, posX, posY))!;
  roofPanels.forEach((point, index) => { if (point.line === line) shells.set(index, createShell(rng, ground, roof.fall.spin)); });
  yield* crust(shellAt, rng, span, faces, ground, cell);
  yield;
  hangings(shellAt, rng, span, faces, share);
  yield;
  shafts(shellAt, rng, span, faces, ground, pillars);
  yield;
  const all = [];
  for (const mesh of shells.values()) all.push(yield* mesh.geometry());
  return all;
}
