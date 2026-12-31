import type { Pair } from '../types.ts';
import type { Context } from './types.ts';
// Newfield Station (recipe.special.station, STATION): the terminus of the region, south of the building of the night: its hall with two wings, a roof over the heads of its four tracks, platforms
// between them that run on under canopies, a siding with freight cars, and the tracks out to the border and on toward the city. Around it a line that would not deserve the name anywhere else:
// sandbags, cars, and whatever the houses beside it gave when they were taken apart (STATION.line).
// Leaves map.anchors.station [x, y] (the middle of the hall), rails [{x, y}, ...] where each track ends (sim/director/train.ts), and line [[x, y], ...], the ground within the barricades.
import { STATION } from '../../config/missions/outskirts.ts';
import { RELIEF } from '../../config/world/worldgen.ts';
import { TAU } from '../../core/math.ts';
import { MASK } from './context.ts';
import { gunStand } from './gunstand.ts';
import { pileUp } from './hasty.ts';
import { addDecor, place } from './place.ts';
import { pave } from './surface.ts';

const SOUTH = TAU / 4, HERE = { forbid: 0, gap: 0 }, SIDES = [-1, 1];
const middleOf = (context: Context) => context.anchors.structures!.clinic;

/** The tracks and the level ground they need, before the roads are routed. */
export function planStation(context: Context) {
  if (!context.recipe.special?.station) return;
  const [positionX, positionY] = middleOf(context), end = positionY + STATION.buffers;
  for (const off of [...STATION.lines, STATION.siding.x]) context.legs.push({
    kind: 'rail', way: [[positionX + off, end], [positionX + off, context.h + STATION.past + context.onward]],
    straight: true, exits: []
  });
  context.passes.push({ x: positionX, y: context.h, dx: 0, dy: 1, half: RELIEF.passWidth });
  context.pads.push({ x: positionX, y: end + STATION.platforms.long / 2 - 180, r: STATION.pad, blend: 1 });
  context.anchors.rails = STATION.lines.map((off) => ({ x: positionX + off, y: end }));
  context.anchors.station = [positionX, positionY];
  context.anchors.line = STATION.line.around.map(([offsetX, offsetY]) => [positionX + offsetX, positionY + offsetY]);
}

/** The barricades around it: along every side of the line, open where a way leads through, the guns behind them and the houses they were made of outside. */
function line(context: Context, [positionX, positionY]: readonly number[]) {
  const { rng } = context, { around, gap, open, pieces, forecourt, tracks, stand, torn, roadblocks } = STATION.line, group = context.groupSeq++;
  around.forEach(([offsetX, offsetY], index) => {
    const [u2, v2] = around[(index + 1) % around.length], long = Math.hypot(u2 - offsetX, v2 - offsetY), angle = Math.atan2(v2 - offsetY, u2 - offsetX), out = angle - TAU / 4, at = (distanceAlong: number, off = 0) => ({ x: positionX + offsetX + Math.cos(angle) * distanceAlong + Math.cos(out) * off, y: positionY + offsetY + Math.sin(angle) * distanceAlong + Math.sin(out) * off, a: out });
    if (open.closed.includes(index)) return; // where the trains go
    const ways = (open.at as Record<number, number[]>)[index] ?? [], ends = [0, ...ways.flatMap((distanceAlong) => [distanceAlong * long - gap / 2, distanceAlong * long + gap / 2]), long];
    for (let slot = 0; slot < ends.length; slot += 2) {
      const from = ends[slot], room = ends[slot + 1] - from;
      pileUp(context, room, (distanceAlong) => at(from + distanceAlong), group, HERE, pieces);
      for (let step = 60; step < room - 40; step += 170) pileUp(context, 74, (progress) => at(from + step + progress, -26), group, HERE, STATION.line.behind); // propped up from within
    }
    for (const distanceAlong of ways) for (const side of SIDES) addDecor(
      context, 'lamp',
      ...Object.values(at(distanceAlong * long + side * (gap / 2 + 14), -40)).slice(0, 2) as [number,number], out
    );
  });
  for (const [guns, gatling] of [[forecourt, true], [tracks, false]] as const) for (const [offsetX, offsetY, aim] of guns) {
    const mount = gunStand(context, { x: positionX + offsetX, y: positionY + offsetY, aim }, stand);
    context.strongpoint.push({ ...mount, gatling });
  }
  const [start, end, front] = roadblocks.front;
  for (const side of SIDES) {
    pileUp(context, end - start, (distance) => ({
      x: positionX + side * (start + distance), y: positionY + front, a: -SOUTH,
    }), group, HERE, roadblocks.pieces);
    for (const [from, to] of roadblocks.sides) pileUp(context, to - from, (distance) => ({
      x: positionX + side * roadblocks.flank, y: positionY + from + distance, a: side < 0 ? Math.PI : 0,
    }), group, HERE, roadblocks.pieces);
  }
  for (const [offsetX, offsetY, rot] of torn) {
    const scenery = place(
      context, 'house',
      { x: positionX + offsetX, y: positionY + offsetY, rot, hw: rng.range(42, 50), hh: rng.range(34, 40), height: 56, style: 'torn', group },
      { forbid: MASK.ROAD, gap: 10 }
    );
    if (scenery) for (const slot of [-1, 1]) addDecor(
      context, 'boards', scenery.x + Math.cos(rot) * (scenery.hw! + 26) + slot * 22,
      scenery.y + Math.sin(rot) * (scenery.hw! + 26) + slot * 14, rng.range(0, TAU)
    );
  }
}

