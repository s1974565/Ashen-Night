import * as swatch from '../../theme/materials.ts';
import type { RenderContext } from '../types.ts';
import type { Obstacle } from '../../sim/terrain.ts';
import type { Builder } from './builder.ts';
import type { ObstacleShape, DecorShape, InstanceModel } from './place.ts';
// The open-pit mine (sim/worldgen/pit.ts): the great mouth in its head wall with the shell of growth that shuts it (mouthseal.ts lets it fall), the
// bucket-wheel excavator that dug it all and the haul trucks. Worn out and left standing for years: rust under faded yellow, most lamps dead.
import { CANYON, PROPS } from '../../config/index.ts';
import { lerp } from '../../core/math.ts';
import { ashHeap } from './drifts.ts';
import { HALF_PI, chance, ladder, lattice, pane, pick, range, truss } from './parts.ts';

const mine = PROPS.mine, SIDES = [-1, 1], TAU = Math.PI * 2;
const YELLOW = swatch.amber657, FADED = swatch.sand588, SOOT = { tint: swatch.gray272 }, SMALL = { cast: false };

/** A lamp of the company's: dead, about to die (it flickers) or still burning. */
function oldLamp(builder: Builder, posX: number, posY: number, posZ: number, size: number, burning = 0.35) {
  const roll = builder.rand();
  if (roll < burning) builder.lamp(posX, posY, posZ, size, { haloScale: 7, intensity: 0.8, distance: 1.2 });
  else builder.add(
    roll < burning + 0.25 ? 'neon' : 'glass', builder.U.ball6, posX, posY, posZ, size, size * 0.7, size,
    { ...SMALL, tint: roll < burning + 0.25 ? swatch.amber854 : swatch.stone513, seed: roll < burning + 0.25 ? 0.1 : undefined }
  );
}

/**
 * The gate of the mine, its front toward +X: a concrete portal between buttresses, a tunnel on steel sets that goes down into the dark with rails on its
 * floor, a glow far inside, the head frame on top. The tunnel runs on behind the footprint, where worldgen leaves the ground cut out.
 */
export function greatMouth(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  const scaleFactor = height / mine.mouth.block;
  builder.scaled(scaleFactor, () => portal(builder, { W: halfWidth / scaleFactor, D: halfDepth / scaleFactor, H: height / scaleFactor }));
}

