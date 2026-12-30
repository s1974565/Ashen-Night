import type * as Three from 'three';
import type { Builder } from './builder.ts';
import type { ObstacleShape } from './place.ts';
// The stump of a pillar that held up the swarm's roof (sim/worldgen/pillars.ts): rock and flesh grown together, wide at the foot, broken off with a ragged top; some of them round a mast of the old mine.
import { PROPS } from '../../config/index.ts';
import { fbm } from '../../core/noise.ts';
import { waist } from '../../core/world/roof.ts';
import { pick, range } from './parts.ts';

const { pillar: REF, tones: TONES } = PROPS.hive, TAU = Math.PI * 2, VARIANTS = 3;

/** 1 high, its foot 1 in radius: folds run up it, the top is torn; its faces keep their edges. */
function stumpGeometry(THREE: typeof Three, seed: number, rings: number, sides: number) {
  const point = (progress: number, step: number) => {
    const angle = (step / sides) * TAU, cosine = Math.cos(angle), sine = Math.sin(angle), fold = 1 + 0.5 * (fbm(cosine * 1.5 + seed * 7, sine * 1.5 + progress * 1.6, 91, 3) - 0.5) * 2 + 0.13 * Math.sin(angle * 4 + seed * 3 + progress * 5) + 0.06 * Math.sin(angle * 9 - progress * 7), lean = 0.22 * progress * progress;
    const torn = progress === 1 ? 0.75 * (fbm(cosine * 1.9 + seed, sine * 1.9, 93, 2) - 0.5) * 2 - 0.1 : 0, radius = waist(progress) * fold;
    return [cosine * radius + Math.cos(seed * 2.1) * lean, progress + torn * (REF.W / REF.H) * 2, sine * radius + Math.sin(seed * 2.1) * lean];
  };
  const pos: number[] = [], quad = (cornerA: number[], cornerB: number[], cornerC: number[], cornerD: number[]) => pos.push(...cornerA, ...cornerC, ...cornerB, ...cornerB, ...cornerC, ...cornerD);
  for (let column = 0; column < rings; column++) for (let row = 0; row < sides; row++) quad(
    point(column / rings, row), point(column / rings, row + 1), point((column + 1) / rings, row),
    point((column + 1) / rings, row + 1)
  );
  const hollow = [0.06, 0.93, -0.04]; // the break: sunk in the middle
  for (let row = 0; row < sides; row++) pos.push(...point(1, row), ...hollow, ...point(1, row + 1));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function model(builder: Builder, variant: string, low: boolean) {
  const steel = variant.startsWith('steel'), seed = Number(variant.at(-1)) + (steel ? 5 : 1), { W: halfWidth, H: height } = REF;
  builder.add(
    'rock',
    builder.template(`pillar:${seed}${low ? 'L' : ''}`, (THREE) => stumpGeometry(THREE, seed, low ? 4 : 11, low ? 9 : 19)),
    0, -6, 0, halfWidth, height + 6, halfWidth, { tint: REF.rock[seed % REF.rock.length] }
  );
  for (let index = 0; index < (low ? 2 : 6); index++) { // roots that climb it out of the ground, thinner the higher
    const angle = (index / 6) * TAU + range(builder, -0.3, 0.3), turn = range(builder, -0.5, 0.5), up = range(builder, 0.35, 0.9), at = (progress: number): [number, number, number] => { const radius = halfWidth * (waist(progress * up) * 1.02 + 0.7 * (1 - progress) ** 4), turnAngle = angle + turn * progress; return [Math.cos(turnAngle) * radius, height * up * progress - 8 * (1 - progress), Math.sin(turnAngle) * radius]; };
    for (let column = 0; column < 4; column++) builder.beam(
      'chitin', ...at(column / 4), ...at((column + 1.1) / 4), halfWidth * 0.2 * (1 - column * 0.19),
      { geo: builder.U.cyl8, tint: pick(builder, TONES) }
    );
  }
  for (let index = 0; index < (low ? 2 : 6); index++) { // what still glows in its cracks
    const progress = range(builder, 0.12, 0.8), angle = range(builder, 0, TAU), radius = halfWidth * waist(progress) * 0.96, size = range(builder, 5, 9);
    builder.add('hiveGlow', builder.U.ball6, Math.cos(angle) * radius, height * progress, Math.sin(angle) * radius, size, size * 3.2, size, { cast: false, paint: true });
  }
  if (!steel) return;
  for (const [posX, posZ] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) builder.box('rust', posX * halfWidth * 0.3, 0, posZ * halfWidth * 0.3, 5, height * range(builder, 1.08, 1.3), 5, {});
  for (let column = 0; column < (low ? 1 : 3); column++) for (const side of [-1, 1]) { builder.box(
    'rust', 0, height * (0.92 + column * 0.1), side * halfWidth * 0.3, halfWidth * 0.62, 3, 3, { rz: 0.4 * side }
  ); builder.box('rust', side * halfWidth * 0.3, height * (0.96 + column * 0.1), 0, 3, 3, halfWidth * 0.62, {}); }
}

export const pillar = {
  name: 'pillar', lod: 'tree', ref: () => REF, spin: true, variant: (shape: ObstacleShape) => `${shape.style ?? 'grown'}${Math.floor(shape.rnd.next() * VARIANTS)}`,
  model: (builder: Builder, variant: string) => model(builder, variant, builder.ctx.quality?.name === 'low'), low: (builder: Builder, variant: string) => model(builder, variant, true),
};
