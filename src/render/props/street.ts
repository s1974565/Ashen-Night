import * as swatch from '../../theme/materials.ts';
import type { RenderContext } from '../types.ts';
import type { Point } from '../../core/math.ts';
import type { Obstacle, Cache } from '../../sim/terrain.ts';
import type { Builder } from './builder.ts';
import type { DecorShape, DecorItem } from './place.ts';
// Street furniture and clutter (decor): lamps with light cones, traffic lights that cycle, benches, hydrants, mailboxes,
// bins, cones, tyres, barrels, signs, puddles, neon boards, power poles with sagging cables, debris, skeletons; supply
// caches; power cables between pylons and poles. Repeated small kinds are instanced templates with LOD.
import { CACHE_CRATE, PROPS } from '../../config/index.ts';
import { lerp, dist2 } from '../../core/math.ts';
import { HALF_PI, pick, range, chance, neonBoard } from './parts.ts';
import { pylonArms } from './industry.ts';

interface Pole extends Point { rot: number; base: number; arms: number[][]; reach: number; kind: string }

const sceneLamp = PROPS.lamp;

/** Lamp colour for a placement (sodium / LED / mercury by weight), or null for a dead lamp. */
function lampKind(decor: DecorShape) {
  const roll = decor.rnd.next();
  if (roll < sceneLamp.dead) return null;
  let progress = decor.rnd.next();
  for (let index = 0; index < sceneLamp.kinds.length; index++) if ((progress -= sceneLamp.weights[index]) <= 0) return sceneLamp.kinds[index];
  return sceneLamp.kinds[0];
}

/** Street lamp: pole, arm and head (instanced; the bulb takes the placement's lamp colour); halo, pooled light and cone per placement. */
export const lamp = {
  name: 'lamp', lod: 'lamp', cast: true, variant: () => 'post',
  tint: (decor: DecorShape) => (decor.lampColor ??= lampKind(decor)) ?? swatch.gray173,
  model(builder: Builder) {
    const height = sceneLamp.height;
    builder.cyl('metalDark', 0, 0, 0, 1, height, { tint: swatch.slate543 });
    builder.cyl('metalDark', 0, 0, 0, 2, 4, { tint: swatch.slate487 });
    builder.beam('metalDark', 0, height, 0, 9, height + 2, 0, 1.2);
    builder.box('metalDark', 10, height - 1, 0, 7, 2.2, 4);
    builder.add('lamp', builder.U.ball6, 10, height - 1.4, 0, 3.4, 1.4, 2.6, { cast: false, paint: true, tint: swatch.white });
  },
  extras(builder: Builder, decor: DecorShape) {
    const color = decor.lampColor;
    if (!color) return;
    const scale = decor.s, height = sceneLamp.height * scale;
    builder.halo(10 * scale, height - 1.4 * scale, 0, 13 * scale, color, 0.55);
    builder.light(10 * scale, height - 3 * scale, 0, color, 1, 1);
    builder.cone(10 * scale, height - 2 * scale, 0, height * sceneLamp.coneSpread);
  },
};

const DRUM = [swatch.flame466, swatch.denim459, swatch.sage499, swatch.amber597];
/** Oil drum (some knocked over, some hazard-striped). */
export const barrel = {
  name: 'barrel', lod: 'small', spin: true, variant: (decor: DecorShape) => `b${Math.floor(decor.rnd.next() * 5)}`,
  model(builder: Builder, variant: string) {
    const index = Number(variant.slice(1));
    const tint = DRUM[index % 4];
    if (index === 4) { builder.add('rust', builder.U.cyl8, 0, 4.5, 0, 9, 13, 9, { rz: HALF_PI, tint: DRUM[0] }); return; }
    builder.cyl(index === 3 ? 'hazard' : 'rust', 0, 0, 0, 4.5, 13, { tint: index === 3 ? undefined : tint });
    for (const posY of [4, 9]) builder.cyl('metalDark', 0, posY, 0, 4.7, 0.6, { cast: false });
  },
};

