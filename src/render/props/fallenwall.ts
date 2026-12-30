import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
import type { Template } from './templates.ts';
import type { Breach, Prop } from "../../sim/terrain.ts";
// What a stretch of the walls of Reedwater leaves when it falls: a slope of broken casts, and on it the large pieces that one walks up on (map.breaches, sim/terrain/slabs.ts): of the wall, their armour
// still on them, and of the road that went through the gate. Nothing else stands higher over what one walks on than a pilot sees over, or one would go through it with one's eyes inside.
// Local frame as in rampart.ts: X along the wall, +Z the town, -Z the land outside.
import { RAMPART, RENDER } from '../../config/index.ts';
import { chance, pick, range } from './parts.ts';
import { COLD, DEEP, PLATE, WORN } from './wallprofile.ts';

const { back, ahead, slabs: sceneSlabs } = RAMPART.breach, STREET = RENDER.roads.kinds.street;
const LOW: [number, number] = [1, 6], EVEN = 7; // so high what is loose reaches over what it lies on; by no more than this does the middle of that stand off its edges

/** The rubble of the piece whose entry (map.rubble) is `e`, L half its length; of the housing of a gun, which has no slabs of its own, only what is loose. */
export function fallenWall(builder: Builder, length: number, prop: Prop, { slabs, base }: Breach & { base: number }) {
  const cos = Math.cos(prop.rot), sin = Math.sin(prop.rot), high = (posX: number, posZ: number) => builder.ctx.heightAt(prop.x + posX * cos - posZ * sin, prop.y + posX * sin + posZ * cos) - base;
  if (prop.style !== 'barbette') for (const side of slabs) slab(
    builder, side, (side.x - prop.x) * cos + (side.y - prop.y) * sin,
    (side.y - prop.y) * cos - (side.x - prop.x) * sin, side.top - base, side.rot - prop.rot
  );
  const [from, to] = prop.style === 'barbette' ? [-30, 30] : [-ahead * 0.95, back * 0.7], count = Math.round((length * (to - from)) / 620);
  /** Something sx by sy by sz that lies on what is under it, reaching `up` over it, where that is even enough. */
  const lay = (surface: string, template: Template, sx: number, sy: number, sz: number, up: number, tint: number, turn = 0.12) => {
    for (let tries = 0; tries < 8; tries++) {
      const posX = range(builder, -0.96, 0.96) * length, posZ = range(builder, from, to), posY = high(posX, posZ), [width, entry, count, side] = [
        high(posX - sx / 2, posZ), high(posX + sx / 2, posZ), high(posX, posZ - sz / 2),
        high(posX, posZ + sz / 2)
      ];
      if (Math.max(Math.abs(width + entry - 2 * posY), Math.abs(count + side - 2 * posY)) > EVEN) continue;
      return builder.sub(
        posX, posY, posZ, 0,
        () => builder.add(surface, template, 0, up - sy / 2, 0, sx, sy, sz, { rx: Math.atan((count - side) / sz) + range(builder, -turn, turn), rz: Math.atan((entry - width) / sx) + range(builder, -turn, turn), tint })
      );
    }
  };
  for (let index = 0; index < count; index++) { const size = range(builder, 12, 30); lay(
    'rubble', pick(builder, builder.rocks), size * 2, size, size * 1.7, range(builder, ...LOW),
    pick(builder, [swatch.stone671, swatch.stone618, swatch.stone723])
  ); }
  for (let index = 0; index < count; index++) { const size = range(builder, 5, 12); lay(
    'rubble', pick(builder, builder.chips), size * 1.5, size, size * 1.3, range(builder, 2, 7),
    pick(builder, [swatch.stone671, swatch.stone740, swatch.stone559])
  ); }
  for (let index = 0; index < count * 0.5; index++) lay('panel', builder.U.block, range(builder, 18, 44), 14, range(builder, 14, 32), range(builder, ...LOW), pick(builder, WORN));
  for (let index = 0; index < count * 0.3; index++) lay('metal', builder.U.block, range(builder, 20, 40), 4, range(builder, 14, 34), range(builder, ...LOW), pick(builder, PLATE));
  if (prop.style === 'barbette') return;
  for (let index = 0; index < 7; index++) { // bars that stick out of it, beside the middle of the way
    const posX = pick(builder, [-1, 1]) * range(builder, 0.4, 0.95) * length, posZ = range(builder, from, to), posY = high(posX, posZ);
    for (let column = 0; column < 3; column++) builder.beam(
      'rust', posX + column * 5, posY - 3, posZ, posX + column * 5 + range(builder, -9, 9),
      posY + range(builder, 6, 12), posZ + range(builder, -9, 9), 0.7, { cast: false }
    );
  }
  for (const side of [-1, 1]) { // a floodlight of the wall that still burns, where it fell
    const posX = side * length * range(builder, 0.6, 0.85), posZ = -ahead * range(builder, 0.6, 0.85), posY = high(posX, posZ);
    builder.box('metalDark', posX, posY - 3, posZ, 16, 8, 9, { rx: -0.5, ry: -side * 0.5, tint: DEEP });
    builder.lamp(posX, posY + 4, posZ + 4, 6, { color: COLD, intensity: 0, haloScale: 6, light: false });
    builder.light(posX, posY + 40, posZ + 40, COLD, 2.6, 3.6);
  }
  if (chance(builder, 0.7)) { // it burns off the way
    const posX = pick(builder, [-0.8, 0.8]) * length, posZ = -60, posY = high(posX, posZ);
    builder.smoke(posX, posY + 6, posZ, 26, 0.5, 1);
    builder.light(posX, posY + 40, posZ - 10, swatch.orange752, 2.4, 3, true);
  }
}

