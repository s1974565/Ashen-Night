// What every ship of the kind of 등대 carries, whatever its hull: twin turrets, the rail gun, drop bays, the hangar, engines and the head of the lamp,
// each where its design (SHIP, FLEET.ships) has it. Ship space as in config/ship.js. What moves is marked by `ship` (aShip, see render/sky/ship.js); guns are listed level, looking along +Z.
import { SHIP } from '../../config/index.js';
import { ball, box, cyl, lathe, slab } from '../../models/kit.js';

const PI = Math.PI;
const AHEAD = [PI / 2, 0, 0], TURNED = [0, PI / 2, 0];
/** Walls with rooms behind them, and open machinery between plates. */
export const ROOMS = [0, 0, 0, 1], WORKS = [0, 0, 0, 2];

function listBarrel(k, [x, y, z], length, w, ship) {
  const along = (r0, r1, from, to, m, seg = 8) => k.body(cyl(r1, r0, to - from, seg), { at: [x, y, z + (from + to) / 2], rot: AHEAD, m, ship });
  k.body(slab(w * 3, w * 2.7, length * 0.36, w * 0.5), { at: [x, y, z + length * 0.27], m: 'plate', ship });
  along(w, w * 0.84, length * 0.44, length * 0.87, 'steel');
  along(w * 1.2, w * 1.2, length * 0.66, length * 0.72, 'dark');
  k.body(slab(w * 2.8, w * 2.2, length * 0.14, w * 0.4), { at: [x, y, z + length * 0.93], m: 'dark', ship });
  k.glow(cyl(w * 0.72, w * 0.72, w * 0.5, 8), { at: [x, y, z + length], rot: AHEAD, c: 'muzzle', ship });
}

/** The twin turrets, low and angular, hanging from the belly. */
export function listTurrets(k, { mounts, length, apart }) {
  const u = length / 165;
  mounts.forEach(([x, y, z], i) => {
    const turns = [0, i + 1, 0, 0], lifts = [0, i + 1, 3, 0];
    k.body(cyl(48 * u, 56 * u, 14 * u, 12), { at: [x, y + 26 * u, z], m: 'dark' });
    k.body(slab(104 * u, 24 * u, 92 * u, 8 * u), { at: [x, y + 12 * u, z - 6 * u], m: 'plate', ship: turns });
    k.mirror((s) => k.body(slab(78 * u, 40 * u, 13 * u, 6 * u), { at: [x + 45 * u * s, y - 6 * u, z], rot: TURNED, m: 'hull', ship: turns }));
    k.body(slab(70 * u, 40 * u, 66 * u, 10 * u), { at: [x, y - 2 * u, z - 6 * u], m: 'dark', ship: lifts });
    k.body(slab(72 * u, 8 * u, 40 * u, 3 * u), { at: [x, y - 22 * u, z - 4 * u], m: 'red', ship: lifts });
    for (const s of [-1, 1]) listBarrel(k, [x + s * apart, y, z], length, 9 * u, [0, i + 1, s < 0 ? 1 : 2, 0]);
  });
}

/** The rail gun: two rails with the coils that drive the slug, open on both sides. */
export function listRail(k, { mounts, rail: { mount: [x, y, z], length: far } }) {
  const u = far / 240, n = mounts.length + 1;
  const lifts = { ship: [0, n, 3, 0] }, slides = { ship: [0, n, 1, 0] }, turns = { ship: [0, n, 0, 0] };
  const part = (size, [dx, dy, dz], o) => k.body(slab(...size.map((v) => v * u)), { at: [x + dx * u, y + dy * u, z + dz * u], ...o });
  k.body(cyl(56 * u, 64 * u, 16 * u, 12), { at: [x, y + 30 * u, z], m: 'dark' });
  part([112, 20, 110, 8], [0, 16, -8], { m: 'plate', ...turns });
  part([60, 52, 140, 10], [0, 0, -12], { m: 'dark', ...lifts });
  k.mirror((s) => {
    part([100, 52, 14, 6], [42 * s, -4, -4], { rot: TURNED, m: 'hull', ...turns });
    part([10, 30, 190, 3], [12 * s, 0, 145], { m: 'steel', ...slides });
    part([8, 16, 120, 3], [21 * s, 6, 110], { m: 'plate', ...slides });
  });
  k.glow(box(9 * u, 5 * u, 166 * u), { at: [x, y, z + 133 * u], c: 'muzzle', ...slides });
  for (let d = 70; d < 180; d += 52) part([50, 42, 12, 5], [0, 0, d], { m: 'dark', ...slides });
  part([44, 40, 34, 6], [0, 0, 216], { m: 'plate', ...slides });
}