/** Scrap and broken masonry. */
export const debris = {
  name: 'debris', lod: 'small', spin: true, cast: false, variant: (decor: DecorShape) => `d${Math.floor(decor.rnd.next() * 3)}`,
  model(builder: Builder) {
    for (let index = 0; index < 4; index++) {
      const posZ = range(builder, 3, 8);
      builder.add('rubble', pick(builder, builder.chips), range(builder, -10, 10), posZ * 0.2, range(builder, -10, 10), posZ * 1.4, posZ * 0.7, posZ * 1.2, { ry: range(builder, 0, 6.3) });
    }
    builder.box('rust', 0, 0.5, 0, 14, 1, 9, { ry: range(builder, 0, 3), rx: 0.15 });
    builder.beam('timber', -8, 0.5, 4, 6, 2, -5, 1.6);
  },
};

/** Small rubble heap (decor). */
export const rubble = {
  name: 'rubbleDecor', lod: 'small', spin: true, cast: false, variant: (decor: DecorShape) => `r${Math.floor(decor.rnd.next() * 2)}`,
  model(builder: Builder) {
    builder.add('rubble', pick(builder, builder.rocks), 0, 3, 0, 30, 12, 24, { tint: swatch.stone611 });
    for (let index = 0; index < 6; index++) {
      builder.add('rubble', pick(builder, builder.chips), range(builder, -14, 14), 1, range(builder, -12, 12), range(builder, 4, 9), range(builder, 3, 5), range(builder, 4, 8),
        { tint: pick(builder, [swatch.flame536, swatch.moss632, swatch.stone513]) });
    }
    builder.beam('rust', 0, 4, 0, 6, 14, 3, 0.7);
  },
};

const SIGNS = ['warning', 'stop', 'info'];
/** Road sign on a pole: yellow warning diamond, red round, or a blue/green panel. */
export const sign = {
  name: 'sign', lod: 'small', variant: (decor: DecorShape) => SIGNS[Math.floor(decor.rnd.next() * 3)],
  model(builder: Builder, variant: string) {
    builder.cyl('metalLight', 0, 0, 0, 0.7, 24);
    if (variant === 'warning') {
      builder.box('paint', 0.4, 18, 0, 0.6, 10, 10, { rx: Math.PI / 4, tint: swatch.gold773 });
      builder.box('metalDark', 0.8, 18, 0, 0.3, 5, 1.2, { cast: false });
    } else if (variant === 'stop') {
      builder.add('paint', builder.U.cyl8, 0.4, 21, 0, 11, 0.6, 11, { rz: HALF_PI, tint: swatch.red549 });
      builder.box('paint', 0.8, 20.4, 0, 0.3, 1.4, 7, { tint: swatch.gray955, cast: false });
    } else {
      builder.box('paint', 0.4, 16, 0, 0.6, 9, 16, { tint: chance(builder, 0.5) ? swatch.blue472 : swatch.green518 });
      for (const posY of [18, 21]) builder.box('paint', 0.8, posY, 0, 0.3, 1, 11, { tint: swatch.gray931, cast: false });
    }
  },
};

/** Park bench: wooden slats on cast legs. */
export const bench = {
  name: 'bench', lod: 'small', variant: () => 'b',
  model(builder: Builder) {
    for (const posX of [-9, 9]) { builder.box('metalDark', posX, 0, 0, 1.6, 4.6, 6); builder.box('metalDark', posX, 4.6, -2.6, 1.6, 6, 1); }
    for (const posZ of [-1.8, 0, 1.8]) builder.box('wood', 0, 4.6, posZ, 22, 0.9, 1.5, { tint: swatch.umber549 });
    for (const posY of [7, 9.5]) builder.box('wood', 0, posY, -2.8, 22, 1.6, 0.8, { tint: swatch.umber549, rx: -0.15 });
  },
};

/** Fire hydrant. */
export const hydrant = {
  name: 'hydrant', lod: 'small', spin: true, variant: () => 'h',
  model(builder: Builder) {
    builder.cyl('paint', 0, 0, 0, 2, 7, { tint: swatch.red549 });
    builder.add('paint', builder.U.dome, 0, 7, 0, 4.2, 2, 4.2, { tint: swatch.red549 });
    builder.add('paint', builder.U.cyl8, 0, 5, 0, 1.6, 6.4, 1.6, { rz: HALF_PI, tint: swatch.stone860 });
  },
};