/** One of the large pieces, the middle of its top at local (x, z), y high, turned by `turn`: the ground of all who walk there follows that top. */
function slab(builder: Builder, { hw, hh, east, south, rot, paved }: Breach['slabs'][number], posX: number, posZ: number, posY: number, turn: number) {
  const cosine = Math.cos(rot), sine = Math.sin(rot), along = east * cosine + south * sine, across = south * cosine - east * sine, normalLength = Math.hypot(along, 1, across);
  const lie = {
    rz: Math.asin(along / normalLength), rx: Math.atan2(-across, 1)
  }, width = 2 * hw * Math.hypot(1, along), depth = 2 * hh * Math.hypot(1, across), up = [-along / normalLength, 1 / normalLength, -across / normalLength];
  /** A plate of it sx by h by sz whose top lies `under` below its own, moved by the shares u and v of its width and depth. */
  const plate = (surface: string, sx: number, height: number, sz: number, under: number, tint: number, inputAlong = 0, inputAcross = 0) => builder.add(
    surface, builder.U.box, up[0] * (-under - height / 2) + inputAlong * 2 * hw,
    up[1] * (-under - height / 2) + along * inputAlong * 2 * hw + across * inputAcross * 2 * hh,
    up[2] * (-under - height / 2) + inputAcross * 2 * hh, sx, height, sz, { ...lie, tint }
  );
  builder.sub(posX, posY, posZ, -turn, () => {
    if (paved) {
      plate('concrete', width, sceneSlabs.thick, depth, 1.5, swatch.stone638);
      plate('asphalt', width * 0.97, 3, depth * 0.97, 0, swatch.gray872);
      return plate('paint', 3, 0.4, depth * 0.6, -0.2, STREET.centre);
    }
    plate('panel', width, sceneSlabs.thick, depth, 3, swatch.stone814);
    plate('metalLight', width * range(builder, 0.72, 0.9), 6, depth * range(builder, 0.72, 0.92), 0, pick(builder, PLATE), range(builder, -0.05, 0.05));
    if (chance(builder, 0.5)) plate('charred', width * 0.3, 1, depth * 0.4, -0.3, swatch.white, range(builder, -0.25, 0.25), range(builder, -0.2, 0.2));
  });
}
