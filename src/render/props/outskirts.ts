import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
import type { ObstacleShape, DecorShape } from './place.ts';
import type { Rotor } from './model.ts';
// What stands at the two places of the second night (config/missions/outskirts.ts): the cooling towers, the turbine halls and transformers of the power complex, the canopies and the overhead line of
// Newfield Station (its hall: newfield.ts), and the control building of the complex.
import { blaze } from './rampart.ts';
import { HALF_PI, chance, door, flatRoof, lattice, pick } from './parts.ts';

const SIDES = [-1, 1], COLD = swatch.slate937, WARM = swatch.amber904;

/** The shell of a cooling tower at t (0 its foot, 1 its rim): share of the radius at its foot. */
const waist = (progress: number) => 0.62 + 0.38 * Math.abs(1 - progress / 0.72) ** 1.7;

/** A hyperboloid of concrete on slanting legs, red lamps around its rim, steam pouring out. */
function coolingtower(builder: Builder, { W: radius, H: height }: ObstacleShape) {
  const legs = 18, foot = height * 0.07;
  builder.cyl('concreteDark', 0, -14, 0, radius * 1.04, 18);
  for (let index = 0; index < legs; index++) {
    const angle = (index / legs) * Math.PI * 2, color = ((index + 0.5) / legs) * Math.PI * 2;
    for (const [from, to] of [[angle, color], [color + Math.PI / legs, color]]) builder.beam(
      'concrete', Math.cos(from) * radius, 0, Math.sin(from) * radius, Math.cos(to) * radius * 0.95, foot,
      Math.sin(to) * radius * 0.95, 5
    );
  }
  const at = (progress: number) => foot + progress * (height - foot);
  for (const [from, to, tint, out] of [[0, 1, swatch.stone812, 0], [6 / 9, 7 / 9, swatch.red545, 1.2], [8 / 9, 1, swatch.red545, 1.2]]) { // the shell, and two red bands around it
    const steps = Math.ceil((to - from) * 16);
    builder.add('concrete', builder.template(`shell${from}`, (THREE) => new THREE.LatheGeometry(Array.from({ length: steps + 1 }, (_, index) => {
      const progress = from + ((to - from) * index) / steps;
      return new THREE.Vector2(waist(progress), progress);
    }), 40), 'wrap'), 0, foot, 0, radius + out, height - foot, radius + out, { tint });
  }
  builder.add('charred', builder.U.cyl, 0, at(1) - 10, 0, radius * waist(1) * 1.94, 1, radius * waist(1) * 1.94, { cast: false }); // its dark mouth
  for (let index = 0; index < 6; index++) {
    const angle = (index / 6) * Math.PI * 2, localRadius = radius * waist(1) + 3;
    builder.blink(Math.cos(angle) * localRadius, height + 3, Math.sin(angle) * localRadius, 5);
  }
  builder.steam(0, height - 4, 0, radius * 0.8);
  for (let index = 0; index < 4; index++) {
    const angle = (index / 4) * Math.PI * 2 + 0.4;
    builder.lamp(Math.cos(angle) * (radius + 14), 6, Math.sin(angle) * (radius + 14), 5, { color: COLD, intensity: 1.2, distance: 1.8, light: index % 2 === 0 });
    builder.coneTo(Math.cos(angle) * (radius + 14), 6, Math.sin(angle) * (radius + 14), Math.cos(angle) * radius * 0.8, height * 0.6, Math.sin(angle) * radius * 0.8, 70);
  }
}

