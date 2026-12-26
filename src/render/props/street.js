// Street furniture and clutter (decor): lamps with light cones, traffic lights that cycle, benches, hydrants, mailboxes,
// bins, cones, tyres, barrels, signs, puddles, neon boards, power poles with sagging cables, debris, skeletons; supply
// caches; power cables between pylons and poles. Repeated small kinds are instanced templates with LOD.
import { PROPS } from '../../config/index.js';
import { lerp, dist2 } from '../../core/math.js';
import { HALF_PI, pick, range, chance, neonBoard } from './parts.js';
import { pylonArms } from './industry.js';

const L = PROPS.lamp;

/** Lamp colour for a placement (sodium / LED / mercury by weight), or null for a dead lamp. */
function lampKind(k) {
  const r = k.rnd.next();
  if (r < L.dead) return null;
  let t = k.rnd.next();
  for (let i = 0; i < L.kinds.length; i++) if ((t -= L.weights[i]) <= 0) return L.kinds[i];
  return L.kinds[0];
}

/** Street lamp: pole, arm and head (instanced; the bulb takes the placement's lamp colour); halo, pooled light and cone per placement. */
export const lamp = {
  name: 'lamp', lod: 'lamp', cast: true, variant: () => 'post',
  tint: (k) => (k.lampColor ??= lampKind(k)) ?? 0x101010,
  model(b) {
    const h = L.height;
    b.cyl('metalDark', 0, 0, 0, 1, h, { tint: 0x6a7078 });
    b.cyl('metalDark', 0, 0, 0, 2, 4, { tint: 0x5a6068 });
    b.beam('metalDark', 0, h, 0, 9, h + 2, 0, 1.2);
    b.box('metalDark', 10, h - 1, 0, 7, 2.2, 4);
    b.add('lamp', b.U.ball6, 10, h - 1.4, 0, 3.4, 1.4, 2.6, { cast: false, paint: true, tint: 0xffffff });
  },
  extras(b, k) {
    const color = k.lampColor;
    if (!color) return;
    const s = k.s, h = L.height * s;
    b.halo(10 * s, h - 1.4 * s, 0, 13 * s, color, 0.55);
    b.light(10 * s, h - 3 * s, 0, color, 1, 1);
    b.cone(10 * s, h - 2 * s, 0, h * L.coneSpread);
  },
};

const DRUM = [0x8a4130, 0x3d5a7a, 0x5b6a3a, 0x9a7a3a];
/** Oil drum (some knocked over, some hazard-striped). */
export const barrel = {
  name: 'barrel', lod: 'small', spin: true, variant: (k) => `b${Math.floor(k.rnd.next() * 5)}`,
  model(b, v) {
    const i = Number(v.slice(1));
    const tint = DRUM[i % 4];
    if (i === 4) { b.add('rust', b.U.cyl8, 0, 4.5, 0, 9, 13, 9, { rz: HALF_PI, tint: DRUM[0] }); return; }
    b.cyl(i === 3 ? 'hazard' : 'rust', 0, 0, 0, 4.5, 13, { tint: i === 3 ? undefined : tint });
    for (const y of [4, 9]) b.cyl('metalDark', 0, y, 0, 4.7, 0.6, { cast: false });
  },
};

/** Scrap and broken masonry. */
export const debris = {
  name: 'debris', lod: 'small', spin: true, cast: false, variant: (k) => `d${Math.floor(k.rnd.next() * 3)}`,
  model(b) {
    for (let i = 0; i < 4; i++) {
      const z = range(b, 3, 8);
      b.add('rubble', pick(b, b.chips), range(b, -10, 10), z * 0.2, range(b, -10, 10), z * 1.4, z * 0.7, z * 1.2, { ry: range(b, 0, 6.3) });
    }
    b.box('rust', 0, 0.5, 0, 14, 1, 9, { ry: range(b, 0, 3), rx: 0.15 });
    b.beam('timber', -8, 0.5, 4, 6, 2, -5, 1.6);
  },
};

