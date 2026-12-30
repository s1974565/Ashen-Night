import type { Context, PieceSpec, Pit } from './types.ts';
// What covers the ground of the open-pit mine (its shape: pitwalls.ts) and what the company left there: haul roads down across the benches, bays dug into the wall with its machines and
// sheds, spoil, ruts and puddles.
import { GROWTH, PIT } from '../../config/world/worldgen.ts';
import { SURFACE_ID } from '../../config/world/catalog.ts';
import { polylineDist } from '../../core/geom.ts';
import { TAU, clamp, lerp, smoothstep } from '../../core/math.ts';
import { fbm } from '../../core/noise.ts';
import { sampleGrid } from '../terrain.ts';
import { MASK, WATER_CLASS, cellIndex, maskAt, outside, perEdge } from './context.ts';
import { everyCell } from './grid.ts';
import { growthAt } from './growth.ts';
import { arch } from './hive.ts';
import { floorAt, footAt, roadLevel, sideOf } from './pitwalls.ts';
import { OFF_ROAD, addDecor, commitObstacle, makeObstacle, place, strew } from './place.ts';
import { pave } from './surface.ts';

const OUTSIDE = { forbid: MASK.WATER | MASK.ROAD, outside: true, gap: 0 };

/** Rock on the faces, broken stone and dust on the benches, the haul roads worn into both. */
export function* paintPit(context: Context) {
  if (!context.recipe.special?.pit) return;
  const layout = context.grid, heights = context.height, surfaces = context.surface, { rock, gravel, dirt, ash } = SURFACE_ID, { hauls, track = [] } = context.recipe.special.pit, { half, left } = PIT.paint.track;
  yield* everyCell(layout, (index, positionX, positionY) => {
    const column = index % layout.cols, row = (index / layout.cols) | 0;
    if (column < 1 || row < 1 || column > layout.cols - 2 || row > layout.rows - 2) return;
    const slope = Math.hypot(
      heights[index + 1] - heights[index - 1], heights[index + layout.cols] - heights[index - layout.cols]
    ) / (2 * layout.cell), count = fbm(positionX / 170, positionY / 170, context.seed + 83, 3), PAINT = PIT.paint;
    if (outside(context, positionX, positionY) > 0) {
      surfaces[index] = slope > PAINT.face + (count - 0.5) * 0.5 ? rock : count > PAINT.dust ? ash : count > PAINT.dirt ? dirt : gravel;
      if (slope < PAINT.face) for (const haul of hauls) {
        const level = haul.side === sideOf(context, positionX, positionY) ? roadLevel(haul, positionY) : null;
        if (level !== null && Math.abs(heights[index] - level) < 4) surfaces[index] = dirt;
      }
    } else if (slope > PAINT.step + (count - 0.5) * 0.16) surfaces[index] = gravel;
    else if (count < left && track.length && polylineDist(track, positionX + (count - 0.5) * 120, positionY) < half) surfaces[index] = dirt;
  });
}

// ---------- what was left there ----------

/** A frame at the edge of the arena beside (or before) a bay: at(u outward, v along the edge) -> [x, y]; turn(a): a direction in it, 0 outward. */
type BayFrame = { at: (offsetX: number, offsetY: number) => [number, number], turn: (angle: number) => number };
function bayFrame(context: Context, { side, at }: { side: string, at: number }): BayFrame {
  const [ox, oy, angle] = { w: [0, at, Math.PI], e: [context.w, at, 0], n: [at, 0, -Math.PI / 2], s: [at, context.h, Math.PI / 2] }[side]!, cosine = Math.cos(angle), sine = Math.sin(angle);
  return { at: (offsetX: number, offsetY: number) => [ox + cosine * offsetX - sine * offsetY, oy + sine * offsetX + cosine * offsetY], turn: (other: number) => angle + other };
}