/** Drop bays: hatches in the belly with their doors hanging open and the light of the racks inside. [w, d]: along and across the hull. */
export function listBays(k, bays, [w, d], deep) {
  for (const [x, y, z] of bays) {
    k.mirror((s) => {
      k.body(slab(w + 14, deep, 9, 3), { at: [x, y + deep / 2, z + s * (d / 2)], m: 'plate' });
      k.body(slab(d, deep, 9, 3), { at: [x + s * (w / 2), y + deep / 2, z], rot: TURNED, m: 'dark' });
      k.body(slab(w - 4, 30, 4, 1.5), { at: [x, y - 12, z + s * (d / 2 + 7)], rot: [-0.55 * s, 0, 0], m: 'dark' });
      k.glow(box(w - 16, 2.5, 2.5), { at: [x, y + 6, z + s * (d / 2 - 7)], c: 'bay' });
    });
    k.glow(box(w * 0.5, 3, d * 0.62), { at: [x, y + deep - 7, z], c: 'bay', gain: 0.8 });
  }
}

/** The hangar mouth in the near flank at a port, `w` × `h`, lit inside. */
export function listHangar(k, [x, y, z], [w, h, deep]) {
  const back = z - deep;
  k.body(slab(w + 44, 16, deep + 26, 6), { at: [x, y + h / 2 + 8, z - deep / 2], m: 'plate' });
  k.body(slab(w + 44, 14, deep + 44, 6), { at: [x, y - h / 2 - 7, z - deep / 2 + 9], m: 'hull' });
  k.mirror((s) => {
    k.body(slab(22, h, deep + 22, 6), { at: [x + s * (w / 2 + 11), y, z - deep / 2], m: 'hull' });
    k.body(slab(7, h, 7, 2), { at: [x + s * (w / 2 - 4), y, z + 4], m: 'red' });
  });
  k.glow(box(w, h, 3), { at: [x, y, back + 2], c: 'bay', gain: 0.35 });
  for (let i = 0; i < 3; i++) k.glow(box(w - 24, 2.5, 6), { at: [x, y + h / 2 - 2, back + 18 + i * 20], c: 'bay', gain: 2.2 });
  for (const [dx, dw] of [[-0.28, 0.22], [0.12, 0.3]]) k.body(slab(w * dw, h * 0.4, 26, 5), { at: [x + w * dx, y - h * 0.28, back + 22], m: 'dark' });
  for (let i = -2; i <= 2; i++) k.glow(box(w * 0.09, 2, 3), { at: [x + i * w * 0.2, y - h / 2 - 3, z + 32], c: 'bay', gain: 1.8 });
}

/** A slot of an engine: a long narrow nozzle `w` × `d` in an angular shroud that blows along `rot`'s -Y. */
export function listSlot(k, [x, y, z], w, d, rot = [0, 0, 0]) {
  // parts beside the middle of a turned slot
  const [rx, , rz] = rot, put = (dx, dy, dz) => {
    const cy = dy * Math.cos(rx) - dz * Math.sin(rx), cz = dy * Math.sin(rx) + dz * Math.cos(rx);
    return [x + dx * Math.cos(rz) - cy * Math.sin(rz), y + dx * Math.sin(rz) + cy * Math.cos(rz), z + cz];
  };
  k.body(slab(w + 24, 14, d + 24, 5), { at: [x, y - 4, z], rot, m: 'dark' });
  k.mirror((s) => {
    k.body(slab(w + 30, 16, 6, 2), { at: put(0, -6, s * (d / 2 + 6)), rot, m: 'hull' });
    k.body(box(7, 16, d + 10), { at: put(s * (w / 2 + 7), -6, 0), rot, m: 'hull' });
  });
  k.glow(box(w - 4, 3, d * 0.55), { at: put(0, -10.5, 0), rot, c: 'drive', ship: [0, 0, 0, 2] });
  const vanes = Math.max(1, Math.round(w / 34));
  for (let i = 1; i < vanes; i++) k.body(box(4, 6, d), { at: put(-w / 2 + (i * w) / vanes, -12, 0), rot, m: 'dark' });
}

/** The lamp at a port: a bright core between two lenses, one for each beam, in a yoke that turns with them. */
export function listLamp(k, [X, LANTERN]) {
  const { tilt } = SHIP.look.lamp, on = { ship: [1, 0, 0, 0] }, lit = { c: 'lamp', ship: [1, 0, 0, 1] };
  k.glow(ball(24, 1), { at: [X, LANTERN, 0], ...lit });
  k.body(lathe([[16, -48], [32, -42], [28, -33], [10, -29]], 8), { at: [X, LANTERN, 0], m: 'dark', ...on });
  k.body(lathe([[8, 42], [28, 36], [36, 28], [30, 25]], 8), { at: [X, LANTERN, 0], m: 'plate', ...on });
  for (const s of [1, -1]) {
    const out = (d) => [X + s * Math.cos(tilt) * d, LANTERN - Math.sin(tilt) * d, 0], rot = [0, 0, s * (-PI / 2 - tilt)];
    k.body(cyl(30, 23, 20, 8, true), { at: out(48), rot, m: 'plate', ...on });
    k.body(cyl(33, 33, 5, 8, true), { at: out(59), rot, m: 'dark', ...on });
    k.glow(cyl(26, 26, 3, 8), { at: out(56), rot, ...lit });
    k.body(slab(12, 78, 8, 3), { at: [X, LANTERN - 1, 33 * s], m: 'plate', ...on });
  }
}
