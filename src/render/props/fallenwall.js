// What a stretch of the walls of Reedwater leaves when it falls: a slope of broken casts, and on it the large pieces that one walks up on (map.breaches, sim/terrain/slabs.js): of the wall, their armour
// still on them, and of the road that went through the gate. Nothing else stands higher over what one walks on than a pilot sees over, or one would go through it with one's eyes inside.
// Local frame as in rampart.js: X along the wall, +Z the town, -Z the land outside.
import { RAMPART, RENDER } from '../../config/index.js';
import { chance, pick, range } from './parts.js';
import { COLD, DEEP, PLATE, WORN } from './wallprofile.js';

const { back, ahead, slabs: S } = RAMPART.breach, STREET = RENDER.roads.kinds.street;
const LOW = [1, 6], EVEN = 7; // so high what is loose reaches over what it lies on; by no more than this does the middle of that stand off its edges

/** The rubble of the piece whose entry (map.rubble) is `e`, L half its length; of the housing of a gun, which has no slabs of its own, only what is loose. */
export function fallenWall(b, L, e, { slabs, base }) {
  const cos = Math.cos(e.rot), sin = Math.sin(e.rot), high = (x, z) => b.ctx.heightAt(e.x + x * cos - z * sin, e.y + x * sin + z * cos) - base;
  if (e.style !== 'barbette') for (const s of slabs) slab(b, s, (s.x - e.x) * cos + (s.y - e.y) * sin, (s.y - e.y) * cos - (s.x - e.x) * sin, s.top - base, s.rot - e.rot);
  const [from, to] = e.style === 'barbette' ? [-30, 30] : [-ahead * 0.95, back * 0.7], n = Math.round((L * (to - from)) / 620);
  /** Something sx by sy by sz that lies on what is under it, reaching `up` over it, where that is even enough. */
  const lay = (surface, T, sx, sy, sz, up, tint, turn = 0.12) => {
    for (let tries = 0; tries < 8; tries++) {
      const x = range(b, -0.96, 0.96) * L, z = range(b, from, to), y = high(x, z), [w, e, n, s] = [high(x - sx / 2, z), high(x + sx / 2, z), high(x, z - sz / 2), high(x, z + sz / 2)];
      if (Math.max(Math.abs(w + e - 2 * y), Math.abs(n + s - 2 * y)) > EVEN) continue;
      return b.sub(x, y, z, 0, () => b.add(surface, T, 0, up - sy / 2, 0, sx, sy, sz, { rx: Math.atan((n - s) / sz) + range(b, -turn, turn), rz: Math.atan((e - w) / sx) + range(b, -turn, turn), tint }));
    }
  };
  for (let i = 0; i < n; i++) { const s = range(b, 12, 30); lay('rubble', pick(b, b.rocks), s * 2, s, s * 1.7, range(b, ...LOW), pick(b, [0x9a958b, 0x8a857c, 0xaaa59a])); }
  for (let i = 0; i < n; i++) { const s = range(b, 5, 12); lay('rubble', pick(b, b.chips), s * 1.5, s, s * 1.3, range(b, 2, 7), pick(b, [0x9a958b, 0xb0aaa0, 0x77736b])); }
  for (let i = 0; i < n * 0.5; i++) lay('panel', b.U.block, range(b, 18, 44), 14, range(b, 14, 32), range(b, ...LOW), pick(b, WORN));
  for (let i = 0; i < n * 0.3; i++) lay('metal', b.U.block, range(b, 20, 40), 4, range(b, 14, 34), range(b, ...LOW), pick(b, PLATE));
  if (e.style === 'barbette') return;
  for (let i = 0; i < 7; i++) { // bars that stick out of it, beside the middle of the way
    const x = pick(b, [-1, 1]) * range(b, 0.4, 0.95) * L, z = range(b, from, to), y = high(x, z);
    for (let k = 0; k < 3; k++) b.beam('rust', x + k * 5, y - 3, z, x + k * 5 + range(b, -9, 9), y + range(b, 6, 12), z + range(b, -9, 9), 0.7, { cast: false });
  }
  for (const s of [-1, 1]) { // a floodlight of the wall that still burns, where it fell
    const x = s * L * range(b, 0.6, 0.85), z = -ahead * range(b, 0.6, 0.85), y = high(x, z);
    b.box('metalDark', x, y - 3, z, 16, 8, 9, { rx: -0.5, ry: -s * 0.5, tint: DEEP });
    b.lamp(x, y + 4, z + 4, 6, { color: COLD, intensity: 0, haloScale: 6, light: false });
    b.light(x, y + 40, z + 40, COLD, 2.6, 3.6);
  }
  if (chance(b, 0.7)) { // it burns off the way
    const x = pick(b, [-0.8, 0.8]) * L, z = -60, y = high(x, z);
    b.smoke(x, y + 6, z, 26, 0.5, 1);
    b.light(x, y + 40, z - 10, 0xff8a3a, 2.4, 3, true);
  }
}

/** One of the large pieces, the middle of its top at local (x, z), y high, turned by `turn`: the ground of all who walk there follows that top. */
function slab(b, { hw, hh, east, south, rot, paved }, x, z, y, turn) {
  const c = Math.cos(rot), n = Math.sin(rot), along = east * c + south * n, across = south * c - east * n, N = Math.hypot(along, 1, across);
  const lie = { rz: Math.asin(along / N), rx: Math.atan2(-across, 1) }, w = 2 * hw * Math.hypot(1, along), d = 2 * hh * Math.hypot(1, across), up = [-along / N, 1 / N, -across / N];
  /** A plate of it sx by h by sz whose top lies `under` below its own, moved by the shares u and v of its width and depth. */
  const plate = (surface, sx, h, sz, under, tint, u = 0, v = 0) => b.add(surface, b.U.box, up[0] * (-under - h / 2) + u * 2 * hw, up[1] * (-under - h / 2) + along * u * 2 * hw + across * v * 2 * hh, up[2] * (-under - h / 2) + v * 2 * hh, sx, h, sz, { ...lie, tint });
  b.sub(x, y, z, -turn, () => {
    if (paved) {
      plate('concrete', w, S.thick, d, 1.5, 0x8f8b84);
      plate('asphalt', w * 0.97, 3, d * 0.97, 0, 0xd8d4d0);
      return plate('paint', 3, 0.4, d * 0.6, -0.2, STREET.centre);
    }
    plate('panel', w, S.thick, d, 3, 0xc4c2bb);
    plate('metalLight', w * range(b, 0.72, 0.9), 6, d * range(b, 0.72, 0.92), 0, pick(b, PLATE), range(b, -0.05, 0.05));
    if (chance(b, 0.5)) plate('charred', w * 0.3, 1, d * 0.4, -0.3, 0xffffff, range(b, -0.25, 0.25), range(b, -0.2, 0.2));
  });
}
