import type { Rng } from '../../core/rng.ts';
// Pictures of a few puffs of cloud, worked out once: a small volume of rounded heads eaten by noise, how much light reaches every point of it from each of its six sides, and what of that one sees from the front.
import { RENDER } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { createRng } from '../../core/rng.ts';

const bake = RENDER.sky.deck.puffs.bake, sceneSize = bake.size, depth = bake.depth, ACROSS = 2;
/** Shapes in the pictures, ACROSS × ACROSS of them. */
export const PUFF_SHAPES = ACROSS * ACROSS;

/** A cube of random numbers that repeats, and its value between them at (x, y, z) in cells. */
function noiseCube(rng: Rng, count = 32) {
  const values = Float32Array.from({ length: count ** 3 }, rng.next), mask = count - 1;
  return (posX: number, posY: number, posZ: number) => {
    const index = Math.floor(posX), step = Math.floor(posY), offset = Math.floor(posZ);
    let weightX = posX - index, weightY = posY - step, weightZ = posZ - offset;
    weightX *= weightX * (3 - 2 * weightX); weightY *= weightY * (3 - 2 * weightY); weightZ *= weightZ * (3 - 2 * weightZ);
    const x0 = index & mask, x1 = (index + 1) & mask, y0 = (step & mask) * count, y1 = ((step + 1) & mask) * count, z0 = (offset & mask) * count * count, z1 = ((offset + 1) & mask) * count * count;
    const low = (values[x0 + y0 + z0] * (1 - weightX) + values[x1 + y0 + z0] * weightX) * (1 - weightY) + (values[x0 + y1 + z0] * (1 - weightX) + values[x1 + y1 + z0] * weightX) * weightY;
    const high = (values[x0 + y0 + z1] * (1 - weightX) + values[x1 + y0 + z1] * weightX) * (1 - weightY) + (values[x0 + y1 + z1] * (1 - weightX) + values[x1 + y1 + z1] * weightX) * weightY;
    return low * (1 - weightZ) + high * weightZ;
  };
}

/** How thick the puff is in every cell of N × N × D, 0..1. */
function volume(rng: Rng, noise: ReturnType<typeof noiseCube>) {
  const heads = Array.from({ length: bake.heads }, () => {
    const angle = rng.range(-Math.PI, Math.PI), up = rng.range(-1, 1), localDepth = bake.spread * rng.next() ** 0.5, flat = Math.sqrt(1 - up * up);
    return [Math.cos(angle) * flat * localDepth, Math.sin(angle) * flat * localDepth, up * localDepth, rng.range(...bake.radius)];
  });
  const density = new Float32Array(sceneSize * sceneSize * depth), far = rng.range(0, 30);
  for (let column = 0, offset = 0; column < depth; column++) for (let row = 0; row < sceneSize; row++) for (let index = 0; index < sceneSize; index++, offset++) {
    const posX = ((index + 0.5) / sceneSize) * 2 - 1, posY = ((row + 0.5) / sceneSize) * 2 - 1, posZ = ((column + 0.5) / depth) * 2 - 1;
    if (posX * posX + posY * posY + posZ * posZ > 1) continue;
    let most = 0;
    for (const [hx, hy, hz, radius] of heads) most = Math.max(most, 1 - ((posX - hx) ** 2 + (posY - hy) ** 2 + (posZ - hz) ** 2) / (radius * radius));
    if (most <= 0) continue;
    const eaten = noise(posX * 4 + far, posY * 4, posZ * 4) * 0.5 + noise(posX * 9, posY * 9 + far, posZ * 9) * 0.3 + noise(posX * 19, posY * 19, posZ * 19 + far) * 0.2;
    density[offset] = clamp((most - eaten * bake.eaten) * bake.hard, 0, 1);
  }
  return density;
}

/** Light that comes to every cell along one axis (step between cells, count of them, whether from its far end), some of it straight, some round about. */
function lightAlong(across: Float32Array, starts: number[], step: number, count: number, back: boolean, cell: number) {
  const out = new Float32Array(across.length);
  for (const side of starts) for (let index = 0, deep = 0, offset = back ? side + step * (count - 1) : side; index < count; index++, offset += back ? -step : step) {
    deep += across[offset] * cell;
    out[offset] = 0.6 * Math.exp(-deep * bake.dense) + 0.4 * Math.exp(-deep * bake.dense * 0.22);
  }
  return out;
}

/** Step generator of two pictures { sides, others, size } of RGBA bytes: light from the right, from above and from the front, and how much of it hides what is behind; light from the left, from below and from behind. */
export function* puffPictures() {
  const rng = createRng(bake.seed), noise = noiseCube(rng), size = sceneSize * ACROSS, sides = new Uint8Array(size * size * 4), others = new Uint8Array(size * size * 4);
  const columns = Array.from(
    { length: sceneSize * depth },
    (_, index) => (index % sceneSize) + Math.floor(index / sceneSize) * sceneSize * sceneSize
  ), rows = Array.from({ length: sceneSize * depth }, (_, index) => index * sceneSize), depths = Array.from({ length: sceneSize * sceneSize }, (_, index) => index);
  for (let shape = 0; shape < PUFF_SHAPES; shape++) {
    yield;
    const density = volume(rng, noise);
    yield;
    const light = ([
      [rows, 1, sceneSize, true], [columns, sceneSize, sceneSize, true],
      [depths, sceneSize * sceneSize, depth, true], [rows, 1, sceneSize, false],
      [columns, sceneSize, sceneSize, false], [depths, sceneSize * sceneSize, depth, false]
    ] as const).map(([starts, step, count, back]) => lightAlong(density, starts, step, count, back, 2 / count));
    const x0 = (shape % ACROSS) * sceneSize, y0 = Math.floor(shape / ACROSS) * sceneSize;
    for (let pixel = 0; pixel < sceneSize * sceneSize; pixel++) {
      const sum = [0, 0, 0, 0, 0, 0];
      let through = 1;
      for (let offset = depth - 1; offset >= 0 && through > 0.004; offset--) {
        const localOffset = pixel + offset * sceneSize * sceneSize, here = through * (1 - Math.exp(-density[localOffset] * bake.solid * (2 / depth)));
        for (let step = 0; step < 6; step++) sum[step] += light[step][localOffset] * here;
        through -= here;
      }
      const opacity = 1 - through, to = (x0 + (pixel % sceneSize) + (y0 + Math.floor(pixel / sceneSize)) * size) * 4;
      for (let step = 0; step < 3; step++) {
        sides[to + step] = 255 * (opacity > 0.002 ? sum[step] / opacity : 0.8);
        others[to + step] = 255 * (opacity > 0.002 ? sum[step + 3] / opacity : 0.8);
      }
      sides[to + 3] = 255 * opacity;
      others[to + 3] = 255;
    }
  }
  return { sides, others, size };
}
