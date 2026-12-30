// Where the player comes down, on the loading screen: a quiet drawing of the whole field with the landing, what the night is about, and where the swarm comes from.
import { BASES, RINGS } from '../config/index.js';
import { LOADING_SCREEN, MAPVIEW } from '../config/ui.js';
import { angleTo, clamp } from '../core/math.js';
import { besideGate } from '../core/gate.js';
import { dropSite } from '../sim/player.js';
import { T } from '../text/index.js';
import { paintBlip, paintPointer, paintSpan } from './blips.js';
import { h, dprCanvas } from './dom.js';
import { buildMapLayers, fromAbove, haloText, wallsOf } from './mapview.js';

const { map: look } = LOADING_SCREEN;
const middleOf = (points) => [0, 1].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length);

/**
 * What of a world that has just been built belongs on the drawing: land [x, y]; hold: what has to stand, prey: what has to fall [{x, y, name?, look?}]; foes [[x, y]]: where the
 * swarm sets out; road: the convoy's way [[x, y], ...], which ends at a gate. Only what the story has told by then: bases that are no duty are for the player to find,
 * and under closed ash (map.pall) nobody knows where the nests are.
 */
export function fieldOf(world) {
  const { map: { anchors: A, pall }, mission, player, structures, enemies, trucks, convoy, breach, heads } = world, nests = enemies.filter((e) => e.objective);
  const isGate = (s) => A.lines?.some(({ gates }) => gates.some(([x, y]) => x === s.x && y === s.y));
  const hold = structures.filter((s) => !isGate(s)).map(({ x, y, name }, k) => ({ x, y, name: k ? undefined : name })); // the first stands for them all
  if (trucks.length) hold.push({ x: trucks[0].x, y: trucks[0].y, name: T.hud.marks.trucks });
  if (mission.objective === 'finale') {
    const [x, y] = middleOf(RINGS.shelters.at);
    hold.push({ x: x * world.arena.w, y: y * world.arena.h, name: T.structures.refuge.name });
  }
  const shut = (A.road?.blocks ?? []).filter(({ block }, k, all) => all.findIndex((b) => b.block === block) === k); // one mark for each place at which the road is shut
  const prey = pall ? [] : [...nests, ...(convoy ? shut : [])].map(({ x, y }) => ({ x, y }));
  if (breach) prey.push({ ...breach.base, name: BASES.sizes.large.label, look: MAPVIEW.bases.large });
  return {
    land: dropSite(world, player.x, player.y), hold, prey, road: convoy ? A.road.pts : null,
    foes: breach || trucks.length ? [] : heads ?? A.afield ?? [],
  };
}

const most = ({ share, least, most: top }, side) => clamp(side * share, least, top);

/** How large a field is drawn in this window: {k (px per unit), W, H (px)}. */
function sizeOf([w, deep]) {
  const across = w + 2 * look.margin, down = deep + 2 * look.margin;
  const k = Math.min(most(look.width, globalThis.innerWidth) / across, most(look.height, globalThis.innerHeight) / down);
  return { k, W: Math.round(across * k), H: Math.round(down * k) };
}

/** Creates the drawing: {el, prepare(world): step generator that draws it}. arena: [w, h] of the field where that is known already, so that its place is kept free. */
export function createDropMap(arena = null) {
  const frame = h('div', { class: 'drop-frame' }), el = h('div', { class: 'drop-map' }, frame);

  function paint(ctx, world, field, at, width) {
    const { anchors: looks } = MAPVIEW, { map } = world, walls = wallsOf(map);
    const glyph = (p, as) => paintBlip(ctx, as, ...at(p.x, p.y));
    if (field.road) {
      ctx.beginPath();
      field.road.forEach(([x, y]) => ctx.lineTo(...at(x, y)));
      Object.assign(ctx, { strokeStyle: look.road, lineWidth: 2 });
      ctx.stroke();
    }
    map.anchors.lines?.forEach(({ gates }, i) => gates.forEach(([x, y], k) => {
      const { half = walls.gate.half, rot } = walls.lines[i].gates[k], g = { x, y, rot };
      paintSpan(ctx, walls.look.now, ...at(...besideGate(g, -half)), ...at(...besideGate(g, half)), look.gate);
    }));
    const goal = field.hold[0] ?? { x: field.land[0], y: field.land[1] };
    for (const [x, y] of field.foes) paintPointer(ctx, looks.way, ...at(x, y), angleTo(x, y, goal.x, goal.y));
    for (const p of field.prey) glyph(p, p.look ?? looks.nest);
    for (const p of field.hold) glyph(p, looks.structure);
    const [lx, ly] = at(...field.land);
    ctx.textAlign = 'center';
    glyph({ x: field.land[0], y: field.land[1] }, looks.player);
    ctx.textBaseline = 'middle';
    const label = (name, x, y, color, aside = 0) => {
      ctx.font = look.font;
      const half = ctx.measureText(name).width / 2 + 4;
      haloText(ctx, name, clamp(x + (aside && aside + half), half, width - half), y, look.font, color);
    };
    const end = field.road?.at(-1), gate = end && { x: end[0], y: end[1], name: T.screens.map.gate, look: { color: look.road } };
    for (const { x, y, name, look: as = looks.structure } of [...field.hold, ...field.prey, ...(gate ? [gate] : [])]) {
      if (!name) continue;
      const [px, py] = at(x, y);
      label(name, px, py + (py >= ly ? look.label : -look.label), as.color); // away from the landing and its ring
    }
    label(T.screens.loading.landing, lx, ly, looks.player.color, look.ring);
    return [lx, ly];
  }

  const keep = ({ W, H }) => Object.assign(frame.style, { width: `${W}px`, height: `${H}px` });
  if (arena) keep(sizeOf(arena));

  return {
    el,
    * prepare(world) {
      const { map } = world, m = look.margin, size = sizeOf([world.arena.w, world.arena.h]), { k, W, H } = size;
      const cv = h('canvas', { class: 'drop-cv' }), { ctx, dpr, begin } = dprCanvas(cv, W, H);
      const layers = yield* buildMapLayers(fromAbove(map), { pxPerUnit: k * dpr, margin: m, shadows: true }), field = fieldOf(world);
      begin();
      ctx.drawImage(layers.base, 0, 0, W, H);
      ctx.drawImage(layers.things, 0, 0, W, H);
      ctx.fillStyle = look.shade;
      ctx.fillRect(0, 0, W, H);
      const [x, y] = paint(ctx, world, field, (wx, wy) => [(wx + m) * k, (wy + m) * k], W);
      keep(size);
      frame.replaceChildren(cv, h('i', { class: 'drop-spot', style: `left:${(x / W) * 100}%;top:${(y / H) * 100}%` }));
      el.classList.add('drawn');
    },
  };
}