/** Stands something at (u, v) of a bay, a little off and turned a little, as things are that were left there. */
function leave(context: Context, bay: BayFrame, kind: string, offsetX: number, offsetY: number, turn: number, spec: PieceSpec = {}) {
  const { rng } = context, [positionX, positionY] = bay.at(offsetX + rng.range(-12, 12), offsetY + rng.range(-12, 12));
  return place(context, kind, { x: positionX, y: positionY, rot: bay.turn(turn + rng.range(-0.12, 0.12)), ...spec }, OUTSIDE);
}

const BAYS = {
  /** The site's yard: a workshop, the office in containers, fuel, trucks that never went out again. */
  yard(context: Context, bay: BayFrame, { deep, half }: Pit['bays'][number]) {
    const { rng } = context, scale = deep;
    leave(context, bay, 'warehouse', scale * 0.68, -half * 0.42, Math.PI, { hw: 74, hh: 96, height: 92, style: 'metal' });
    leave(context, bay, 'container', scale * 0.74, half * 0.16, 1.5, { style: 'white' });
    leave(context, bay, 'container', scale * 0.5, half * 0.24, 1.7, { style: 'rust' });
    leave(context, bay, 'tank', scale * 0.72, half * 0.55, 0, { r: 36, style: 'fuel' });
    leave(context, bay, 'watertower', scale * 0.8, half * 0.86, 0, { r: 32, height: 210 });
    leave(context, bay, 'truck', scale * 0.3, half * 0.52, 2.5, HAUL);
    leave(context, bay, 'truck', scale * 0.32, -half * 0.78, -0.5, HAUL);
    strew(context, ['tire', 'tire', 'barrel', 'debris', 'cone'], rng.int(12, 16), ...bay.at(scale * 0.4, 0), scale * 0.4, half * 0.8);
  },
  /** The excavator where it stopped digging, a truck still waiting under its belt. */
  excavator(context: Context, bay: BayFrame, { deep }: Pit['bays'][number]) {
    const { rng } = context;
    machine(context, ...bay.at(deep * 0.5, 0), bay.turn(-1.7));
    leave(context, bay, 'truck', deep * 0.12, -420, 0.9, HAUL);
    leave(context, bay, 'truck', deep * 0.16, 260, -1.9, HAUL);
    leave(context, bay, 'container', deep * 0.2, 560, 0.3, { style: 'rust' });
    strew(context, ['rubble', 'debris', 'tire', 'barrel'], rng.int(20, 28), ...bay.at(deep * 0.3, 60), deep * 0.35, 800);
  },
  /** Crusher and silo, the belt that took the ore up over the benches to the rim. */
  crusher(context: Context, bay: BayFrame, { deep, half }: Pit['bays'][number]) {
    const { rng } = context;
    leave(context, bay, 'silo', deep * 0.66, -half * 0.5, 0, { r: 40, height: 230, style: 'cement' });
    leave(context, bay, 'silo', deep * 0.72, -half * 0.5 + 92, 0, { r: 36, height: 200, style: 'cement' });
    leave(context, bay, 'factory', deep * 0.6, half * 0.28, Math.PI, { hw: 80, hh: 100, height: 150, style: 'plant' });
    belt(context, bay, deep * 0.7, -half * 0.12, 0.08, 400, 520);
    leave(context, bay, 'truck', deep * 0.24, half * 0.75, -1.2, HAUL);
    strew(context, ['rubble', 'rubble', 'debris', 'barrel'], rng.int(12, 16), ...bay.at(deep * 0.35, 0), deep * 0.4, half * 0.8);
  },
  /** Trucks run down here to be stripped for parts. */
  graveyard(context: Context, bay: BayFrame, { deep, half }: Pit['bays'][number]) {
    for (const [offsetX, offsetY, angle] of [
      [0.3, -0.7, 0.4], [0.62, -0.42, 1.9], [0.35, 0.02, 2.8], [0.7, 0.3, 0.9], [0.36, 0.66, -0.7]
    ]) leave(context, bay, 'truck', deep * offsetX, half * offsetY, angle, HAUL);
    leave(context, bay, 'wreck', deep * 0.5, half * 0.9, 1, { hw: 52, hh: 26, height: 44 });
    leave(context, bay, 'crane', deep * 0.8, -half * 0.05, 2.6, { hw: 15, hh: 15, height: 340 });
    strew(context, ['tire', 'tire', 'tire', 'debris', 'barrel'], context.rng.int(18, 24), ...bay.at(deep * 0.45, 0), deep * 0.5, half * 0.9);
  },
  /** The gate of the mine at the end of a deep cut, ribs of the swarm's over it. */
  mouth(context: Context, bay: BayFrame) {
    const { cut, hw, hh, height } = PIT.mouth, [positionX, positionY] = bay.at(cut + hw, 0);
    const scenery = commitObstacle(context, makeObstacle(context, 'minemouth', { x: positionX, y: positionY, rot: bay.turn(Math.PI), hw, hh, height, style: 'great' }));
    context.fixed.add(scenery);
    const [ax, ay] = bay.at(cut - 34, 0);
    arch(context, ax, ay, 285);
    belt(context, bay, 60, 1150, -0.06, 430, 560);
    leave(context, bay, 'wagon', cut * 0.3, -40, 0, { hw: 50, hh: 14, height: 44, style: 'hopper' });
    leave(context, bay, 'truck', cut * 0.2, 330, 2.1, HAUL);
    strew(context, ['root', 'resin', 'husk', 'egg', 'rubble', 'debris'], 40, ...bay.at(cut * 0.45, 0), 560, cut * 0.5);
  },
};