/** Mailbox: blue box on a post, or a red pillar box. */
export const mailbox = {
  name: 'mailbox', lod: 'small', variant: (decor: DecorShape) => (decor.rnd.next() < 0.5 ? 'post' : 'pillar'),
  model(builder: Builder, variant: string) {
    if (variant === 'pillar') {
      builder.cyl('paint', 0, 0, 0, 3, 13, { tint: swatch.red514 });
      builder.add('paint', builder.U.dome, 0, 13, 0, 6.4, 2.6, 6.4, { tint: swatch.red514 });
      builder.box('metalDark', 3, 10, 0, 0.6, 1, 3.4, { cast: false });
      return;
    }
    builder.box('metalDark', 0, 0, 0, 1.6, 9, 1.6);
    builder.box('paint', 0, 9, 0, 6, 6, 8, { tint: swatch.blue420 });
    builder.add('paint', builder.U.cyl8, 0, 15, 0, 6, 8, 6, { rx: HALF_PI, tint: swatch.blue420 });
  },
};

/** Bin with spilled bags. */
export const trash = {
  name: 'trash', lod: 'small', spin: true, variant: (decor: DecorShape) => `t${Math.floor(decor.rnd.next() * 2)}`,
  model(builder: Builder, variant: string) {
    if (variant === 't0') {
      builder.box('paint', 0, 0, 0, 16, 11, 10, { tint: swatch.sage434 });
      builder.box('metalDark', 0, 11, 0, 17, 1.4, 11, { rx: 0.25 });
    } else builder.cyl('metal', 0, 0, 0, 3.6, 9, { tint: swatch.slate651 });
    for (let index = 0; index < 3; index++) {
      builder.add('rubber', builder.U.blobs[index], range(builder, -6, 10), 2.4, range(builder, 6, 10), 6, 4.5, 5.5, { tint: pick(builder, [swatch.gray286, swatch.sage390, swatch.smoke470]) });
    }
  },
};

/** Puddle: a glossy dark film on the ground (reflects lamps). */
export const puddle = {
  name: 'puddle', lod: 'small', spin: true, cast: false, variant: (decor: DecorShape) => `p${Math.floor(decor.rnd.next() * 2)}`,
  model(builder: Builder) {
    builder.add('glass', builder.U.cyl, 0, 0.15, 0, range(builder, 22, 34), 0.15, range(builder, 14, 24), { rough: 0.03, metal: 0.1, tint: swatch.slate388, cast: false });
    builder.add('glass', builder.U.cyl, range(builder, 8, 14), 0.15, range(builder, -6, 6), 10, 0.15, 8, { rough: 0.03, metal: 0.1, tint: swatch.slate388, cast: false });
  },
};

/** Traffic cone. */
export const cone = {
  name: 'cone', lod: 'small', spin: true, variant: () => 'c',
  model(builder: Builder) {
    builder.box('rubber', 0, 0, 0, 7, 0.8, 7);
    builder.add('paint', builder.U.cone, 0, 6, 0, 5.4, 11, 5.4, { tint: swatch.orange667 });
    builder.cyl('paint', 0, 5, 0, 1.9, 2, { tint: swatch.gray955, cast: false });
  },
};

/** Tyre: lying flat, or a small stack. */
export const tire = {
  name: 'tire', lod: 'small', spin: true, variant: (decor: DecorShape) => (decor.rnd.next() < 0.5 ? 'one' : 'stack'),
  model(builder: Builder, variant: string) {
    const count = variant === 'one' ? 1 : 3;
    for (let index = 0; index < count; index++) builder.add('rubber', builder.U.torus, range(builder, -0.6, 0.6), 1.6 + index * 3.2, range(builder, -0.6, 0.6), 11, 11, 4.2, { rx: HALF_PI });
    if (variant === 'stack') builder.add('rubber', builder.U.torus, 9, 5.5, 0, 11, 11, 4.2, { rz: 0.3 });
  },
};

/** Skeleton lying in the ash: skull, ribs, limbs (storytelling, no words). */
export const skeleton = {
  name: 'skeleton', lod: 'small', spin: true, cast: false, variant: (decor: DecorShape) => `s${Math.floor(decor.rnd.next() * 2)}`,
  model(builder: Builder, variant: string) {
    builder.add('bone', builder.U.ball6, 8, 1.8, 0, 3.6, 3.2, 3.2);
    builder.beam('bone', 6, 1, 0, -4, 1, 0, 0.9);
    for (let index = 0; index < 4; index++) builder.beam('bone', 4 - index * 2, 1, 0, 3 - index * 2, 1.4, 2.6, 0.5);
    for (let index = 0; index < 4; index++) builder.beam('bone', 4 - index * 2, 1, 0, 3 - index * 2, 1.4, -2.6, 0.5);
    builder.beam('bone', -4, 0.8, 0, -13, 0.8, variant === 's0' ? 3 : 5, 0.8);
    builder.beam('bone', -4, 0.8, 0, -12, 0.8, -3, 0.8);
    builder.beam('bone', 4, 1, 2.5, 7, 0.8, 9, 0.6);
    if (variant === 's1') builder.box('canvas', 1, 0.2, -1, 12, 1, 8, { tint: swatch.clay379, ry: 0.3 });
  },
};

