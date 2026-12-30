import type { Kit, ModelDetail } from '../../models/kit.ts';
// The machines that fight beside the player, in metres (+X forward, ground at y = 0): 경기갑 (trooper), 포격 기갑 (launcher),
// 중기갑 (walker), which walk on two reverse-jointed legs, and 대장갑 전차 (tank) on tracks; everything above the hips turns with
// the aim ({ torso } joint) and the guns kick back (recoil: metres) and go up and down about their `cradle`. Lamps sit front and back, so that a
// machine reads as a friend from behind as well.
import { ball, box, collect, cone, cyl, dome } from '../../models/kit.ts';
import { ALLY, HAZARD, friendly } from './paint.ts';

interface Legs { hip: number[]; knee: number[]; ankle: number[]; foot: number[]; z: number[]; w: number; pad: number[]; shin?: string; armorM?: string }

const PI = Math.PI;
const ALONG = [0, 0, PI / 2]; // turns a cylinder from +Y to the barrel axis (X)
const ACROSS = [PI / 2, 0, 0]; // … and to the shoulder axis (Z)

/** Both legs: [x, y] of hip, knee, ankle and foot, their distances z from the middle, thickness w, foot [length, height, width]. */
function legs(kit: Kit, { hip, knee, ankle, foot, z: [zh, zk, zf], w: width, pad: [len, height, wide], shin = 'steel', armorM = 'paint' }: Legs) {
  kit.mirror((side) => {
    const at = ([posX, posY]: readonly number[], posZ: number) => [posX, posY, posZ * side];
    const leg = kit.leg(at(hip, zh), at(knee, zk), at(foot, zf), width, side > 0 ? 0 : PI, { mid: at(ankle, zf), armor: true, thigh: 'paint', shin, armorM });
    // piston
    kit.strut('body', at([hip[0] + 0.02, hip[1] - 0.06], zh * 1.25), at([knee[0] - 0.05, knee[1] - 0.1], zk * 1.12), width * 0.3,
      { taper: 1, seg: 6, m: 'steel', leg: { ...leg, w0: 0.1, w1: 0.45 } });
    kit.body(box(len, height, wide), { at: [foot[0] + len * 0.1, height / 2, zf * side], m: 'plate', leg });
    // toes
    kit.mirror((inputSide) => kit.body(box(len * 0.3, height * 0.7, wide * 0.26), { at: [foot[0] + len * 0.68, height * 0.4, zf * side + inputSide * wide * 0.33], m: 'steel', leg }));
    kit.body(box(len * 0.35, height * 0.8, wide * 0.7), { at: [foot[0] - len * 0.48, height * 0.45, zf * side], m: 'steel', leg }); // heel spur
  });
}

/** A bundle of n barrels around an axis at [x, y, z], `len` long, with a clamp and a muzzle ring. */
function barrels(kit: Kit, count: number, [posX, posY, posZ]: readonly number[], len: number, spread: number, radius: number) {
  for (let index = 0; index < count; index++) {
    const angle = (index / count) * PI * 2;
    kit.body(cyl(radius, radius * 1.1, len, 6), { at: [posX + len / 2, posY + Math.cos(angle) * spread, posZ + Math.sin(angle) * spread], rot: ALONG, m: 'gun' });
  }
  for (const [progress, length] of [[0.55, 0.06], [0.93, 0.05]]) kit.body(
    cyl(spread + radius * 1.3, spread + radius * 1.3, length, 8),
    { at: [posX + len * progress, posY, posZ], rot: ALONG, m: 'steel' }
  );
}