/** An excavator, wherever it stands. */
const machine = (context: Context, positionX: number, positionY: number, rot: number) => commitObstacle(context, makeObstacle(context, 'excavator', { x: positionX, y: positionY, rot }));
const HAUL = { style: 'haul', hw: 46, hh: 26, height: 51 };

/** A belt on trestles up over the benches: from (u, v) of a frame on, `half` of its length to either side of its middle, `rise` high at its end. */
function belt(context: Context, bay: BayFrame, offsetX: number, offsetY: number, turn: number, half: number, rise: number) {
  const [positionX, positionY] = bay.at(offsetX + half, offsetY);
  commitObstacle(context, makeObstacle(context, 'conveyor', { x: positionX, y: positionY, rot: bay.turn(turn), hw: half, hh: 16, height: rise }));
}

/** Trucks and lamps along the haul roads. */
function furnish(context: Context, haul: Pit['hauls'][number]) {
  const { rng } = context, OTHER_HAUL = PIT.haul, bay = bayFrame(context, { side: haul.side, at: 0 }), sign = haul.side === 'w' ? -1 : 1;
  const spot = (positionY: number, off: number) => {
    const level = roadLevel(haul, positionY);
    if (level === null) return null;
    for (let offsetX = PIT.start; offsetX < 1300; offsetX += 10) if (Math.abs(sampleGrid(context.hgrid, ...bay.at(offsetX, positionY * sign)) - level) < 3) return bay.at(offsetX + OTHER_HAUL.half + off, positionY * sign);
    return null;
  };
  const [y1, y0] = [haul.from[0], haul.to[0]].sort((left, right) => right - left);
  for (let positionY = y1 - rng.range(100, 400); positionY > y0 + 200; positionY -= rng.range(...OTHER_HAUL.lamps)) {
    const at = spot(positionY, -OTHER_HAUL.half * 0.86);
    if (at) addDecor(context, 'lamp', ...at, rng.range(-0.4, 0.4), { scale: rng.range(1.2, 1.5) });
  }
  for (const progress of OTHER_HAUL.trucks) {
    const at = spot(lerp(y1, y0, progress + rng.range(-0.04, 0.04)), rng.range(-8, 12));
    if (at) commitObstacle(context, makeObstacle(context, 'truck', { x: at[0], y: at[1], rot: -Math.PI / 2 + rng.range(-0.25, 0.25) + (rng.chance(0.3) ? Math.PI : 0), ...HAUL }));
  }
}

