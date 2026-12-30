// Where the player comes down, on the loading screen: a quiet drawing of the whole field with the landing, what the night is about, and where the swarm comes from.
import { BASES, RINGS } from '../config/index.ts';
import { LOADING_SCREEN, MAPVIEW } from '../config/presentation/ui.ts';
import { angleTo, clamp } from '../core/math.ts';
import { besideGate } from '../core/world/gate.ts';
import { dropSite } from '../sim/player.ts';
import { T } from '../text/index.ts';
import { paintBlip, paintPointer, paintSpan } from './blips.ts';
import { h, dprCanvas } from './dom.ts';
import { buildMapLayers, fromAbove, haloText, wallsOf } from './mapview.ts';
import type { Blip } from './blips.ts';
import type { World } from '../sim/types.ts';
import type { Point } from '../core/math.ts';

type Mark = Point & { name?: string; look?: Blip };

const { map: look } = LOADING_SCREEN;
const middleOf = (points: readonly (readonly number[])[]) => [0, 1].map((coordinate) => points.reduce((sum, point) => sum + point[coordinate], 0) / points.length);

/**
 * What of a world that has just been built belongs on the drawing: land [x, y]; hold: what has to stand, prey: what has to fall [{x, y, name?, look?}]; foes [[x, y]]: where the
 * swarm sets out; road: the convoy's way [[x, y], ...], which ends at a gate. Only what the story has told by then: bases that are no duty are for the player to find,
 * and under closed ash (map.pall) nobody knows where the nests are.
 */
export function fieldOf(world: World) {
  const { map: { anchors: anchors, pall }, mission, player, structures, enemies, trucks, convoy, breach, heads } = world, nests = enemies.filter((enemy) => enemy.objective);
  const isGate = (structure: Point) => anchors.lines?.some(({ gates }) => gates.some(([pointX, pointY]) => pointX === structure.x && pointY === structure.y));
  const hold: Mark[] = structures.filter((structure) => !isGate(structure)).map(({ x: pointX, y: pointY, name }, scale) => ({ x: pointX, y: pointY, name: scale ? undefined : name })); // the first stands for them all
  if (trucks.length) hold.push({ x: trucks[0].x, y: trucks[0].y, name: T.hud.marks.trucks });
  if (mission.objective === 'finale') {
    const [pointX, pointY] = middleOf(RINGS.shelters.at);
    hold.push({ x: pointX * world.arena.w, y: pointY * world.arena.h, name: T.structures.refuge.name });
  }
  const shut = (anchors.road?.blocks ?? []).filter(({ block }, scale, all) => all.findIndex((blockEntry) => blockEntry.block === block) === scale); // one mark for each place at which the road is shut
  const prey: Mark[] = pall ? [] : [...nests, ...(convoy ? shut : [])].map(({ x: pointX, y: pointY }) => ({ x: pointX, y: pointY }));
  if (breach) prey.push({ ...breach.base, name: BASES.sizes.large.label, look: MAPVIEW.bases.large });
  return {
    land: dropSite(world, player.x, player.y), hold, prey, road: convoy ? anchors.road!.pts : null,
    foes: breach || trucks.length ? [] : heads ?? anchors.afield ?? [],
  };
}

const most = ({ share, least, most: top }: { share: number; least: number; most: number }, side: number) => clamp(side * share, least, top);

/** How large a field is drawn in this window: {k (px per unit), W, H (px)}. */
function sizeOf([arenaWidth, deep]: readonly number[]) {
  const across = arenaWidth + 2 * look.margin, down = deep + 2 * look.margin;
  const scale = Math.min(most(look.width, globalThis.innerWidth) / across, most(look.height, globalThis.innerHeight) / down);
  return { k: scale, W: Math.round(across * scale), H: Math.round(down * scale) };
}