/** 경기갑: slim, one rotary gun raised beside the head, a shield plate on the other arm, a single cyan eye. */
function listTrooper(kit: Kit) {
  legs(kit, { hip: [0, 1.2], knee: [0.32, 0.84], ankle: [-0.17, 0.38], foot: [0.05, 0.05], z: [0.2, 0.27, 0.29], w: 0.085, pad: [0.4, 0.08, 0.2] });
  kit.body(box(0.34, 0.2, 0.36), { at: [0, 1.2, 0], m: 'steel' }); // hips
  kit.body(cyl(0.1, 0.1, 0.5, 8), { at: [0, 1.2, 0], rot: ACROSS, m: 'joint' });
  kit.on({ torso: {} }, () => {
    kit.body(cyl(0.13, 0.17, 0.2, 8), { at: [0, 1.38, 0], m: 'joint' }); // waist
    kit.body(box(0.44, 0.4, 0.5), { at: [-0.02, 1.68, 0], m: 'paint' }); // chest
    kit.body(box(0.16, 0.42, 0.44), { at: [0.24, 1.66, 0], rot: [0, 0, 0.28], m: 'armor' }); // breastplate, sloping down and back
    kit.body(box(0.05, 0.12, 0.3), { at: [0.34, 1.74, 0], rot: [0, 0, 0.28], m: 'accent' });
    kit.body(box(0.24, 0.1, 0.92), { at: [-0.03, 1.91, 0], m: 'steel' }); // shoulder yoke
    kit.body(box(0.2, 0.42, 0.38), { at: [-0.32, 1.68, 0], m: 'plate' }); // pack
    kit.mirror((side) => {
      kit.glow(box(0.03, 0.3, 0.07), { at: [-0.43, 1.7, 0.11 * side] }); // pack lamps, seen from behind
      kit.body(cyl(0.045, 0.055, 0.24, 7), { at: [-0.36, 1.98, 0.13 * side], rot: [0, 0, 0.3], m: 'joint' }); // exhausts
    });
    // sensor head: a boxy hood over one big eye
    kit.body(cyl(0.06, 0.07, 0.12, 7), { at: [0.03, 2.0, 0], m: 'joint' });
    kit.body(box(0.28, 0.18, 0.24), { at: [0.08, 2.13, 0], m: 'armor' });
    kit.body(box(0.34, 0.04, 0.28), { at: [0.1, 2.24, 0], m: 'accent' });
    kit.body(cyl(0.085, 0.085, 0.05, 10), { at: [0.23, 2.12, 0], rot: ALONG, m: 'joint' });
    kit.glow(ball(0.066, 1), { at: [0.25, 2.12, 0], scale: [0.6, 1, 1], c: 'eye' });
    kit.body(box(0.14, 0.14, 0.03), { at: [-0.05, 2.33, 0.06], m: 'steel' }); // fin
    // right: the gun arm, elbow low, gun at shoulder height
    kit.body(ball(0.12, 1), { at: [-0.02, 1.84, 0.4], m: 'accent' });
    kit.strut('body', [-0.04, 1.8, 0.46], [-0.1, 1.52, 0.5], 0.06, { taper: 0.9, seg: 6, m: 'steel' });
    kit.strut('body', [-0.1, 1.52, 0.5], [0.16, 1.66, 0.5], 0.06, { taper: 0.9, seg: 6, m: 'steel' });
    kit.on({ torso: { recoil: 0.07, cradle: [0.02, 1.76, 0.5] } }, () => {
      kit.body(box(0.46, 0.2, 0.19), { at: [0.2, 1.76, 0.5], m: 'gun' });
      kit.body(box(0.3, 0.06, 0.22), { at: [0.22, 1.88, 0.5], m: 'accent' });
      kit.body(cyl(0.13, 0.13, 0.15, 10), { at: [0.12, 1.62, 0.6], rot: ACROSS, m: 'plate' }); // drum
      barrels(kit, 4, [0.4, 1.76, 0.5], 0.72, 0.055, 0.026);
    });
    // left: a forearm shield
    kit.body(ball(0.12, 1), { at: [-0.02, 1.84, -0.4], m: 'accent' });
    kit.strut('body', [-0.04, 1.8, -0.46], [0.0, 1.46, -0.52], 0.06, { taper: 0.9, seg: 6, m: 'steel' });
    kit.strut('body', [0.0, 1.46, -0.52], [0.34, 1.52, -0.44], 0.055, { taper: 0.9, seg: 6, m: 'steel' });
    kit.body(box(0.06, 0.66, 0.36), { at: [0.36, 1.56, -0.46], rot: [0, -0.2, 0.08], m: 'paint' });
    kit.body(box(0.05, 0.14, 0.3), { at: [0.4, 1.76, -0.47], rot: [0, -0.2, 0.08], m: 'accent' });
    kit.glow(box(0.03, 0.05, 0.22), { at: [0.41, 1.42, -0.47], rot: [0, -0.2, 0.08] });
  });
}