/** Puddles and mud in the hollows, the more the deeper; tyres, broken stone and trucks along the edges of the fields, where nobody has to pass. */
function litter(context: Context) {
  const { rng, w: width, h: height } = context, LITTER = PIT.litter;
  for (let slot = 0; slot < LITTER.puddles; slot++) {
    const positionX = rng.range(80, width - 80), positionY = height * rng.next() ** 1.7, index = cellIndex(context, positionX, positionY);
    if (index < 0 || context.wclass[index] > WATER_CLASS.NONE || maskAt(context, positionX, positionY) & MASK.PAVED) continue;
    const count = rng.int(1, 4);
    for (let offset = 0; offset < count; offset++) addDecor(context, 'puddle', positionX + rng.range(-50, 50), positionY + rng.range(-50, 50), rng.next() * TAU);
    pave(context, positionX, positionY, 0, 0, 0, rng.range(40, 80), 'dirt');
  }
  for (let slot = 0, step = 0; slot < LITTER.trucks && step < 60; step++) {
    const side = rng.chance(0.5) ? 1 : -1, positionX = side < 0 ? rng.range(...LITTER.edge) : width - rng.range(...LITTER.edge), positionY = rng.range(500, height - 500);
    if (!place(context, 'truck', { x: positionX, y: positionY, rot: rng.next() * TAU, ...HAUL }, OFF_ROAD)) continue;
    strew(context, ['tire', 'debris', 'barrel', 'rubble'], rng.int(3, 7), positionX, positionY, 90, 90);
    slot++;
  }
  for (let slot = 0; slot < LITTER.stones; slot++) {
    const side = rng.chance(0.5) ? 1 : -1, off = rng.next() ** 2 * LITTER.scatter;
    addDecor(context, rng.pick(['rubble', 'rubble', 'debris', 'tire']), side < 0 ? off - 20 : width + 20 - off, rng.range(0, height), rng.next() * TAU, { scale: rng.range(0.8, 1.7) });
  }
}

/** Masts of floodlights to both sides of the way down from the first camp. */
function light(context: Context, positionX: number) {
  const { rng } = context, { every, off, to } = PIT.masts;
  for (const side of [-1, 1]) {
    for (let positionY = context.anchors.player[1] - rng.range(0, 200); positionY > to; positionY -= rng.range(...every)) {
      addDecor(context, 'floodmast', positionX + side * (off + rng.range(-30, 60)), positionY, Math.PI / 2 + side * 1.2 + rng.range(-0.3, 0.3));
    }
  }
}

/** Everything the company left in the pit. */
export function placePit(context: Context, { bays, hauls, shelves }: Pit) {
  for (const second of bays) BAYS[second.kind as keyof typeof BAYS](context, bayFrame(context, second), second);
  for (const site of shelves) {
    const bay = bayFrame(context, site);
    machine(context, ...bay.at(footAt(context, site.side, site.at) + (site.from + site.to) / 2, 0), bay.turn(site.turn));
  }
  for (const haul of hauls) furnish(context, haul);
  light(context, context.w / 2);
  litter(context);
}

/** What stands on bare ground where the swarm's land has a grove or a clutch: something of the company's, or a heap of broken stone. */
export function relic(context: Context, positionX: number, positionY: number) {
  const { rng } = context, kinds = Object.entries(PIT.bare.relics), all = kinds.reduce((sum, [, width]) => sum + width, 0);
  let progress = rng.next() * all;
  const [kind] = kinds.find(([, width]) => (progress -= width) <= 0) ?? kinds[0], rot = rng.next() * TAU, near = { forbid: MASK.WATER | MASK.ROAD | MASK.KEEP | MASK.PAVED | MASK.SITE };
  const spec = { truck: HAUL, container: { style: rng.pick(['rust', 'white', 'blue']) }, spoil: { style: 'red' } }[kind];
  if (!place(context, kind === 'spoil' ? 'rock' : kind, { x: positionX, y: positionY, ...(kind === 'spoil' ? {} : { rot }), ...spec }, near)) return false;
  strew(context, kind === 'spoil' ? ['rubble', 'rubble', 'debris'] : ['tire', 'debris', 'barrel', 'cone'], rng.int(2, 6), positionX, positionY, 90, 90);
  return true;
}

