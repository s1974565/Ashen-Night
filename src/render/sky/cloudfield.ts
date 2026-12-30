import type { Vector } from '../../core/curve.ts';
import type { Rng } from '../../core/rng.ts';
// Where the clouds of the drop stand and what they are made of: scattered heaps and banks of soft puffs, with how much of the sun reaches each puff through the rest of its cloud.
// Numbers only; sky/cloudpuffs.ts draws them.
import { RENDER } from '../../config/index.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { createRng } from '../../core/rng.ts';
import { PUFF_SHAPES } from './cloudbake.ts';

const field = RENDER.sky.deck.field, { heap } = field, { fade: FADE } = RENDER.sky.deck.puffs;

/** Numbers of each puff in what cloudField() gives. */
export const PUFF = 8;

/** The puffs of one cloud around its middle, x along it: [x, y (over its flat bottom), z, radius]. size: half its length, coarse: fewer and larger ones. */
function heapOf(rng: Rng, size: number, coarse: boolean) {
  const deep = size * rng.range(...heap.deep), tall = size * rng.range(...heap.tall), lobes = Array.from(
    { length: rng.int(...heap.lobes) },
    () => ({ x: rng.range(-0.7, 0.7), z: rng.range(-0.6, 0.6), up: rng.range(0.35, 1) })
  );
  const count = Math.round(rng.range(...heap.puffs) * clamp(size / field.size[1], 0.4, 1) * (coarse ? 0.55 : 1)), puffs = [];
  for (let index = 0; index < count; index++) {
    const lobe = rng.pick(lobes), angle = rng.range(-Math.PI, Math.PI), distance = Math.sqrt(rng.next()), posX = clamp(lobe.x + Math.cos(angle) * distance * 0.5, -1, 1), posZ = clamp(lobe.z + Math.sin(angle) * distance * 0.55, -1, 1);
    const edge = Math.min(1, Math.hypot(posX, posZ)), top = tall * lobe.up * (1 - distance * distance) * (1 - edge * edge * 0.8), posY = top * rng.next() ** 0.6;
    puffs.push([posX * size, posY, posZ * deep, size * lerp(...heap.radius, edge * 0.55 + (posY / tall) * 0.45) * rng.range(0.8, 1.2) * (coarse ? 1.3 : 1)]);
  }
  return puffs;
}

/** Share of the sun that reaches each puff through those that stand between. */
function shade(puffs: number[][], sun: Vector) {
  return puffs.map(([posX, posY, posZ]) => {
    let through = 0;
    for (const [ox, oy, oz, radius] of puffs) {
      const dx = ox - posX, dy = oy - posY, dz = oz - posZ, along = dx * sun.x + dy * sun.y + dz * sun.z;
      if (along <= 0) continue;
      const off2 = dx * dx + dy * dy + dz * dz - along * along;
      through += Math.exp(-off2 / (radius * radius * 0.6)) * Math.min(1, along / radius);
    }
    return Math.exp(-through * field.dense);
  });
}

/**
 * A cloud after the wind has blown `gone` units along its unit way [wx, wz]: {by: how far along that it stands from where it stood, shown: 0..1 of it}. Whole clouds that leave the field on one side come back
 * in on the other, straight across from there, so that there are as many over the battlefield after an hour as at first; toward the end of their reach they fade.
 */
export function carried({ x: posX, z: posZ }: { x: number; z: number }, [wx, wz]: readonly number[], gone: number) {
  const along = posX * wx + posZ * wz, beside = posZ * wx - posX * wz, half = Math.sqrt(field.reach ** 2 - beside ** 2), now = ((along + gone + half) % (half * 2)) - half;
  return { by: now - along, shown: 1 - smoothstep(...FADE, Math.hypot(now, beside)) };
}

/**
 * The clouds of a drop, around the place where it crosses their height. puffs: Float32Array of [x, y, z, radius, sun 0..1, height in its cloud 0..1, turn, shape 0..3] each; clouds: [{x, z (its middle), size, end (its puffs
 * are those up to this number)}].
 * cover: share of the sky below that they take; sun: toward the key light; ahead: unit [x, z] the drop looks along; closed: they are a cover, so that one stands right in the way of the drop; else it falls through what happens to be there.
 */
export function cloudField(seed: number, cover: number, sun: Vector, [ax, az]: readonly number[], closed: boolean) {
  const rng = createRng(seed), out: number[] = [], clouds: { x: number; z: number; size: number; end: number }[] = [];
  const put = (posX: number, posY: number, posZ: number, size: number, coarse: boolean) => {
    const angle = rng.range(-0.5, 0.5) + field.wind, cosine = Math.cos(angle), sine = Math.sin(angle), puffs = heapOf(rng, size, coarse).map(([along, across, width, radius]) => [along * cosine - width * sine, across, along * sine + width * cosine, radius]);
    const light = shade(puffs, sun), high = Math.max(...puffs.map((point) => point[1] + point[3]));
    puffs.forEach(([along, across, width, radius], index) => out.push(
      posX + along, posY + across, posZ + width, radius, light[index],
      clamp((across + radius * 0.4) / high, 0, 1), rng.range(-Math.PI, Math.PI), rng.int(0, PUFF_SHAPES - 1)
    ));
    clouds.push({ x: posX, z: posZ, size, end: out.length / PUFF });
  };
  // between the ship and the field, seen from the path: [ahead, beside, over the middle height, size]
  for (const [ahead, beside, up, size] of closed ? [field.through, ...field.path] : field.path) put(ax * ahead - az * beside, up, az * ahead + ax * beside, size, false);
  let sky = Math.PI * field.reach ** 2 * cover;
  for (let tries = 0; sky > 0 && tries < 4000 && out.length < RENDER.sky.deck.puffs.most * PUFF; tries++) {
    const distance = Math.sqrt(rng.next()) * field.reach, angle = rng.range(-Math.PI, Math.PI), posX = Math.cos(angle) * distance, posZ = Math.sin(angle) * distance, size = lerp(...field.size, rng.next() ** 1.6) * (1 + (distance / field.reach) * field.grow) * lerp(1, field.closed, Math.min(1, cover));
    if (clouds.some((offset) => Math.hypot(offset.x - posX, offset.z - posZ) < (offset.size + size) * field.apart * (1.2 - cover * 0.4))) continue;
    put(posX, rng.range(...field.high), posZ, size, distance > field.fine);
    sky -= Math.PI * size * size * field.fill;
  }
  return { puffs: Float32Array.from(out), clouds };
}