/** Small rubble heap (decor). */
export const rubble = {
  name: 'rubbleDecor', lod: 'small', spin: true, cast: false, variant: (k) => `r${Math.floor(k.rnd.next() * 2)}`,
  model(b) {
    b.add('rubble', pick(b, b.rocks), 0, 3, 0, 30, 12, 24, { tint: 0x8a8278 });
    for (let i = 0; i < 6; i++) {
      b.add('rubble', pick(b, b.chips), range(b, -14, 14), 1, range(b, -12, 12), range(b, 4, 9), range(b, 3, 5), range(b, 4, 8),
        { tint: pick(b, [0x9a5a44, 0x8a8a84, 0x6a6660]) });
    }
    b.beam('rust', 0, 4, 0, 6, 14, 3, 0.7);
  },
};

const SIGNS = ['warning', 'stop', 'info'];
/** Road sign on a pole: yellow warning diamond, red round, or a blue/green panel. */
export const sign = {
  name: 'sign', lod: 'small', variant: (k) => SIGNS[Math.floor(k.rnd.next() * 3)],
  model(b, v) {
    b.cyl('metalLight', 0, 0, 0, 0.7, 24);
    if (v === 'warning') {
      b.box('paint', 0.4, 18, 0, 0.6, 10, 10, { rx: Math.PI / 4, tint: 0xd8b040 });
      b.box('metalDark', 0.8, 18, 0, 0.3, 5, 1.2, { cast: false });
    } else if (v === 'stop') {
      b.add('paint', b.U.cyl8, 0.4, 21, 0, 11, 0.6, 11, { rz: HALF_PI, tint: 0xc8302a });
      b.box('paint', 0.8, 20.4, 0, 0.3, 1.4, 7, { tint: 0xf0f0f0, cast: false });
    } else {
      b.box('paint', 0.4, 16, 0, 0.6, 9, 16, { tint: chance(b, 0.5) ? 0x2a5aa0 : 0x2a7a4a });
      for (const y of [18, 21]) b.box('paint', 0.8, y, 0, 0.3, 1, 11, { tint: 0xe8e8e8, cast: false });
    }
  },
};

/** Park bench: wooden slats on cast legs. */
export const bench = {
  name: 'bench', lod: 'small', variant: () => 'b',
  model(b) {
    for (const x of [-9, 9]) { b.box('metalDark', x, 0, 0, 1.6, 4.6, 6); b.box('metalDark', x, 4.6, -2.6, 1.6, 6, 1); }
    for (const z of [-1.8, 0, 1.8]) b.box('wood', 0, 4.6, z, 22, 0.9, 1.5, { tint: 0x8a6a4a });
    for (const y of [7, 9.5]) b.box('wood', 0, y, -2.8, 22, 1.6, 0.8, { tint: 0x8a6a4a, rx: -0.15 });
  },
};

/** Fire hydrant. */
export const hydrant = {
  name: 'hydrant', lod: 'small', spin: true, variant: () => 'h',
  model(b) {
    b.cyl('paint', 0, 0, 0, 2, 7, { tint: 0xc8302a });
    b.add('paint', b.U.dome, 0, 7, 0, 4.2, 2, 4.2, { tint: 0xc8302a });
    b.add('paint', b.U.cyl8, 0, 5, 0, 1.6, 6.4, 1.6, { rz: HALF_PI, tint: 0xd8d0c0 });
  },
};