function portal(builder: Builder, { W: halfWidth, D: halfDepth, H: localHeight }: Pick<ObstacleShape, 'W' | 'D' | 'H'>) {
  const { half, height, deep } = mine.mouth, back = -halfWidth - deep, stone = { tint: swatch.stone612 };
  builder.add('soil', builder.U.plane, (halfWidth + back) / 2, 0.6, 0, halfWidth - back + 80, half * 2, 1, { rx: -HALF_PI, cast: false, tint: swatch.umber629 });
  for (const side of SIDES) {
    builder.box('concrete', 0, -8, side * (half + halfDepth) / 2, halfWidth * 2, localHeight * 0.86, halfDepth - half, stone);
    for (const [out, wide, up] of [[26, 46, 0.62], [48, 34, 0.38]]) builder.box('concreteDark', halfWidth + out / 2, -8, side * (half + 34), out, localHeight * up, wide, stone);
    builder.box('concrete', -8, localHeight * 0.86 - 8, side * (half + halfDepth) / 2, halfWidth * 1.5, localHeight * 0.1, (halfDepth - half) * 0.8, stone);
    builder.box('charred', (back - halfWidth) / 2, 0, side * (half + 4), halfWidth - back - halfWidth * 2 + 4, height, 8, SOOT); // tunnel walls
    builder.box('charred', 0, 0, side * (half - 1), halfWidth * 2 - 4, height, 3, { ...SOOT, cast: false });
  }
  builder.box('concrete', 0, height, 0, halfWidth * 2, localHeight - height - 14, half * 2 + 6, { ...stone, closed: true });
  builder.box('concreteDark', halfWidth + 5, height - 4, 0, 16, 26, half * 2 + 60, stone);
  builder.box('hazard', halfWidth + 14, height + 2, 0, 1.4, 9, half * 2 + 30, { ...SMALL, tint: swatch.sand691 });
  builder.box('concreteDark', 0, localHeight - 16, 0, halfWidth * 2 + 22, 16, halfDepth * 1.62, stone);
  builder.box('charred', back / 2 - halfWidth / 2, height, 0, -back - halfWidth + 6, 14, half * 2 + 10, { ...SOOT, closed: true });
  builder.add('charred', builder.U.plane, back, height / 2, 0, half * 2, height, 1, { ry: HALF_PI, tint: swatch.gray88, cast: false });
  // steel sets: every one a little darker than the one before it
  for (let posX = halfWidth - 8, index = 0; posX > back + 20; posX -= mine.mouth.sets, index++) {
    const tint = [swatch.white, swatch.stone736, swatch.clay553, swatch.clay386, swatch.clay275][Math.min(4, index)];
    for (const side of SIDES) builder.box('rust', posX, 0, side * (half - 9), 11, height - 8, 11, { tint, cast: index < 2 });
    builder.box('rust', posX, height - 16, 0, 12, 12, half * 2 - 8, { tint, cast: index < 2 });
    for (const side of SIDES) builder.beam('rust', posX, height - 60, side * (half - 14), posX, height - 14, side * (half - 62), 8, { tint, cast: false });
    if (index % 2) oldLamp(builder, posX, height - 24, (index % 4 - 2) * 40, 4, 0.2);
  }
  // what is down there: no more than a glow, low over the floor
  builder.add('fireGlow', builder.U.ball, back + 26, 6, 0, 30, 52, half * 1.5, { ...SMALL, glow: mine.mouth.glow, tint: swatch.flame752 });
  builder.light(-halfWidth, 40, 0, swatch.flame710, 1.1, 1.3, true);
  for (const posZ of [-40, 40]) {
    for (const side of SIDES) builder.beam('rust', back + 40, 1.6, posZ + side * 9, halfWidth + 210, 1.6, posZ + side * 9, 1.8, SMALL);
    for (let posX = back + 46; posX < halfWidth + 200; posX += 15) if (chance(builder, 0.86)) builder.box(
      'timber', posX, 0, posZ + range(builder, -2, 2), 4.5, 1.4, 27,
      { ...SMALL, ry: range(builder, -0.08, 0.08) }
    );
  }
  for (const [posZ, burn] of [[-half - 30, 1], [-half * 0.35, 0], [half * 0.35, 0.3], [half + 30, 0.6]]) oldLamp(builder, halfWidth + 20, height + 34, posZ, 6, burn);
  // head frame over the shaft behind it
  const top = localHeight + 150;
  lattice(builder, 'rust', 38, 16, localHeight - 10, top, 5, 2.2);
  for (const side of SIDES) {
    builder.add('metalDark', builder.U.torus, 0, top + 12, side * 11, 60, 60, 12);
    builder.beam('rust', -halfWidth * 0.9, localHeight - 8, side * 46, -6, top, side * 14, 6);
  }
  builder.box('corrugated', -halfWidth * 0.2, localHeight, halfDepth * 0.42, 74, 46, 92, { tint: swatch.umber534 });
  builder.add('roofMetal', builder.U.gable, -halfWidth * 0.2, localHeight + 55, halfDepth * 0.42, 80, 18, 98, { tint: swatch.umber464 });
  builder.blink(0, top + 44, 0, 4);
}

/** The growth across the mouth: ribs of flesh from floor to lintel with a skin between them that breathes light. In the mouth's own frame. */
export function sealModel(builder: Builder, halfWidth: number, height: number) {
  const scaleFactor = height / mine.mouth.block;
  builder.scaled(scaleFactor, () => seal(builder, halfWidth / scaleFactor));
}