/** Cable lying across the ground along `len`. */
export function cable(builder: Builder, { s: scale, len, rnd }: DecorShape) {
  const total = len ?? 60 * scale, count = Math.max(4, Math.round(total / 10));
  let posX = -total / 2, posZ = 0;
  for (let index = 0; index < count; index++) {
    const nx = posX + total / count, nz = posZ + (rnd.next() - 0.5) * 6 * scale;
    builder.beam('rubber', posX, 0.8, posZ, nx, 0.8, nz, 1.4 * scale, { geo: builder.U.pole, cast: false });
    posX = nx; posZ = nz;
  }
}

/** Traffic light on a mast arm with heads facing both ways (their cycles are opposite). */
export function trafficlight(builder: Builder, { s: scale }: DecorShape) {
  builder.cyl('metalDark', 0, 0, 0, 1.4 * scale, 44 * scale, { tint: swatch.slate487 });
  builder.beam('metalDark', 0, 42 * scale, 0, 0, 42 * scale, 30 * scale, 1.2 * scale);
  const seed = builder.rand();
  for (const [posZ, face] of [[30 * scale, 1], [0, -1]]) {
    const y0 = (posZ ? 34 : 24) * scale;
    builder.box('metalDark', face * 1.5 * scale, y0, posZ, 4 * scale, 13 * scale, 5 * scale);
    [swatch.red643, swatch.amber785, swatch.green882].forEach((color, index) => {
      builder.add('traffic', builder.U.cyl8, face * 3.7 * scale, y0 + (10.5 - index * 4) * scale, posZ, 3.2 * scale, 0.6 * scale, 3.2 * scale,
        { rz: HALF_PI, tint: color, param: 2 - index, seed: face > 0 ? seed : (seed + 0.5) % 1, cast: false });
    });
  }
}

/** Neon board on two posts (style = colour). */
export function neon(builder: Builder, decor: DecorShape) {
  const color = PROPS.neon.styles[decor.style as keyof typeof PROPS.neon.styles] ?? pick(builder, PROPS.neon.colors), scale = decor.s;
  for (const posZ of [-12 * scale, 12 * scale]) builder.cyl('metalDark', 0, 0, posZ, 1 * scale, 22 * scale);
  neonBoard(builder, 0, 20 * scale, 0, 30 * scale, 12 * scale, color, { halo: 1.4 });
}

/** Wooden power pole with a cross arm, insulators and a transformer can (cables are linked separately). */
export function powerpole(builder: Builder, { s: scale }: DecorShape) {
  builder.add('timber', builder.U.taper, 0, 30 * scale, 0, 3.2 * scale, 60 * scale, 3.2 * scale, { tint: swatch.umber564 });
  builder.box('timber', 0, 54 * scale, 0, 2 * scale, 2 * scale, 26 * scale);
  for (const posZ of [-11, 0, 11]) builder.add('ceramic', builder.U.cyl8, 0, 56.5 * scale, posZ * scale, 1.4 * scale, 3 * scale, 1.4 * scale, { tint: swatch.mist694, cast: false });
  builder.cyl('metal', 2.6 * scale, 44 * scale, 0, 2.4 * scale, 7 * scale, { tint: swatch.slate651 });
}