/** Mailbox: blue box on a post, or a red pillar box. */
export const mailbox = {
  name: 'mailbox', lod: 'small', variant: (k) => (k.rnd.next() < 0.5 ? 'post' : 'pillar'),
  model(b, v) {
    if (v === 'pillar') {
      b.cyl('paint', 0, 0, 0, 3, 13, { tint: 0xb82a24 });
      b.add('paint', b.U.dome, 0, 13, 0, 6.4, 2.6, 6.4, { tint: 0xb82a24 });
      b.box('metalDark', 3, 10, 0, 0.6, 1, 3.4, { cast: false });
      return;
    }
    b.box('metalDark', 0, 0, 0, 1.6, 9, 1.6);
    b.box('paint', 0, 9, 0, 6, 6, 8, { tint: 0x2a4a8a });
    b.add('paint', b.U.cyl8, 0, 15, 0, 6, 8, 6, { rx: HALF_PI, tint: 0x2a4a8a });
  },
};

/** Bin with spilled bags. */
export const trash = {
  name: 'trash', lod: 'small', spin: true, variant: (k) => `t${Math.floor(k.rnd.next() * 2)}`,
  model(b, v) {
    if (v === 't0') {
      b.box('paint', 0, 0, 0, 16, 11, 10, { tint: 0x3a5a3a });
      b.box('metalDark', 0, 11, 0, 17, 1.4, 11, { rx: 0.25 });
    } else b.cyl('metal', 0, 0, 0, 3.6, 9, { tint: 0x8a9098 });
    for (let i = 0; i < 3; i++) {
      b.add('rubber', b.U.blobs[i], range(b, -6, 10), 2.4, range(b, 6, 10), 6, 4.5, 5.5, { tint: pick(b, [0x2a2a2c, 0x3a4a3a, 0x5a5a60]) });
    }
  },
};

/** Puddle: a glossy dark film on the ground (reflects lamps). */
export const puddle = {
  name: 'puddle', lod: 'small', spin: true, cast: false, variant: (k) => `p${Math.floor(k.rnd.next() * 2)}`,
  model(b) {
    b.add('glass', b.U.cyl, 0, 0.15, 0, range(b, 22, 34), 0.15, range(b, 14, 24), { rough: 0.03, metal: 0.1, tint: 0x3a4652, cast: false });
    b.add('glass', b.U.cyl, range(b, 8, 14), 0.15, range(b, -6, 6), 10, 0.15, 8, { rough: 0.03, metal: 0.1, tint: 0x3a4652, cast: false });
  },
};

/** Traffic cone. */
export const cone = {
  name: 'cone', lod: 'small', spin: true, variant: () => 'c',
  model(b) {
    b.box('rubber', 0, 0, 0, 7, 0.8, 7);
    b.add('paint', b.U.cone, 0, 6, 0, 5.4, 11, 5.4, { tint: 0xe86a1a });
    b.cyl('paint', 0, 5, 0, 1.9, 2, { tint: 0xf0f0f0, cast: false });
  },
};

/** Tyre: lying flat, or a small stack. */
export const tire = {
  name: 'tire', lod: 'small', spin: true, variant: (k) => (k.rnd.next() < 0.5 ? 'one' : 'stack'),
  model(b, v) {
    const n = v === 'one' ? 1 : 3;
    for (let i = 0; i < n; i++) b.add('rubber', b.U.torus, range(b, -0.6, 0.6), 1.6 + i * 3.2, range(b, -0.6, 0.6), 11, 11, 4.2, { rx: HALF_PI });
    if (v === 'stack') b.add('rubber', b.U.torus, 9, 5.5, 0, 11, 11, 4.2, { rz: 0.3 });
  },
};