/** 포격 기갑: squat and broad, the box of six rockets on its back as wide as itself, no neck. */
function listLauncher(kit: Kit) {
  legs(kit, { hip: [0, 1.08], knee: [0.36, 0.8], ankle: [-0.14, 0.38], foot: [0.06, 0.06], z: [0.34, 0.46, 0.48], w: 0.135, pad: [0.56, 0.1, 0.36] });
  kit.body(box(0.5, 0.3, 0.62), { at: [0, 1.1, 0], m: 'steel' });
  kit.body(cyl(0.16, 0.16, 0.86, 9), { at: [0, 1.08, 0], rot: ACROSS, m: 'joint' });
  kit.on({ torso: {} }, () => {
    kit.body(cyl(0.28, 0.32, 0.16, 10), { at: [0, 1.32, 0], m: 'joint' }); // slewing ring
    kit.body(box(0.86, 0.54, 0.92), { at: [-0.02, 1.64, 0], m: 'paint' });
    kit.body(box(0.32, 0.5, 0.84), { at: [0.42, 1.58, 0], rot: [0, 0, 0.35], m: 'armor' }); // sloped nose
    kit.body(box(0.06, 0.1, 0.86), { at: [0.6, 1.46, 0], rot: [0, 0, 0.35], m: 'accent' });
    kit.body(box(0.3, 0.2, 0.44), { at: [0.36, 1.97, 0], m: 'plate' }); // sensor turret, no neck
    kit.body(box(0.34, 0.05, 0.5), { at: [0.37, 2.08, 0], m: 'accent' });
    kit.glow(box(0.04, 0.08, 0.34), { at: [0.52, 1.97, 0], c: 'eye' }); // visor
    kit.mirror((side) => {
      kit.body(box(0.42, 0.34, 0.16), { at: [0.06, 1.6, 0.54 * side], m: 'plate' }); // side bins
      kit.body(box(0.3, 0.06, 0.17), { at: [0.06, 1.8, 0.54 * side], m: 'accent' });
      kit.strut('body', [0.1, 1.86, 0.4 * side], [-0.02, 2.24, 0.4 * side], 0.06, { taper: 1, seg: 6, m: 'steel' }); // cradle arms
      kit.glow(box(0.03, 0.1, 0.2), { at: [-0.46, 1.7, 0.26 * side] }); // tail lamps
      kit.body(cyl(0.07, 0.08, 0.3, 8), { at: [-0.5, 1.5, 0.3 * side], rot: [0, 0, 1.1], m: 'joint' }); // exhausts
    });
    kit.on({ torso: { recoil: 0.14, cradle: [-0.02, 2.24, 0] } }, () => rocketBox(kit, [-0.06, 2.5, 0], 1.04, 0.5, 1.02));
  });
}