/** Supply cache: crate with glowing kind-coloured seams, a pulsing beacon on a short mast, halo and light. */
export function cacheModel(builder: Builder, inputCache: Cache) {
  const color = PROPS.cache.colors[inputCache.kind];
  const { scale, bodyHeight, lidHeight } = CACHE_CRATE;
  builder.scaled(scale, () => {
    builder.box('metalDark', 0, 0, 0, 16, bodyHeight, 12, { tint: swatch.moss423 });
    builder.box('metalDark', 0, bodyHeight, 0, 17, lidHeight, 13);
    for (const posY of [2.5, 8]) builder.box('cacheGlow', 0, posY, 0, 16.4, 1.2, 12.4, { tint: color, cast: false });
    builder.box('cacheGlow', 8.4, 3, 0, 0.4, 5, 5, { tint: color, cast: false });
    builder.beam('metalDark', -6, 12, -4, -6, 26, -4, 0.6);
    builder.add('cacheGlow', builder.U.ball6, -6, 27, -4, 2.4, 2.4, 2.4, { tint: color, cast: false });
    builder.halo(-6, 27, -4, 18 * scale, color, 0.6);
    builder.halo(0, 6, 0, 24 * scale, color, 0.2);
    builder.light(0, 14, 0, color, 0.5, 0.5);
    builder.coneTo(-6, 27, -4, -6, 27 + PROPS.cache.beam, -4, 2.5, color);
  });
}

/** Sagging cables from each pylon / power pole to its nearest neighbour. */
export function* linkCables(builder: Builder, obstacles: Obstacle[], decor: DecorItem[], ctx: RenderContext, chunkOf: (posX: number, posY: number) => string) {
  const poles: Pole[] = [];
  for (const pylon of obstacles) if (pylon.kind === 'pylon') {
    const height = pylon.height ?? 300, halfWidth = pylon.r!;
    const arms = pylonArms(halfWidth, height).map(([posY, span]) => [posY - 11, span * 0.92]);
    poles.push({ x: pylon.x, y: pylon.y, rot: pylon.rot || 0, base: pylon.base ?? ctx.heightAt(pylon.x, pylon.y), arms, reach: 1100, kind: 'pylon' });
  }
  for (const pole of decor) if (pole.kind === 'powerpole') {
    const scale = pole.scale ?? 1;
    poles.push({ x: pole.x, y: pole.y, rot: pole.rot || 0, base: ctx.heightAt(pole.x, pole.y), arms: [[58 * scale, 11 * scale], [58 * scale, 0]], reach: 520, kind: 'pole' });
  }
  const done = new Set<string>();
  for (const start of poles) {
    yield;
    let best = null, bd = start.reach * start.reach;
    for (const center of poles) {
      if (center === start || center.kind !== start.kind) continue;
      const distance = dist2(start.x, start.y, center.x, center.y);
      if (distance < bd) { bd = distance; best = center; }
    }
    if (!best) continue;
    const key = [poles.indexOf(start), poles.indexOf(best)].sort((point, nextPoint) => point - nextPoint).join();
    if (done.has(key)) continue;
    done.add(key);
    builder.begin(0, 0, 0, 0, { cast: false, chunk: chunkOf(start.x, start.y) });
    const span = Math.sqrt(bd), sag = span * 0.05;
    for (const [posY, half] of start.arms) for (const side of half ? [-1, 1] : [1]) {
      const pa = tip(start, posY, half * side), pb = tip(best, posY, half * side);
      const count = 10;
      for (let index = 0; index < count; index++) {
        const t0 = index / count, t1 = (index + 1) / count;
        const y0 = lerp(pa[1], pb[1], t0) - Math.sin(t0 * Math.PI) * sag, y1 = lerp(pa[1], pb[1], t1) - Math.sin(t1 * Math.PI) * sag;
        builder.beam('metalDark', lerp(pa[0], pb[0], t0), y0, lerp(pa[2], pb[2], t0), lerp(pa[0], pb[0], t1), y1, lerp(pa[2], pb[2], t1),
          start.kind === 'pylon' ? 0.8 : 0.5, { geo: builder.U.pole, cast: false });
      }
    }
  }
}

/** World point of a cross-arm tip: pylon arms run along local X, pole arms along local Z. */
function tip(point: Pole, posY: number, off: number) {
  const lx = point.kind === 'pole' ? 0 : off, lz = point.kind === 'pole' ? off : 0, cosine = Math.cos(point.rot), sn = Math.sin(point.rot);
  return [point.x + lx * cosine - lz * sn, point.base + posY, point.y + lx * sn + lz * cosine];
}

/** Street decor kinds. */
export const STREET = { lamp, barrel, debris, rubble, sign, bench, hydrant, mailbox, trash, puddle, cone, tire,
  skeleton, cable, trafficlight, neon, powerpole };