function seal(builder: Builder, halfWidth: number) {
  const { half, height } = mine.mouth, posX = halfWidth - 2;
  const skins = 9, step = (half * 2) / skins;
  for (let index = 0; index < skins; index++) {
    const posZ = -half + step * (index + 0.5);
    builder.add('broodGlow', builder.U.ball6, posX + 4 - Math.abs(index - 4) * 2, height * range(builder, 0.4, 0.52), posZ, 22, height * range(builder, 1.02, 1.18), step * 1.45,
      { ...SMALL, tint: pick(builder, mine.seal.skins), glow: range(builder, ...mine.seal.glow) });
  }
  for (let index = 0; index <= skins + 3; index++) {
    const posZ = lerp(-half, half, index / (skins + 3)) + range(builder, -12, 12), lean = range(builder, -46, 46), thick = range(builder, 9, 20);
    builder.beam('sinew', posX + 12, -6, posZ, posX + range(builder, 16, 30), height * 0.52, posZ + lean * 0.5, thick, { geo: builder.U.pole, tint: mine.seal.flesh });
    builder.beam('sinew', posX + 22, height * 0.5, posZ + lean * 0.5, posX + 8, height + 12, posZ + lean, thick * 0.85, { geo: builder.U.pole, tint: mine.seal.flesh });
  }
  for (let index = 0; index < 9; index++) {
    const posY = height * range(builder, 0.12, 0.95), along = range(builder, -1, 0.2) * half, color = Math.min(half, along + range(builder, 0.5, 1.2) * half);
    builder.beam('sinew', posX + 24, posY, along, posX + 20, posY + range(builder, -40, 40), color, range(builder, 5, 10), { geo: builder.U.pole, tint: swatch.brick517, cast: false });
  }
  for (const side of SIDES) for (let index = 0; index < 3; index++) {
    builder.add('chitin', builder.U.cone, posX + 26, height * (0.2 + index * 0.32), side * (half - 6), 30, 110, 34, { rx: side * 1.15, tint: swatch.umber824 });
  }
}

/**
 * What one sees looking down the tunnel: sheets of darkness across it, one behind the other, for no haze and no evening gets in there, and between them the
 * light of whatever lies deeper, low over the floor and fading upward.
 */