/** Skeleton lying in the ash: skull, ribs, limbs (storytelling, no words). */
export const skeleton = {
  name: 'skeleton', lod: 'small', spin: true, cast: false, variant: (k) => `s${Math.floor(k.rnd.next() * 2)}`,
  model(b, v) {
    b.add('bone', b.U.ball6, 8, 1.8, 0, 3.6, 3.2, 3.2);
    b.beam('bone', 6, 1, 0, -4, 1, 0, 0.9);
    for (let i = 0; i < 4; i++) b.beam('bone', 4 - i * 2, 1, 0, 3 - i * 2, 1.4, 2.6, 0.5);
    for (let i = 0; i < 4; i++) b.beam('bone', 4 - i * 2, 1, 0, 3 - i * 2, 1.4, -2.6, 0.5);
    b.beam('bone', -4, 0.8, 0, -13, 0.8, v === 's0' ? 3 : 5, 0.8);
    b.beam('bone', -4, 0.8, 0, -12, 0.8, -3, 0.8);
    b.beam('bone', 4, 1, 2.5, 7, 0.8, 9, 0.6);
    if (v === 's1') b.box('canvas', 1, 0.2, -1, 12, 1, 8, { tint: 0x4a4038, ry: 0.3 });
  },
};

/** Cable lying across the ground along `len`. */
export function cable(b, { s, len, rnd }) {
  const total = len ?? 60 * s, n = Math.max(4, Math.round(total / 10));
  let x = -total / 2, z = 0;
  for (let i = 0; i < n; i++) {
    const nx = x + total / n, nz = z + (rnd.next() - 0.5) * 6 * s;
    b.beam('rubber', x, 0.8, z, nx, 0.8, nz, 1.4 * s, { geo: b.U.pole, cast: false });
    x = nx; z = nz;
  }
}

/** Traffic light on a mast arm with heads facing both ways (their cycles are opposite). */
export function trafficlight(b, { s }) {
  b.cyl('metalDark', 0, 0, 0, 1.4 * s, 44 * s, { tint: 0x5a6068 });
  b.beam('metalDark', 0, 42 * s, 0, 0, 42 * s, 30 * s, 1.2 * s);
  const seed = b.rand();
  for (const [z, face] of [[30 * s, 1], [0, -1]]) {
    const y0 = (z ? 34 : 24) * s;
    b.box('metalDark', face * 1.5 * s, y0, z, 4 * s, 13 * s, 5 * s);
    [0xff2a1a, 0xffa020, 0x3dff8a].forEach((c, i) => {
      b.add('traffic', b.U.cyl8, face * 3.7 * s, y0 + (10.5 - i * 4) * s, z, 3.2 * s, 0.6 * s, 3.2 * s,
        { rz: HALF_PI, tint: c, param: 2 - i, seed: face > 0 ? seed : (seed + 0.5) % 1, cast: false });
    });
  }
}

/** Neon board on two posts (style = colour). */
export function neon(b, k) {
  const color = PROPS.neon.styles[k.style] ?? pick(b, PROPS.neon.colors), s = k.s;
  for (const z of [-12 * s, 12 * s]) b.cyl('metalDark', 0, 0, z, 1 * s, 22 * s);
  neonBoard(b, 0, 20 * s, 0, 30 * s, 12 * s, color, { halo: 1.4 });
}

/** Wooden power pole with a cross arm, insulators and a transformer can (cables are linked separately). */
export function powerpole(b, { s }) {
  b.add('timber', b.U.taper, 0, 30 * s, 0, 3.2 * s, 60 * s, 3.2 * s, { tint: 0x8a7058 });
  b.box('timber', 0, 54 * s, 0, 2 * s, 2 * s, 26 * s);
  for (const z of [-11, 0, 11]) b.add('ceramic', b.U.cyl8, 0, 56.5 * s, z * s, 1.4 * s, 3 * s, 1.4 * s, { tint: 0x8aa0b0, cast: false });
  b.cyl('metal', 2.6 * s, 44 * s, 0, 2.4 * s, 7 * s, { tint: 0x8a9098 });
}