/** One place along [x, y] to [x2, y2], up to `wide` beside it. */
function beside({ rng }: Context, [positionX, positionY]: readonly number[], [offsetX, offsetY, u2, v2, wide]: readonly number[]) {
  const progress = rng.next(), long = Math.hypot(u2 - offsetX, v2 - offsetY) || 1, off = wide * (rng.next() + rng.next() - 1);
  return [positionX + offsetX + (u2 - offsetX) * progress - ((v2 - offsetY) / long) * off, positionY + offsetY + (v2 - offsetY) * progress + ((u2 - offsetX) / long) * off];
}

/** Those who found no room inside: tents around their fires, the posts, and what lies about. Leaves map.anchors.camps [[x, y], ...], the fires. */
function camp(context: Context, at: Pair) {
  const { rng } = context, { clusters, posts, left } = STATION.camp, [positionX, positionY] = at;
  context.anchors.camps = clusters.map(([offsetX, offsetY]) => [positionX + offsetX, positionY + offsetY]);
  for (const [offsetX, offsetY, count, radius] of clusters) {
    addDecor(context, 'campfire', positionX + offsetX, positionY + offsetY, rng.range(0, TAU), { keep: true });
    for (let slot = 0, angle = rng.range(0, TAU); slot < count; slot++, angle += (TAU / count) * rng.range(0.85, 1.15)) addDecor(
      context, 'shelter', positionX + offsetX + Math.cos(angle) * radius,
      positionY + offsetY + Math.sin(angle) * radius * 0.8, angle + TAU / 2 + rng.range(-0.4, 0.4),
      { keep: true }
    );
  }
  for (const [kind, offsetX, offsetY, rot] of posts as [string, number, number, number][]) addDecor(context, kind, positionX + offsetX, positionY + offsetY, rot - TAU / 4, { keep: true });
  for (const run of left) for (let count = run[5]; count > 0; count--) addDecor(context, 'leftbehind', ...beside(context, at, run) as Pair, rng.range(0, TAU), { keep: true });
}

/** The cars that got no farther. */
function jam(context: Context, [positionX, positionY]: readonly number[]) {
  const { rng } = context, JAM = STATION.jam, group = context.groupSeq++;
  for (const [offsetX, offsetY, u2, v2, rows, share, off] of JAM.runs) {
    const long = Math.hypot(u2 - offsetX, v2 - offsetY), unitX = (u2 - offsetX) / long, unitY = (v2 - offsetY) / long, angle = Math.atan2(unitY, unitX) + off;
    for (let row = 0; row < rows; row++) for (let direction = rng.range(0, 30), count = row * 2; direction < long; count++) {
      if (count % JAM.every === JAM.every - 1) { direction += JAM.lane; continue; }
      const side = (row - (rows - 1) / 2) * JAM.beside + rng.range(-4, 4), kind = rng.next() < 0.07 ? 'bus' : rng.next() < 0.12 ? 'truck' : 'car';
      if (rng.next() < share) {
        const rot = angle + rng.range(-0.16, 0.16) + (rng.chance(0.06) ? 1 : 0), car = place(
          context, kind,
          { x: positionX + offsetX + unitX * direction - unitY * side, y: positionY + offsetY + unitY * direction + unitX * side, rot, group, fuel: rng.chance(JAM.dregs) ? 'dregs' : 'dry' },
          { forbid: MASK.WATER | MASK.PAVED, gap: 3 }
        );
        if (car && kind === 'car') addDecor(context, 'leftcar', car.x, car.y, rot, { keep: true, style: rng.next() < JAM.lit ? 'lit' : 'dark' });
      }
      direction += kind === 'car' ? JAM.long * rng.range(0.92, 1.15) : JAM.long * 2.1;
    }
  }
}