/** A long hall for the turbines: buttressed walls, one tall window after the other with the light of the machines behind it, vents along the roof. */
export function turbineHall(builder: Builder, halfWidth: number, halfDepth: number, height: number) {
  const bays = Math.max(4, Math.round(halfWidth / 34)), step = (2 * halfWidth) / bays;
  builder.box('concreteDark', 0, -10, 0, halfWidth * 2 + 6, 20, halfDepth * 2 + 6);
  builder.box('panel', 0, 8, 0, halfWidth * 2, height - 22, halfDepth * 2, { tint: swatch.steel753 });
  builder.add('roofMetal', builder.U.gable, 0, height - 4, 0, halfWidth * 2 + 8, 26, halfDepth * 2 + 8, { tint: swatch.steel491 });
  for (let index = 0; index <= bays; index++) for (const side of SIDES) builder.box('concrete', -halfWidth + index * step, -6, side * (halfDepth + 4), 9, height - 12, 11, { tint: swatch.stone686 });
  for (let index = 0; index < bays; index++) for (const side of SIDES) {
    builder.box('warmGlow', -halfWidth + (index + 0.5) * step, 34, side * (halfDepth + 0.8), step * 0.46, height * 0.44, 1, { glow: chance(builder, 0.8) ? 1.5 : 0.25, cast: false });
    for (const posY of [0.25, 0.5, 0.75]) builder.box(
      'metalDark', -halfWidth + (index + 0.5) * step, 34 + height * 0.44 * posY, side * (halfDepth + 1.6),
      step * 0.48, 2, 1, { cast: false }
    );
  }
  for (const side of SIDES) builder.light(side * halfWidth * 0.5, 60, halfDepth + 40, WARM, 1.2, 1.6);
  for (let index = 0; index < bays; index += 2) builder.cyl('metalDark', -halfWidth + (index + 0.5) * step, height + 4, 0, 11, 18);
  for (const side of SIDES) {
    builder.box('metal', side * (halfWidth + 0.8), 0, 0, 2, 62, 66, { tint: swatch.steel510, cast: false });
    builder.box('hazard', side * (halfWidth + 2), 60, 0, 1.4, 5, 70, { cast: false });
    builder.lamp(side * (halfWidth + 4), 72, 0, 4, { color: COLD, intensity: 1.2 });
  }
  for (let index = 0; index < 3; index++) builder.add(
    'metal', builder.U.cyl8, 0, 14 + index * 13, -halfDepth - 14, 8, halfWidth * 1.9, 8,
    { rz: HALF_PI, tint: pick(builder, [swatch.stone764, swatch.steel663, swatch.orange592]) }
  );
}

/** A transformer: a ribbed tank with fans, three bushings, and the hum of its lamp. */
function transformer(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  builder.box('concreteDark', 0, -8, 0, halfWidth * 2 + 8, 12, halfDepth * 2 + 8);
  builder.box('metal', 0, 4, 0, halfWidth * 1.7, height * 0.6, halfDepth * 1.5, { tint: swatch.steel586 });
  for (let index = 0; index < 6; index++) for (const side of SIDES) builder.box(
    'metalDark', -halfWidth * 0.75 + index * halfWidth * 0.3, 6, side * halfDepth * 0.9, 3, height * 0.5, 7,
    { tint: swatch.steel512 }
  );
  builder.add('metal', builder.U.cyl8, 0, height * 0.82, -halfDepth * 0.5, 9, halfWidth * 1.4, 9, { rz: HALF_PI, tint: swatch.steel623 });
  for (const posX of [-0.55, 0, 0.55]) {
    builder.add('ceramic', builder.U.cone, posX * halfWidth, height * 0.86, halfDepth * 0.3, 8, height * 0.52, 8, { tint: swatch.brick516 });
    builder.spark(posX * halfWidth, height * 1.1, halfDepth * 0.3);
  }
  builder.add('allyGlow', builder.U.box, halfWidth * 0.87, height * 0.45, 0, 1, 4, 4, { cast: false });
}

/** A canopy over a platform: `len` long, a butterfly roof on one row of posts, tubes of light under it, the edge of the platform painted. */
function canopy(builder: Builder, { len: length }: DecorShape) {
  const len = length!;
  const posts = Math.round(len / 60), height = 72;
  for (let index = 0; index <= posts; index++) {
    const posX = -len / 2 + 10 + (index * (len - 20)) / posts;
    builder.beam('metalLight', posX, 0, 0, posX, height - 8, 0, 4);
    for (const side of SIDES) builder.beam('metalLight', posX, height - 20, 0, posX, height, side * 30, 2.4);
  }
  for (const side of SIDES) {
    builder.box('roofMetal', 0, height, side * 19, len, 2.4, 40, { rx: -side * 0.16, tint: swatch.mist505 });
    builder.box('coolGlow', 0, height - 3, side * 17, len * 0.92, 1.2, 1.6, { glow: 1.1, cast: false });
    builder.box('paint', 0, 0.4, side * 40, len + 60, 0.8, 3, { tint: swatch.gold825, cast: false });
  }
  for (const posX of [-0.33, 0.33]) {
    builder.light(posX * len + 16, height - 16, 26, COLD, 1, 1.3);
    builder.halo(posX * len, height - 5, 0, 40, COLD, 0.3);
  }
  builder.box('paint', 0, height - 26, 0, 44, 12, 2, { tint: swatch.sea499, cast: false });
  builder.box('paint', 0, height - 21, 0, 34, 2, 2.6, { tint: swatch.gray966, cast: false });
}