/** A box of 2 × 3 rocket tubes centred at `at`: open tubes with the warheads showing, blast doors behind, lamps on the back. */
export function rocketBox(kit: Kit, [posX, posY, posZ]: readonly number[], len: number, height: number, wide: number) {
  kit.body(box(len, height, wide), { at: [posX, posY, posZ], m: 'paint' });
  kit.mirror((side) => kit.body(box(len * 1.02, height * 0.16, 0.05), { at: [posX, posY, posZ + (wide / 2) * side], m: 'accent' }));
  kit.body(box(0.06, height * 1.12, wide * 1.06), { at: [posX + len / 2, posY, posZ], m: 'steel' }); // front frame
  kit.body(box(0.06, height * 1.12, wide * 1.06), { at: [posX - len / 2, posY, posZ], m: 'steel' });
  const radius = Math.min(height / 4.6, wide / 7);
  for (let index = 0; index < 6; index++) {
    const at = (dx: number) => [posX + dx, posY + (index < 3 ? 1 : -1) * height * 0.24, posZ + ((index % 3) - 1) * wide * 0.31];
    const cell = at(len / 2 + 0.04), rear = at(-len / 2 - 0.05);
    kit.body(cyl(radius, radius, 0.06, 10), { at: cell, rot: ALONG, m: 'joint' });
    kit.body(cone(radius * 0.7, radius * 1.7, 8), { at: [cell[0] + radius * 0.5, cell[1], cell[2]], rot: [0, 0, -PI / 2], m: 'steel' }); // warhead
    kit.body(cyl(radius * 0.9, radius * 0.6, 0.08, 8), { at: rear, rot: ALONG, m: 'joint' }); // blast tube
  }
  kit.glow(box(0.03, 0.07, wide * 0.5), { at: [posX - len / 2 - 0.04, posY + height * 0.5, posZ] });
  kit.glow(box(len * 0.4, 0.05, 0.07), { at: [posX, posY + height / 2 + 0.02, posZ] });
}

/** 중기갑: heavy machinery on hydraulic legs, an armoured cab, twin autocannons on both sides. */
function listWalker(kit: Kit) {
  legs(kit, { hip: [0, 1.85], knee: [0.5, 1.15], ankle: [-0.3, 0.5], foot: [0.05, 0.06], z: [0.5, 0.62, 0.62], w: 0.17, pad: [0.78, 0.12, 0.42] });
  kit.body(box(0.85, 0.45, 1.0), { at: [0, 1.95, 0], m: 'steel' }); // hip block
  kit.body(cyl(0.22, 0.22, 1.1, 10), { at: [0, 1.9, 0], rot: ACROSS, m: 'gun' }); // hip axle
  kit.on({ torso: {} }, () => {
    kit.mirror((side) => {
      kit.on({ torso: { recoil: 0.1, cradle: [0.1, 2.35, 0.82 * side] } }, () => {
        kit.body(box(0.6, 0.38, 0.34), { at: [0.3, 2.35, 0.82 * side], m: 'paint' });
        kit.body(box(0.5, 0.12, 0.38), { at: [0.25, 2.57, 0.82 * side], m: 'accent' });
        for (const dy of [0.08, -0.08]) {
          kit.body(cyl(0.045, 0.05, 1.05, 8), { at: [1.1, 2.35 + dy, 0.82 * side], rot: ALONG, m: 'gun' });
          kit.body(cyl(0.065, 0.065, 0.14, 8), { at: [1.62, 2.35 + dy, 0.82 * side], rot: ALONG, m: 'steel' });
        }
      });
      kit.body(box(0.3, 0.22, 0.2), { at: [-0.1, 2.25, 0.82 * side], m: 'gun' }); // ammo box
      kit.body(box(0.9, 0.5, 0.06), { at: [0.05, 2.45, 0.6 * side], m: 'paint' }); // side armour skirt
      kit.body(box(0.6, 0.1, 0.07), { at: [0.05, 2.62, 0.6 * side], m: 'accent' });
      kit.glow(box(0.16, 0.08, 0.03), { at: [-0.3, 2.76, 0.61 * side] }); // side marker
      kit.body(box(0.6, 0.24, 0.04), { at: [0.35, 2.82, 0.58 * side], m: 'glass' });
      kit.body(box(1.2, 0.05, 0.05), { at: [0, 3.14, 0.45 * side], m: 'steel' }); // roof rails
      kit.body(cyl(0.07, 0.08, 0.7, 8), { at: [-0.95, 3.15, 0.3 * side], m: 'steel' }); // exhaust stack
      kit.body(cyl(0.08, 0.08, 0.06, 8), { at: [-0.95, 3.5, 0.3 * side], m: 'joint' });
      kit.glow(box(0.04, 0.1, 0.12), { at: [0.98, 2.3, 0.4 * side], c: 'lamp' }); // headlights
      kit.glow(box(0.03, 0.12, 0.2), { at: [-1.17, 2.72, 0.32 * side] }); // tail lamps
    });
    // cab: armoured box with a chamfered nose, a sensor slit for a window, roof rails, engine block and exhaust stacks
    kit.body(box(1.45, 0.85, 1.15), { at: [0.05, 2.6, 0], m: 'paint' });
    kit.body(box(0.5, 0.55, 1.1), { at: [0.85, 2.46, 0], rot: [0, 0, -0.5], m: 'armor' }); // nose
    kit.body(box(0.06, 0.3, 0.86), { at: [0.86, 2.83, 0], rot: [0, 0, 0.35], m: 'glass' });
    kit.glow(box(0.04, 0.09, 0.72), { at: [0.9, 2.84, 0], rot: [0, 0, 0.35], c: 'eye' });
    kit.body(box(1.3, 0.08, 1.05), { at: [0.0, 3.06, 0], m: 'steel' }); // roof
    kit.body(box(0.6, 0.75, 0.95), { at: [-0.85, 2.5, 0], m: 'plate' }); // engine block
    for (let index = 0; index < 5; index++) kit.body(box(0.05, 0.045, 0.8), { at: [-1.16, 2.3 + index * 0.1, 0], m: 'joint' }); // grille
    // hazard stripe
    for (let index = 0; index < 6; index++) kit.body(box(0.03, 0.12, 0.17), { at: [1.0, 2.12, -0.47 + index * 0.19], rot: [0, 0, -0.5], m: 'paint', color: HAZARD[index % 2] });
    kit.strut('body', [-0.5, 3.1, -0.4], [-0.55, 3.85, -0.42], 0.012, { m: 'joint' }); // whip antenna
    kit.glow(box(0.05, 0.05, 0.05), { at: [-0.55, 3.86, -0.42] });
  });
}