/** The swarm's growth over what was left there and up the walls, by how strong it is at the place (growth.ts). */
export function overgrow(context: Context) {
  const { pit, overrun } = context.recipe.special ?? {};
  if (!pit && !overrun) return;
  const { rng, w: width, h: height } = context, { shroud, walls, left, homes } = GROWTH, up = (positionX: number, positionY: number) => sampleGrid(context.hgrid, positionX, positionY) - floorAt(context, positionX, positionY);
  const { cut, hw, hh } = PIT.mouth, inMouth = (positionX: number, positionY: number) => positionY < -cut && positionY > -cut - hw * 4 && Math.abs(positionX - width / 2) < hh; // the way down into the mine stays open
  if (pit) context.obstacles = context.obstacles.filter((scenery) => scenery.kind === 'minemouth' || !inMouth(scenery.x, scenery.y));
  for (const scenery of context.obstacles) {
    const home = !!overrun && homes.includes(scenery.kind) && !scenery.vital;
    if (!(home || left.includes(scenery.kind)) || !rng.chance(smoothstep(shroud.from, shroud.full, growthAt(context, scenery.x, scenery.y)))) continue;
    const angle = scenery.hw ?? scenery.r, other = scenery.hh ?? scenery.r, cosine = Math.cos(scenery.rot), sine = Math.sin(scenery.rot), long = home ? 0 : Math.max(1, Math.round(angle / 60));
    for (let slot = 0; slot < long; slot++) {
      const offsetX = ((slot + 0.5) / long - 0.5) * 2 * angle * 0.8, offsetY = rng.range(-0.3, 0.3) * other;
      addDecor(
        context, 'shroud', scenery.x + cosine * offsetX - sine * offsetY,
        scenery.y + sine * offsetX + cosine * offsetY, scenery.rot + rng.range(-0.3, 0.3),
        { scale: clamp(Math.min(angle, 70) / 46, 0.6, 1.5) * rng.range(0.9, 1.25), keep: true }
      );
    }
    if (scenery.height < (home ? 40 : 120)) continue;
    for (let slot = 0, count = rng.int(...(home ? [1, 3] : [2, 4]) as [number, number]); slot < count; slot++) {
      const progress = rng.next() * TAU, offsetX = Math.cos(progress) * angle * 0.95, offsetY = Math.sin(progress) * other * 0.95;
      const [positionX, positionY] = home ? [scenery.x + cosine * offsetX - sine * offsetY, scenery.y + sine * offsetX + cosine * offsetY] : [scenery.x + offsetX, scenery.y + offsetY];
      addDecor(
        context, 'vine', positionX, positionY, (home ? scenery.rot : 0) + progress + Math.PI,
        { scale: clamp(scenery.height / (home ? 200 : 300), home ? 0.3 : 0.5, 1.8) * rng.range(0.7, 1), keep: true }
      );
    }
  }
  if (!pit) return;
  for (let slot = 0, count = perEdge(context, walls.vines); slot < count * 2; slot++) { // over the benches, their feet toward the pit
    const progress = rng.next(), off = rng.range(...walls.off), side = rng.int(0, 2), positionY = side === 2 ? -off : progress ** 1.5 * height * 0.75;
    const positionX = side === 0 ? -off : side === 1 ? width + off : progress * width;
    if (inMouth(positionX, positionY) || !rng.chance(growthAt(context, positionX, positionY, up(positionX, positionY)))) continue;
    addDecor(context, 'vine', positionX, positionY, [Math.PI, 0, -Math.PI / 2][side] + rng.range(-0.4, 0.4), { scale: rng.range(0.9, 2.2) });
  }
}