/** A mast of the overhead line with its arm over the track (toward +X), the wire to the next one `len` down the line. */
function catenary(builder: Builder, { len: length }: DecorShape) {
  const len = length!;
  const height = 96;
  builder.box('concreteDark', 0, -6, 0, 9, 10, 9);
  builder.beam('metalLight', 0, 0, 0, 0, height, 0, 4);
  builder.beam('metalLight', 0, height - 6, 0, 30, height - 6, 0, 2.2);
  builder.beam('metalLight', 0, height - 26, 0, 28, height - 8, 0, 1.6);
  builder.add('ceramic', builder.U.cyl8, 26, height - 14, 0, 3, 9, 3, { tint: swatch.brick516 });
  for (const side of SIDES) {
    builder.beam('metalDark', 26, height - 6, 0, 26, height - 15, (side * len) / 2, 0.7, { geo: builder.U.pole, cast: false });
    builder.beam('metalDark', 26, height - 19, 0, 26, height - 19, (side * len) / 2, 0.7, { geo: builder.U.pole, cast: false });
  }
}

/** The control building of the power complex toward +X: a windowed deck over a block of concrete, cable trunks, a mast, and generators whose fans turn (`rotors`: {at, fn}). */
export function controlBuilding(inputBuilder: Builder, radius: number, rotors: Rotor[], fan: (builder: Builder) => void) {
  const halfWidth = radius * 0.62, halfDepth = radius * 0.5, height = 40;
  inputBuilder.box('panel', 0, -8, 0, halfWidth * 2, height + 8, halfDepth * 2, { tint: swatch.gray733 });
  inputBuilder.box('concreteDark', 0, height, 0, halfWidth * 2 + 8, 4, halfDepth * 2 + 8);
  inputBuilder.box('panel', 0, height + 4, 0, halfWidth * 1.5, 26, halfDepth * 1.5, { tint: swatch.steel666 });
  inputBuilder.box('warmGlow', 0, height + 10, 0, halfWidth * 1.52, 12, halfDepth * 1.52, { glow: 1.5, cast: false });
  for (const posX of [-0.5, 0, 0.5]) inputBuilder.box('metalDark', posX * halfWidth * 1.2, height + 9, 0, 2.4, 14, halfDepth * 1.55, { cast: false });
  flatRoof(inputBuilder, halfWidth * 0.75, halfDepth * 0.75, height + 30, { units: 2, parapet: 3 });
  lattice(inputBuilder, 'metalLight', 7, 2, height + 30, height + 118, 5, 1.2);
  inputBuilder.blink(0, height + 121, 0, 5);
  door(inputBuilder, halfWidth, 0, HALF_PI, 1, 0, { w: 22, h: 26, surf: 'metal', tint: swatch.slate555 });
  inputBuilder.box('hazard', halfWidth + 1, 28, 0, 1.4, 4, 34, { cast: false });
  for (const side of SIDES) {
    const posZ = side * (halfDepth + 24);
    inputBuilder.cyl('metalDark', 0, 0, posZ, 21, 36);
    inputBuilder.add('allyGlow', inputBuilder.U.cyl, 0, 30, posZ, 44, 2.5, 44, { cast: false });
    inputBuilder.add('allyGlow', inputBuilder.U.cyl, 0, 12, posZ, 44, 1.5, 44, { cast: false });
    rotors.push({ at: inputBuilder.toWorld(0, 36.5, posZ), fn: fan });
    inputBuilder.beam('metal', -halfWidth, 20, side * halfDepth * 0.5, -halfWidth - 30, 0, side * halfDepth * 0.5, 9, { tint: swatch.steel663 });
    inputBuilder.lamp(halfWidth + 5, height - 6, side * halfDepth * 0.8, 4, { color: COLD, intensity: 1.2 });
  }
  inputBuilder.light(halfWidth + 40, 40, 0, WARM, 1.1, 1.4);
  inputBuilder.height = height + 80;
}

export const OUTSKIRTS = { coolingtower, transformer };
export const OUTSKIRTS_DECOR = { canopy, catenary, blaze };
