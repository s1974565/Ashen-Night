import type { Kit, PartOptions } from '../../models/kit.ts';
import type { ShipDesign } from './ship.ts';
// What every ship of the kind of 등대 carries, whatever its hull: twin turrets, the rail gun, drop bays, the hangar, engines and the head of the lamp,
// each where its design (SHIP, FLEET.ships) has it. Ship space as in config/fleet/ship.ts. What moves is marked by `ship` (aShip, see render/sky/ship.ts); guns are listed level, looking along +Z.
import { SHIP } from '../../config/index.ts';
import { ball, box, cyl, lathe, slab } from '../../models/kit.ts';

const PI = Math.PI;
const AHEAD = [PI / 2, 0, 0], TURNED = [0, PI / 2, 0];
/** Walls with rooms behind them, and open machinery between plates. */
export const ROOMS = [0, 0, 0, 1], WORKS = [0, 0, 0, 2];

function listBarrel(kit: Kit, [posX, posY, posZ]: readonly number[], length: number, width: number, ship: number[]) {
  const along = (r0: number, r1: number, from: number, to: number, material: string, seg = 8) => kit.body(
    cyl(r1, r0, to - from, seg), { at: [posX, posY, posZ + (from + to) / 2], rot: AHEAD, m: material, ship }
  );
  kit.body(slab(width * 3, width * 2.7, length * 0.36, width * 0.5), { at: [posX, posY, posZ + length * 0.27], m: 'plate', ship });
  along(width, width * 0.84, length * 0.44, length * 0.87, 'steel');
  along(width * 1.2, width * 1.2, length * 0.66, length * 0.72, 'dark');
  kit.body(slab(width * 2.8, width * 2.2, length * 0.14, width * 0.4), { at: [posX, posY, posZ + length * 0.93], m: 'dark', ship });
  kit.glow(cyl(width * 0.72, width * 0.72, width * 0.5, 8), { at: [posX, posY, posZ + length], rot: AHEAD, c: 'muzzle', ship });
}

/** The twin turrets, low and angular, hanging from the belly. */
export function listTurrets(kit: Kit, { mounts, length, apart }: ShipDesign['guns']) {
  const along = length / 165;
  mounts.forEach(([posX, posY, posZ], index) => {
    const turns = [0, index + 1, 0, 0], lifts = [0, index + 1, 3, 0];
    kit.body(cyl(48 * along, 56 * along, 14 * along, 12), { at: [posX, posY + 26 * along, posZ], m: 'dark' });
    kit.body(slab(104 * along, 24 * along, 92 * along, 8 * along), { at: [posX, posY + 12 * along, posZ - 6 * along], m: 'plate', ship: turns });
    kit.mirror((side) => kit.body(slab(78 * along, 40 * along, 13 * along, 6 * along), { at: [posX + 45 * along * side, posY - 6 * along, posZ], rot: TURNED, m: 'hull', ship: turns }));
    kit.body(slab(70 * along, 40 * along, 66 * along, 10 * along), { at: [posX, posY - 2 * along, posZ - 6 * along], m: 'dark', ship: lifts });
    kit.body(slab(72 * along, 8 * along, 40 * along, 3 * along), { at: [posX, posY - 22 * along, posZ - 4 * along], m: 'red', ship: lifts });
    for (const side of [-1, 1]) listBarrel(kit, [posX + side * apart, posY, posZ], length, 9 * along, [0, index + 1, side < 0 ? 1 : 2, 0]);
  });
}

/** The rail gun: two rails with the coils that drive the slug, open on both sides. */
export function listRail(kit: Kit, { mounts, rail: { mount: [posX, posY, posZ], length: far } }: ShipDesign['guns']) {
  const along = far / 240, count = mounts.length + 1;
  const lifts = { ship: [0, count, 3, 0] }, slides = { ship: [0, count, 1, 0] }, turns = { ship: [0, count, 0, 0] };
  const part = (size: number[], [dx, dy, dz]: readonly number[], options: PartOptions) => kit.body(
    slab(size[0] * along, size[1] * along, size[2] * along, size[3] * along),
    { at: [posX + dx * along, posY + dy * along, posZ + dz * along], ...options }
  );
  kit.body(cyl(56 * along, 64 * along, 16 * along, 12), { at: [posX, posY + 30 * along, posZ], m: 'dark' });
  part([112, 20, 110, 8], [0, 16, -8], { m: 'plate', ...turns });
  part([60, 52, 140, 10], [0, 0, -12], { m: 'dark', ...lifts });
  kit.mirror((side) => {
    part([100, 52, 14, 6], [42 * side, -4, -4], { rot: TURNED, m: 'hull', ...turns });
    part([10, 30, 190, 3], [12 * side, 0, 145], { m: 'steel', ...slides });
    part([8, 16, 120, 3], [21 * side, 6, 110], { m: 'plate', ...slides });
  });
  kit.glow(box(9 * along, 5 * along, 166 * along), { at: [posX, posY, posZ + 133 * along], c: 'muzzle', ...slides });
  for (let depth = 70; depth < 180; depth += 52) part([50, 42, 12, 5], [0, 0, depth], { m: 'dark', ...slides });
  part([44, 40, 34, 6], [0, 0, 216], { m: 'plate', ...slides });
}