/** Supply cache: crate with glowing kind-coloured seams, a pulsing beacon on a short mast, halo and light. */
export function cacheModel(b, c) {
  const color = PROPS.cache.colors[c.kind] ?? 0x59e6ff;
  b.box('metalDark', 0, 0, 0, 16, 11, 12, { tint: 0x4a5048 });
  b.box('metalDark', 0, 11, 0, 17, 1.6, 13);
  for (const y of [2.5, 8]) b.box('cacheGlow', 0, y, 0, 16.4, 0.8, 12.4, { tint: color, cast: false });
  b.box('cacheGlow', 8.4, 3, 0, 0.4, 5, 5, { tint: color, cast: false });
  b.beam('metalDark', -6, 12, -4, -6, 26, -4, 0.6);
  b.add('cacheGlow', b.U.ball6, -6, 27, -4, 2.4, 2.4, 2.4, { tint: color, cast: false });
  b.halo(-6, 27, -4, 18, color, 0.6);
  b.halo(0, 6, 0, 24, color, 0.2);
  b.light(0, 14, 0, color, 0.5, 0.5);
  b.coneTo(-6, 27, -4, -6, 27 + PROPS.cache.beam, -4, 2.5);
}

/** Sagging cables from each pylon / power pole to its nearest neighbour. */
export function* linkCables(b, obstacles, decor, ctx, chunkOf) {
  const poles = [];
  for (const o of obstacles) if (o.kind === 'pylon') {
    const H = o.height ?? 300, W = o.r;
    const arms = pylonArms(W, H).map(([y, span]) => [y - 11, span * 0.92]);
    poles.push({ x: o.x, y: o.y, rot: o.rot || 0, base: o.base ?? ctx.heightAt(o.x, o.y), arms, reach: 1100, kind: 'pylon' });
  }
  for (const d of decor) if (d.kind === 'powerpole') {
    const s = d.scale ?? 1;
    poles.push({ x: d.x, y: d.y, rot: d.rot || 0, base: ctx.heightAt(d.x, d.y), arms: [[58 * s, 11 * s], [58 * s, 0]], reach: 520, kind: 'pole' });
  }
  const done = new Set();
  for (const a of poles) {
    yield;
    let best = null, bd = a.reach * a.reach;
    for (const c of poles) {
      if (c === a || c.kind !== a.kind) continue;
      const d = dist2(a.x, a.y, c.x, c.y);
      if (d < bd) { bd = d; best = c; }
    }
    if (!best) continue;
    const key = [poles.indexOf(a), poles.indexOf(best)].sort((p, q) => p - q).join();
    if (done.has(key)) continue;
    done.add(key);
    b.begin(0, 0, 0, 0, { cast: false, chunk: chunkOf(a.x, a.y) });
    const span = Math.sqrt(bd), sag = span * 0.05;
    for (const [y, half] of a.arms) for (const side of half ? [-1, 1] : [1]) {
      const pa = tip(a, y, half * side), pb = tip(best, y, half * side);
      const n = 10;
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n;
        const y0 = lerp(pa[1], pb[1], t0) - Math.sin(t0 * Math.PI) * sag, y1 = lerp(pa[1], pb[1], t1) - Math.sin(t1 * Math.PI) * sag;
        b.beam('metalDark', lerp(pa[0], pb[0], t0), y0, lerp(pa[2], pb[2], t0), lerp(pa[0], pb[0], t1), y1, lerp(pa[2], pb[2], t1),
          a.kind === 'pylon' ? 0.8 : 0.5, { geo: b.U.pole, cast: false });
      }
    }
  }
}

/** World point of a cross-arm tip: pylon arms run along local X, pole arms along local Z. */
function tip(p, y, off) {
  const lx = p.kind === 'pole' ? 0 : off, lz = p.kind === 'pole' ? off : 0, c = Math.cos(p.rot), sn = Math.sin(p.rot);
  return [p.x + lx * c - lz * sn, p.base + y, p.y + lx * sn + lz * c];
}

/** Street decor kinds. */
export const STREET = { lamp, barrel, debris, rubble, sign, bench, hydrant, mailbox, trash, puddle, cone, tire,
  skeleton, cable, trafficlight, neon, powerpole };