export function station(context: Context) {
  const at = middleOf(context), [positionX, positionY] = at, { rng } = context, end = positionY + STATION.buffers, { long, half, at: rows } = STATION.platforms, mid = end + long / 2, group = context.groupSeq++;
  line(context, at);
  jam(context, at);
  camp(context, at);
  context.anchors.afield = STATION.heads.map(([offsetX, offsetY]) => [positionX + offsetX, Math.max(120, positionY + offsetY)]);
  pave(context, positionX, positionY - 170, 0, 540, 300, 0, 'concrete', MASK.PAVED);
  for (const side of SIDES) place(
    context, 'building',
    { x: positionX + side * STATION.wings.at, y: positionY + 4, rot: -SOUTH, hw: STATION.wings.depth, hh: STATION.wings.wide, height: STATION.wings.height, style: 'wing', vital: true, group },
    HERE
  );
  context.anchors.keepout = [ // nothing as heavy as a mech gets up there (sim/player/keepout.ts)
    { x: positionX, y: positionY, hw: STATION.hall.half, hh: STATION.hall.depth, top: STATION.hall.high },
    { x: positionX, y: end - 30 + STATION.shed.long / 2, hw: STATION.shed.half, hh: STATION.shed.long / 2, top: STATION.shed.high, under: true },
    ...rows.flatMap(([off]) => STATION.canopies.at.map((offsetY) => ({
      x: positionX + off, y: end + offsetY, hw: STATION.canopies.half, hh: STATION.canopies.len / 2,
      top: STATION.canopies.high, under: true
    }))),
  ];
  addDecor(context, 'shed', positionX, end - 30 + STATION.shed.long / 2, SOUTH, { len: STATION.shed.long, keep: true });
  for (const [off] of rows) {
    pave(context, positionX + off, mid - 60, SOUTH, long / 2 + 60, half, 0, 'concrete', MASK.PAVED);
    addDecor(context, 'platform', positionX + off, mid - 30, SOUTH, { len: long + 60, keep: true });
    for (const offsetY of STATION.canopies.at) addDecor(context, 'canopy', positionX + off, end + offsetY, SOUTH, { len: STATION.canopies.len, keep: true });
    for (let offsetY = 60; offsetY < long; offsetY += 170) addDecor(context, 'bench', positionX + off, end + offsetY, SOUTH);
  }
  for (const off of STATION.lines) addDecor(context, 'buffer', positionX + off, end - 14, SOUTH, { keep: true });
  for (let offsetY = STATION.shed.long + 40; end + offsetY < context.h + STATION.past + context.onward; offsetY += STATION.masts) for (const [slot, dx] of STATION.lines.entries()) addDecor(context, 'catenary', positionX + dx + (slot % 2 ? 26 : -26), end + offsetY, slot % 2 ? Math.PI : 0, { len: STATION.masts, keep: true });
  for (const offsetY of STATION.siding.wagons) place(
    context, 'wagon',
    { x: positionX + STATION.siding.x, y: end + offsetY, rot: SOUTH, hw: 66, hh: 15, style: rng.pick(['box', 'box', 'flat', 'tanker']), vital: true, group },
    HERE
  );
  for (const [offsetX, offsetY, style] of STATION.yard) place(
    context, style === 'bus' ? 'bus' : style ? 'truck' : 'car',
    { x: positionX + offsetX, y: positionY + offsetY, rot: rng.range(-0.25, 0.25) + (offsetX < 0 ? 0 : Math.PI), ...(style && style !== 'bus' && { style }), fuel: 'dry', group },
    HERE
  );
  for (const offsetX of [-318, 318]) for (let slot = 0; slot < 6; slot++) place(
    context, 'crate',
    { x: positionX + offsetX + (slot % 2) * 34 - 17, y: end + 30 + (slot >> 1) * 36, rot: 0, hw: 15, hh: 15, group },
    HERE
  );
  pave(context, positionX, mid - 90, SOUTH, long / 2 + 190, STATION.siding.x + 40, 0, null, MASK.KEEP);
  pave(context, positionX, positionY - 200, 0, 520, 280, 0, null, MASK.KEEP);
  pave(context, positionX, (end + long + context.h) / 2, SOUTH, (context.h - end - long) / 2, STATION.lines.at(-1)! + 60, 0, null, MASK.KEEP); // nothing on the tracks
  pave(context, positionX, mid - 40, SOUTH, long / 2 + 180, 590, 0, null, MASK.KEEP); // and nothing grows within the line
}