export function mouthShade({ THREE, materials }: RenderContext, { x: posX, y: posY, rot, hw, height }: Obstacle & { shape: 'box' }, base: number) {
  const scaleFactor = height / mine.mouth.block, { half, height: high, deep, shade } = mine.mouth, pos: number[] = [], glow: number[] = [], idx: number[] = [], back = hw + deep * scaleFactor;
  const sheet = (progress: number, light: number) => {
    const along = hw - progress * (hw + back - 8), count = pos.length / 3;
    pos.push(along, -10, -half * scaleFactor, along, -10, half * scaleFactor, along, high * scaleFactor, half * scaleFactor, along, high * scaleFactor, -half * scaleFactor);
    glow.push(-1, 0, light, 1, 0, light, 1, 1, light, -1, 1, light);
    idx.push(...[0, 1, 2, 0, 2, 3].map((across) => across + count));
  };
  shade.lights.forEach((light) => sheet(...light)); // from the back
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 3));
  geometry.setIndex(idx);
  const mesh = new THREE.Mesh(geometry, materials.keep('mouthShade', () => new THREE.ShaderMaterial({
    uniforms: { uDark: { value: new THREE.Color(shade.color) }, uLight: { value: new THREE.Color(shade.light) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true,
    vertexShader: 'attribute vec3 aGlow; varying vec3 vGlow; void main() { vGlow = aGlow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uDark, uLight; varying vec3 vGlow;
      void main() {
        float d = length(vec2(vGlow.x * 0.8, vGlow.y * 1.25)), a = ${shade.alpha.toFixed(2)};
        gl_FragColor = vec4(uDark * a + uLight * vGlow.z * exp(-d * d * 3.2), a);
      }`,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  })));
  mesh.position.set(posX, base, posY);
  mesh.rotation.y = -rot;
  mesh.renderOrder = -2;
  mesh.name = 'props:mouthshade';
  return mesh;
}

/** Bucket-wheel excavator, wheel toward +X: crawlers, a turning deck with its house, the wheel boom and the counterweight on cables from a mast. */
export function excavator(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  const scaleFactor = halfWidth / mine.digger.W;
  builder.scaled(scaleFactor, () => digger(builder, { W: mine.digger.W, D: halfDepth / scaleFactor, H: height / scaleFactor }));
}

function digger(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: Pick<ObstacleShape, 'W' | 'D' | 'H'>) {
  const deck = 74, mast = height, tip = [halfWidth - 78, 118], tail = [-halfWidth + 60, 168], yellowTint = { tint: YELLOW }, fadedTint = { tint: FADED };
  for (const side of SIDES) for (const posX of [-72, 74]) {
    builder.box('metalDark', posX, 2, side * (halfDepth - 26), 120, 26, 40, { tint: swatch.stone643 });
    for (const entry of SIDES) builder.add('metalDark', builder.U.cyl, posX + entry * 60, 15, side * (halfDepth - 26), 26, 40, 26, { rx: HALF_PI, tint: swatch.clay590 });
    builder.box('rubber', posX, 27, side * (halfDepth - 26), 122, 3, 44, { ...SMALL, tint: swatch.clay480 });
  }
  builder.box('rust', 0, 28, 0, 210, 20, halfDepth * 1.5);
  builder.cyl('rust', 0, 48, 0, 62, 24, { tint: swatch.umber699 });
  builder.box('paint', -16, deck, 0, 210, 18, halfDepth * 1.15, yellowTint);
  builder.box('corrugated', -52, deck + 18, 0, 120, 52, halfDepth * 0.92, fadedTint);
  builder.add('roofMetal', builder.U.gable, -52, deck + 78, 0, 126, 16, halfDepth * 0.96, { tint: swatch.umber495 });
  builder.box('paint', 74, deck + 20, halfDepth * 0.4, 38, 40, 34, yellowTint);
  for (const [px, pz, ry, nx, nz] of [[93, halfDepth * 0.4, HALF_PI, 1, 0], [74, halfDepth * 0.4 + 17, 0, 0, 1]]) pane(builder, px, deck + 34, pz, 26, 18, ry, nx, nz, { frameTint: swatch.sand477 });
  // the wheel boom, long since sunk to the ground, and the wheel
  for (const side of SIDES) {
    truss(builder, 'rust', 40, deck + 50, side * 21, tip[0], tip[1] + 14, side * 13, 32, 11, 3);
    truss(builder, 'rust', -40, deck + 62, side * 25, tail[0], tail[1], side * 20, 26, 9, 2.8);
    builder.beam('metalDark', 12, mast, side * 8, tip[0] - 26, tip[1] + 18, side * 12, 2.2);
    builder.beam('metalDark', 12, mast, side * 8, tail[0] + 10, tail[1] + 4, side * 18, 2.2);
    builder.beam('paint', 34, deck + 18, side * 40, 12, mast, side * 9, 9, yellowTint);
    builder.beam('paint', -78, deck + 60, side * 40, 12, mast, side * 9, 8, yellowTint);
  }
  for (let index = 1; index < 5; index++) builder.beam(
    'rust', lerp(34, 12, index / 5), lerp(deck + 18, mast, index / 5), -lerp(40, 9, index / 5),
    lerp(34, 12, index / 5), lerp(deck + 18, mast, index / 5), lerp(40, 9, index / 5), 4
  );
  builder.beam('rubber', 40, deck + 40, 0, tip[0] - 20, tip[1] + 4, 0, 20, { depth: 3, cast: false });
  builder.box('concrete', tail[0] + 4, tail[1] - 44, 0, 74, 46, 66, { tint: swatch.stone594 });
  const radius = mine.wheel.r, [wx, wy] = [tip[0] + 14, radius - 14];
  builder.add('rust', builder.U.torus, wx, wy, 0, radius * 2, radius * 2, 60);
  builder.add('metalDark', builder.U.cyl, wx, wy, 0, 34, 52, 34, { rx: HALF_PI });
  for (let index = 0; index < mine.wheel.buckets; index++) {
    const angle = (index / mine.wheel.buckets) * TAU + 0.1, cosine = Math.cos(angle), sine = Math.sin(angle);
    if (index % 2) builder.beam('rust', wx, wy, 0, wx + cosine * radius * 0.8, wy + sine * radius * 0.8, 0, 8);
    builder.box('metalDark', wx + cosine * (radius + 6), wy + sine * (radius + 6) - 11, 0, 30, 22, 34, { rz: angle, tint: swatch.umber694, closed: true });
  }
  // the belt that threw the spoil aside
  for (const side of SIDES) truss(builder, 'rust', -30, deck + 34, -halfDepth * 0.5 + side * 9, -150, deck + 60, -halfDepth * 2.3 + side * 9, 16, 7, 2.2);
  builder.beam('rubber', -30, deck + 36, -halfDepth * 0.5, -150, deck + 62, -halfDepth * 2.3, 16, { depth: 3 });
  ladder(builder, 26, halfDepth * 0.5, 0, deck + 18, { w: 5 });
  for (const [posX, posY, posZ] of [
    [90, deck + 64, halfDepth * 0.4], [tip[0] - 30, tip[1] + 24, 14], [tail[0], tail[1] + 8, 0],
    [-110, deck + 74, 30]
  ]) oldLamp(builder, posX, posY, posZ, 5, 0.4);
  builder.blink(12, mast + 6, 0, 4);
}

// ---------- decor ----------

const model = (name: string, lod: string, make: (builder: Builder, low: boolean) => void, options: Partial<InstanceModel<DecorShape>> = {}) => ({
  name, lod, cast: true, variant: (decor: DecorShape) => `v${Math.floor(decor.rnd.next() * 3)}`,
  model: (builder: Builder) => make(builder, false), low: (builder: Builder) => make(builder, true), ...options
});

/** A mast with a bank of floodlights that looks down along +X; most of them are dead, a few flicker. */
export const floodmast = {
  ...model('floodmast', 'tree', (builder, low) => {
    const { height } = mine.mast;
    builder.box('concreteDark', 0, -6, 0, 26, 14, 26, { tint: swatch.umber643 });
    if (low) builder.cyl('rust', 0, 0, 0, 4, height);
    else lattice(builder, 'rust', 9, 5, 6, height, 6, 1.4);
    builder.box('metalDark', 4, height - 2, 0, 6, 5, 62, { tint: swatch.umber589 });
    builder.box('metalDark', 4, height + 15, 0, 6, 5, 62, { tint: swatch.umber589 });
    for (const posY of [2, 19]) for (let index = 0; index < 4; index++) builder.box(
      'metalDark', 11, height + posY - 4, -23 + index * 15.3, 9, 11, 11,
      { rz: -0.4, closed: true, cast: false, tint: swatch.clay479 }
    );
  }),
  extras(builder: Builder, decor: DecorShape) {
    const { height, burning, color } = mine.mast, roll = decor.rnd.next();
    if (roll > burning) return;
    const localHeight = height * decor.s, dying = roll > burning * 0.6;
    for (let index = 0; index < 4; index++) {
      if (decor.rnd.next() < 0.4) continue;
      const posY = localHeight + (2 + 17 * (index % 2)) * decor.s, posZ = (-23 + index * 15.3) * decor.s;
      builder.add(dying ? 'neon' : 'lamp', builder.U.box, 16 * decor.s, posY, posZ, 2, 9 * decor.s, 9 * decor.s, { rz: -0.4, cast: false, tint: color, ...(dying && { seed: 0.1 }) });
      if (!dying) builder.halo(18 * decor.s, posY, posZ, 46, color, 0.5);
    }
    if (dying) return;
    builder.light(120, localHeight * 0.5, 0, color, 1.3, 1.6);
    builder.coneTo(18, localHeight, 0, 210, 0, 0, 120);
  },
};

/** What has grown over something left behind: strands thrown across it, plates on its back, sacs that glow under them. About as large as a haul truck. */
export const shroud = model('shroud', 'vehicle', (builder, low) => {
  const localShroud = mine.shroud, count = low ? 5 : 9;
  for (let index = 0; index < count; index++) {
    const posX = range(builder, -46, 46), top = range(builder, 44, 62), lean = range(builder, -20, 20), thickness = range(builder, 5, 10);
    for (const side of SIDES) {
      const foot = range(builder, 34, 56);
      builder.beam('sinew', posX, -4, side * foot, posX + lean * 0.5, top * 0.62, side * 29, thickness, { geo: builder.U.pole, tint: pick(builder, localShroud.flesh) });
      builder.beam('sinew', posX + lean * 0.5, top * 0.6, side * 29, posX + lean, top, 0, thickness * 0.8, { geo: builder.U.pole, tint: pick(builder, localShroud.flesh), cast: false });
    }
  }
  for (let index = 0; index < (low ? 3 : 6); index++) {
    const width = range(builder, 26, 46);
    builder.add(
      'chitin', builder.U.dome, range(builder, -40, 40), range(builder, 38, 50), range(builder, -16, 16), width,
      range(builder, 14, 26), width * 0.8,
      { rx: range(builder, -0.3, 0.3), ry: range(builder, 0, TAU), rz: range(builder, -0.3, 0.3), tint: pick(builder, localShroud.plates) }
    );
  }
  for (let index = 0; index < (low ? 2 : 5); index++) {
    const width = range(builder, 9, 17), side = pick(builder, SIDES);
    builder.add(
      'broodGlow', builder.U.ball6, range(builder, -44, 44), range(builder, 14, 46),
      side * range(builder, 26, 32), width, width * 1.3, width,
      { cast: false, glow: localShroud.glow, tint: localShroud.sac }
    );
  }
  builder.add('resin', pick(builder, builder.U.blobs), 0, 0, 0, 130, 5, 104, { cast: false });
});

/** A trunk of strands that has crept up something 260 high and leans on it, its back to +X: over the benches, round silos and legs of steel. */
export const vine = model('vine', 'tree', (builder, low) => {
  const localShroud = mine.shroud, count = low ? 4 : 7;
  for (let index = 0; index < count; index++) {
    let posX = range(builder, -60, -20), posY = -10, posZ = range(builder, -60, 60), thickness = range(builder, 13, 24);
    const steps = low ? 3 : 5, rise = 250 * range(builder, 0.6, 1) / steps;
    for (let column = 0; column < steps; column++) {
      const nx = posX + range(builder, 10, 34), ny = posY + rise, nz = posZ * 0.8 + range(builder, -26, 26);
      builder.beam('sinew', posX, posY, posZ, nx, ny, nz, thickness, { geo: builder.U.pole, tint: pick(builder, localShroud.flesh), cast: column < 2 });
      if (!low && column === 1 + (index % 3)) builder.add(
        'broodGlow', builder.U.ball6, nx - 8, ny, nz, thickness * 1.5, thickness * 2.1, thickness * 1.5,
        { cast: false, glow: localShroud.glow, tint: localShroud.sac }
      );
      [posX, posY, posZ, thickness] = [nx, ny, nz, thickness * 0.8];
    }
  }
  for (let index = 0; index < (low ? 2 : 4); index++) {
    const width = range(builder, 50, 90);
    builder.add(
      'chitin', builder.U.dome, range(builder, -40, 10), range(builder, -4, 60), range(builder, -60, 60), width,
      width * 0.5, width * 0.8, { ry: range(builder, 0, TAU), rz: -0.5, tint: pick(builder, localShroud.plates) }
    );
  }
  builder.add('resin', pick(builder, builder.U.blobs), -40, 0, 0, 170, 6, 150, { cast: false });
});

/** The cliff closes the passage. The concrete lining runs back into the hillside. */
export function gallery(builder: Builder, { H: height, style }: ObstacleShape) {
  const road = style === 'roadTunnel', spring = 38, radius = 66, segments = 8, angle = Math.PI / segments;
  const scale = height / CANYON.galleries.height;
  const lining = road ? 'concrete' : 'metalDark';
  builder.scaled(scale, () => {
    const ground = (along: number, across: number) => {
      const [x, base, z] = builder.toWorld(along, 0, across);
      return (builder.ctx.heightAt(x, z) - base) / scale;
    };
    builder.box('charred', -14, -48, 0, 28, spring + 48, 122, SOOT);
    builder.add('charred', builder.U.cyl, -15, spring, 0, 122, 30, 122, { rz: -HALF_PI, ...SOOT });
    for (let index = 0; index < segments; index++) {
      const turn = (index + 0.5) * angle - HALF_PI;
      const lift = Math.cos(turn) * radius, offset = Math.sin(turn) * radius;
      builder.add(lining, builder.U.box, -38, spring + lift, offset, 96, 17, 29, { rx: turn });
      builder.add('rust', builder.U.box, 11, spring + lift, offset, 4, 9, 27, { rx: turn });
      builder.add('metalDark', builder.U.box, 1, spring + lift * 0.79, offset * 0.79, 3, 5, 22, { rx: turn });
    }
    for (const side of SIDES) {
      builder.box(lining, -38, -50, side * radius, 96, spring + 50, 18);
      builder.box('concreteDark', -16, -48, side * 75, 66, 80, 30);
      builder.box('hazard', 17, 17, side * 75, 1, 11, 25, { tint: swatch.sand691 });
      builder.beam('rust', 9, -24, side * 55, 8, 59, side * 55, 5);
      const offset = side * (road ? 59 : 15);
      for (let along = 26; along < 164; along += 22) {
        if (along > 70 && chance(builder, 0.33)) continue;
        const start = ground(along, offset), end = ground(along + 22, offset);
        if (Math.abs(start - end) > 13) continue;
        builder.beam(road ? 'concreteDark' : 'rust', along, start - 1, offset, along + 22, end - 1, offset, road ? 8 : 4);
      }
    }
    if (road) {
      builder.box('corrugated', 2, -16, 0, 3, 57, 113, { rx: -0.06, tint: swatch.stone513 });
      builder.beam('hazard', 6, 38, -56, 6, 31, 56, 6);
    } else {
      builder.beam('timber', 8, 55, -55, 8, 59, 55, 7);
      builder.beam('timber', 8, 52, -55, 9, 2, 41, 6);
    }
    for (let index = -4; index <= 4; index++) {
      const across = index * 19, along = range(builder, 7, 20);
      const base = Math.min(ground(along, across), ground(along + 13, across));
      const height = range(builder, 36, 66) + (index < -1 ? 30 : 0);
      builder.add('rock', pick(builder, builder.rocks), along, base + height * 0.22, across, 47, height, 52,
        { ry: range(builder, -0.5, 0.5), tint: swatch.gray648 });
    }
    ashHeap(builder, 31, ground(31, 21) - 3, 21, 67, 22);
  });
}

export const MINE_DECOR = { floodmast, shroud, vine };

/** Haul truck: a cab beside the engine, a great dump body, wheels as high as a man. Modelled at 92 x 52 x 50. */
export function haulTruck(builder: Builder, low?: boolean) {
  builder.box('metalDark', 0, 12, 0, 84, 8, 26);
  builder.box('paint', 30, 14, 0, 26, 16, 44, { paint: true });
  builder.box('paint', 33, 30, 11, 18, 14, 18, { paint: true });
  if (!low) {
    builder.add('glass', builder.U.plane, 42.6, 37, 11, 15, 8, 1, { ry: HALF_PI, rough: 0.1, metal: 0.4, cast: false });
    builder.box('metalDark', 43.4, 13, 0, 1.6, 12, 30, SMALL);
    for (const side of SIDES) builder.box('paint', 44, 26, side * 19, 2, 1.4, 6, { paint: true, cast: false });
  }
  builder.beam('paint', -44, 26, 0, 20, 30, 0, 9, { depth: 46, paint: true });
  for (const side of SIDES) builder.beam('paint', -42, 34, side * 22.5, 16, 40, side * 22.5, 18, { depth: 3, paint: true });
  builder.beam('paint', 15, 30, 0, 21, 50, 0, 3, { depth: 47, paint: true });
  builder.beam('paint', 20, 49, 0, 44, 51, 0, 3, { depth: 44, paint: true });
  for (const [posX, zs] of [[27, [21]], [-24, [16, 23]]] as const) for (const side of SIDES) for (const posZ of zs) {
    builder.add('rubber', builder.U.cyl, posX, 12, side * posZ, 25, 9, 25, { rx: HALF_PI });
    if (!low) builder.add('metalDark', builder.U.cyl8, posX, 12, side * (posZ + 4.8), 12, 1, 12, { rx: HALF_PI, cast: false });
  }
}