/** Drop bays: hatches in the belly with their doors hanging open and the light of the racks inside. [w, d]: along and across the hull. */
export function listBays(kit: Kit, bays: readonly (readonly number[])[], [width, depth]: readonly number[], deep: number) {
  for (const [posX, posY, posZ] of bays) {
    kit.mirror((side) => {
      kit.body(slab(width + 14, deep, 9, 3), { at: [posX, posY + deep / 2, posZ + side * (depth / 2)], m: 'plate' });
      kit.body(slab(depth, deep, 9, 3), { at: [posX + side * (width / 2), posY + deep / 2, posZ], rot: TURNED, m: 'dark' });
      kit.body(slab(width - 4, 30, 4, 1.5), { at: [posX, posY - 12, posZ + side * (depth / 2 + 7)], rot: [-0.55 * side, 0, 0], m: 'dark' });
      kit.glow(box(width - 16, 2.5, 2.5), { at: [posX, posY + 6, posZ + side * (depth / 2 - 7)], c: 'bay' });
    });
    kit.glow(box(width * 0.5, 3, depth * 0.62), { at: [posX, posY + deep - 7, posZ], c: 'bay', gain: 0.8 });
  }
}

/** The hangar mouth in the near flank at a port, `w` × `h`, lit inside. */
export function listHangar(kit: Kit, [posX, posY, posZ]: readonly number[], [width, height, deep]: readonly number[]) {
  const back = posZ - deep;
  kit.body(slab(width + 44, 16, deep + 26, 6), { at: [posX, posY + height / 2 + 8, posZ - deep / 2], m: 'plate' });
  kit.body(slab(width + 44, 14, deep + 44, 6), { at: [posX, posY - height / 2 - 7, posZ - deep / 2 + 9], m: 'hull' });
  kit.mirror((side) => {
    kit.body(slab(22, height, deep + 22, 6), { at: [posX + side * (width / 2 + 11), posY, posZ - deep / 2], m: 'hull' });
    kit.body(slab(7, height, 7, 2), { at: [posX + side * (width / 2 - 4), posY, posZ + 4], m: 'red' });
  });
  kit.glow(box(width, height, 3), { at: [posX, posY, back + 2], c: 'bay', gain: 0.35 });
  for (let index = 0; index < 3; index++) kit.glow(box(width - 24, 2.5, 6), { at: [posX, posY + height / 2 - 2, back + 18 + index * 20], c: 'bay', gain: 2.2 });
  for (const [dx, dw] of [[-0.28, 0.22], [0.12, 0.3]]) kit.body(slab(width * dw, height * 0.4, 26, 5), { at: [posX + width * dx, posY - height * 0.28, back + 22], m: 'dark' });
  for (let index = -2; index <= 2; index++) kit.glow(box(width * 0.09, 2, 3), { at: [posX + index * width * 0.2, posY - height / 2 - 3, posZ + 32], c: 'bay', gain: 1.8 });
}

/** A slot of an engine: a long narrow nozzle `w` × `d` in an angular shroud that blows along `rot`'s -Y. */
export function listSlot(kit: Kit, [posX, posY, posZ]: readonly number[], width: number, depth: number, rot = [0, 0, 0]) {
  // parts beside the middle of a turned slot
  const [rx, , rz] = rot, put = (dx: number, dy: number, dz: number) => {
    const cy = dy * Math.cos(rx) - dz * Math.sin(rx), cz = dy * Math.sin(rx) + dz * Math.cos(rx);
    return [posX + dx * Math.cos(rz) - cy * Math.sin(rz), posY + dx * Math.sin(rz) + cy * Math.cos(rz), posZ + cz];
  };
  kit.body(slab(width + 24, 14, depth + 24, 5), { at: [posX, posY - 4, posZ], rot, m: 'dark' });
  kit.mirror((side) => {
    kit.body(slab(width + 30, 16, 6, 2), { at: put(0, -6, side * (depth / 2 + 6)), rot, m: 'hull' });
    kit.body(box(7, 16, depth + 10), { at: put(side * (width / 2 + 7), -6, 0), rot, m: 'hull' });
  });
  kit.glow(box(width - 4, 3, depth * 0.55), { at: put(0, -10.5, 0), rot, c: 'drive', ship: [0, 0, 0, 2] });
  const vanes = Math.max(1, Math.round(width / 34));
  for (let index = 1; index < vanes; index++) kit.body(box(4, 6, depth), { at: put(-width / 2 + (index * width) / vanes, -12, 0), rot, m: 'dark' });
}

/** The lamp at a port: a bright core between two lenses, one for each beam, in a yoke that turns with them. */
export function listLamp(kit: Kit, [centerX, LANTERN]: readonly number[]) {
  const { tilt } = SHIP.look.lamp, on = { ship: [1, 0, 0, 0] }, lit = { c: 'lamp', ship: [1, 0, 0, 1] };
  kit.glow(ball(24, 1), { at: [centerX, LANTERN, 0], ...lit });
  kit.body(lathe([[16, -48], [32, -42], [28, -33], [10, -29]], 8), { at: [centerX, LANTERN, 0], m: 'dark', ...on });
  kit.body(lathe([[8, 42], [28, 36], [36, 28], [30, 25]], 8), { at: [centerX, LANTERN, 0], m: 'plate', ...on });
  for (const side of [1, -1]) {
    const out = (depth: number) => [centerX + side * Math.cos(tilt) * depth, LANTERN - Math.sin(tilt) * depth, 0], rot = [0, 0, side * (-PI / 2 - tilt)];
    kit.body(cyl(30, 23, 20, 8, true), { at: out(48), rot, m: 'plate', ...on });
    kit.body(cyl(33, 33, 5, 8, true), { at: out(59), rot, m: 'dark', ...on });
    kit.glow(cyl(26, 26, 3, 8), { at: out(56), rot, ...lit });
    kit.body(slab(12, 78, 8, 3), { at: [centerX, LANTERN - 1, 33 * side], m: 'plate', ...on });
  }
}