/** Creates the drawing: {el, prepare(world): step generator that draws it}. arena: [w, h] of the field where that is known already, so that its place is kept free. */
export function createDropMap(arena: readonly number[] | null = null) {
  const frame = h('div', { class: 'drop-frame' }), el = h('div', { class: 'drop-map' }, frame);

  function paint(ctx: CanvasRenderingContext2D, world: World, field: ReturnType<typeof fieldOf>, at: (pointX: number, pointY: number) => [number, number], width: number) {
    const { anchors: looks } = MAPVIEW, { map } = world, walls = wallsOf(map);
    const glyph = (point: Point, as: Blip) => paintBlip(ctx, as, ...at(point.x, point.y));
    if (field.road) {
      ctx.beginPath();
      field.road.forEach(([pointX, pointY]) => ctx.lineTo(...at(pointX, pointY)));
      Object.assign(ctx, { strokeStyle: look.road, lineWidth: 2 });
      ctx.stroke();
    }
    map.anchors.lines?.forEach(({ gates }, index) => gates.forEach(([pointX, pointY], gateIndex) => {
      const { half = walls!.gate.half, rot } = walls!.lines[index].gates[gateIndex] as { half?: number; rot?: number }, gate = { x: pointX, y: pointY, rot };
      paintSpan(ctx, walls!.look.now, ...at(...besideGate(gate, -half)), ...at(...besideGate(gate, half)), look.gate);
    }));
    const goal = field.hold[0] ?? { x: field.land[0], y: field.land[1] };
    for (const [pointX, pointY] of field.foes) paintPointer(ctx, looks.way, ...at(pointX, pointY), angleTo(pointX, pointY, goal.x, goal.y));
    for (const point of field.prey) glyph(point, point.look ?? looks.nest);
    for (const point of field.hold) glyph(point, looks.structure);
    const [lx, ly] = at(field.land[0], field.land[1]);
    ctx.textAlign = 'center';
    glyph({ x: field.land[0], y: field.land[1] }, looks.player);
    ctx.textBaseline = 'middle';
    const label = (name: string, pointX: number, pointY: number, color: string, aside = 0) => {
      ctx.font = look.font;
      const half = ctx.measureText(name).width / 2 + 4;
      haloText(ctx, name, clamp(pointX + (aside && aside + half), half, width - half), pointY, look.font, color);
    };
    const end = field.road?.at(-1), gate = end && { x: end[0], y: end[1], name: T.screens.map.gate, look: { color: look.road } };
    for (const { x: pointX, y: pointY, name, look: as = looks.structure } of [...field.hold, ...field.prey, ...(gate ? [gate] : [])]) {
      if (!name) continue;
      const [px, py] = at(pointX, pointY);
      label(name, px, py + (py >= ly ? look.label : -look.label), as.color); // away from the landing and its ring
    }
    label(T.screens.loading.landing, lx, ly, looks.player.color, look.ring);
    return [lx, ly];
  }

  const keep = ({ W: viewWidth, H: viewHeight }: { W: number; H: number }) => Object.assign(frame.style, { width: `${viewWidth}px`, height: `${viewHeight}px` });
  if (arena) keep(sizeOf(arena));

  return {
    el,
    * prepare(world: World) {
      const { map } = world, margin = look.margin, size = sizeOf([world.arena.w, world.arena.h]), { k: scale, W: viewWidth, H: viewHeight } = size;
      const cv = h('canvas', { class: 'drop-cv' }), { ctx, dpr, begin } = dprCanvas(cv, viewWidth, viewHeight);
      const layers = yield* buildMapLayers(fromAbove(map), { pxPerUnit: scale * dpr, margin: margin, shadows: true }), field = fieldOf(world);
      begin();
      ctx.drawImage(layers.base, 0, 0, viewWidth, viewHeight);
      ctx.drawImage(layers.things, 0, 0, viewWidth, viewHeight);
      ctx.fillStyle = look.shade;
      ctx.fillRect(0, 0, viewWidth, viewHeight);
      const [pointX, pointY] = paint(ctx, world, field, (wx, wy) => [(wx + margin) * scale, (wy + margin) * scale], viewWidth);
      keep(size);
      frame.replaceChildren(cv, h('i', { class: 'drop-spot', style: `left:${(pointX / viewWidth) * 100}%;top:${(pointY / viewHeight) * 100}%` }));
      el.classList.add('drawn');
    },
  };
}