/** 대장갑 전차: a broad hull between two tracks, and a turret with a long cannon under a dome of machine guns. */
function listTank(kit: Kit) {
  const legLength = 2.7; // half its length
  kit.mirror((side) => {
    const posZ = 1.62 * side;
    kit.body(box(2 * legLength - 0.9, 0.24, 0.62), { at: [0, 0.16, posZ], m: 'joint' }); // the run on the ground
    kit.body(box(2 * legLength - 0.5, 0.2, 0.62), { at: [0, 1.02, posZ], m: 'joint' }); // and the one above
    for (const posX of [-legLength + 0.42, legLength - 0.42]) kit.body(cyl(0.52, 0.52, 0.6, 14), { at: [posX, 0.6, posZ], rot: ACROSS, m: 'joint' });
    for (let index = 0; index < 5; index++) {
      kit.body(cyl(0.36, 0.36, 0.66, 12), { at: [-1.6 + index * 0.8, 0.42, posZ], rot: ACROSS, m: 'steel' });
      kit.body(cyl(0.13, 0.13, 0.7, 8), { at: [-1.6 + index * 0.8, 0.42, posZ], rot: ACROSS, m: 'plate' });
    }
    for (let index = 0; index < 12; index++) kit.body(box(0.1, 0.07, 0.68), { at: [-1.95 + index * 0.355, 1.14, posZ], m: 'steel' }); // grousers
    kit.body(box(2 * legLength - 0.7, 0.62, 0.1), { at: [0, 1.02, posZ + 0.36 * side], m: 'armor' }); // skirt
    kit.body(box(1.0, 0.14, 0.12), { at: [1.3, 1.02, posZ + 0.37 * side], m: 'accent' });
    kit.glow(box(0.5, 0.06, 0.05), { at: [-1.4, 1.2, posZ + 0.42 * side] });
    kit.glow(box(0.05, 0.12, 0.3), { at: [2.36, 1.28, 0.8 * side], c: 'lamp' });
    kit.glow(box(0.05, 0.1, 0.4), { at: [-2.42, 1.4, 0.8 * side] });
    kit.body(cyl(0.12, 0.14, 0.6, 8), { at: [-2.2, 1.95, 0.8 * side], m: 'steel' }); // exhausts
  });
  kit.body(box(4.6, 0.9, 2.6), { at: [-0.05, 1.05, 0], m: 'paint' }); // hull
  kit.body(box(1.1, 0.75, 2.56), { at: [2.0, 1.0, 0], rot: [0, 0, -0.62], m: 'armor' }); // glacis
  kit.body(box(1.4, 0.22, 2.3), { at: [-1.55, 1.6, 0], m: 'plate' }); // engine deck
  for (let index = 0; index < 5; index++) kit.body(box(0.08, 0.05, 1.8), { at: [-2.05 + index * 0.24, 1.73, 0], m: 'joint' });
  kit.body(cyl(1.02, 1.1, 0.26, 16), { at: [0.1, 1.62, 0], m: 'steel' }); // slewing ring
  kit.on({ torso: {} }, () => {
    kit.body(box(2.0, 0.82, 1.9), { at: [-0.05, 2.12, 0], m: 'paint' });
    kit.mirror((side) => kit.body(box(1.7, 0.7, 0.3), { at: [0, 2.12, 1.0 * side], rot: [0.25 * side, 0, 0], m: 'armor' }));
    kit.body(box(0.7, 0.6, 1.5), { at: [1.05, 2.1, 0], rot: [0, 0, -0.4], m: 'armor' });
    kit.body(box(0.8, 0.5, 1.5), { at: [-1.35, 2.15, 0], m: 'plate' }); // bustle
    kit.glow(box(0.05, 0.1, 0.5), { at: [1.18, 2.42, 0.45], rot: [0, 0, 0.3], c: 'eye' });
    kit.glow(box(0.3, 0.05, 0.05), { at: [-1.4, 2.42, 0.78] });
    kit.glow(box(0.3, 0.05, 0.05), { at: [-1.4, 2.42, -0.78] });
    kit.body(cyl(0.44, 0.52, 0.3, 14), { at: [-0.25, 2.66, 0], m: 'steel' }); // the roof station: a dome with guns all around
    kit.body(dome(0.42), { at: [-0.25, 2.8, 0], m: 'armor' });
    for (let index = 0; index < 4; index++) {
      const progress = (index + 0.5) * (PI / 2), cosine = Math.cos(progress), posZ = Math.sin(progress);
      kit.strut('body', [-0.25 + cosine * 0.3, 2.94, posZ * 0.3], [-0.25 + cosine * 0.95, 2.98, posZ * 0.95], 0.045, { m: 'gun' });
    }
    kit.strut('body', [-1.5, 2.4, 0.6], [-1.55, 4.0, 0.62], 0.018, { m: 'joint' });
    kit.on({ torso: { recoil: 0.7, cradle: [0.95, 2.14, 0] } }, () => {
      kit.body(cyl(0.3, 0.36, 0.7, 14), { at: [1.45, 2.14, 0], rot: ALONG, m: 'steel' }); // mantlet
      kit.body(cyl(0.14, 0.18, 3.0, 14), { at: [3.1, 2.14, 0], rot: ALONG, m: 'gun' });
      kit.body(cyl(0.21, 0.21, 0.6, 14), { at: [3.0, 2.14, 0], rot: ALONG, m: 'plate' }); // fume extractor
      kit.body(box(0.55, 0.3, 0.46), { at: [4.7, 2.14, 0], m: 'steel' }); // muzzle brake
      kit.glow(box(1.0, 0.05, 0.05), { at: [2.0, 2.34, 0] });
    });
  });
}

/** What each type is built by, and its height in metres without antennas (ALLIES[type].height decides the drawn size). */
const ROBOTS: Record<string, [(kit: Kit) => void, number]> = {
  trooper: [listTrooper, 2.4], launcher: [listLauncher, 2.8], walker: [listWalker, 3.6], tank: [listTank, 3.25],
};

/** Step generator: {body, glow, height} of an allied machine. */
export function* buildAllyModel(type: string, tess: ModelDetail = 0) {
  const [list, height] = ROBOTS[type];
  return yield* collect(friendly(ALLY), tess, list).build({ height });
}
