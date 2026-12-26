// Set pieces that tell what happened without words — a crashed dropship with its gouge, an abandoned convoy, a barricaded
// street, a burned bus, a sandbag last stand, a filling station —, the landmarks of the open country (landmarks.js) and the
// night-specific pieces: the landing pad, the canyon ridges with nest pockets, the mine mouth, the defence's walls (stronghold.js).
import { SETPIECES, ROADS, COUNTRY } from '../../config/worldgen.js';
import { MAP_RULES } from '../../config/maps.js';
import { TAU, lerp } from '../../core/math.js';
import { M, maskAt, inArena } from './context.js';
import { pave } from './surface.js';
import { ANYWHERE, OFF_ROAD, place, makeObstacle, commitObstacle, addDecor, strew } from './place.js';
import { findSpot } from './plan.js';
import { cliff, cliffRow } from './cliffs.js';
import { roomAt } from './country.js';
import { stronghold } from './stronghold.js';
import { chapel, mast, battery, depot, orchard, turbines, drill, wreckfield } from './landmarks.js';
import { polyLength, alongPoly } from './grid.js';
import { frame, lineOf, addCar, xy } from './settlements/common.js';

/** Crashed dropship: hull, torn wing and tail, a gouge ploughed behind it, spilled cargo and the crew. */
function dropship(ctx, x, y, rot) {
  const rng = ctx.rng, D = SETPIECES.dropship, group = ctx.groupSeq++, at = frame(x, y, rot);
  const [hw, hh, ht] = D.hull, [ww, wh, wt] = D.wing, [tw, th, tt] = D.tail;
  for (let u = 0; u < D.trail; u += 40) {
    const [gx, gy] = at(-hw - u, Math.sin(u / 90) * 10), w = lerp(hh * 0.9, 12, u / D.trail);
    pave(ctx, gx, gy, rot, 24, w, 0, 'dirt');
    if (rng.chance(0.5)) addDecor(ctx, rng.pick(['debris', 'rubble', 'debris']), gx + rng.range(-30, 30), gy + rng.range(-30, 30), rng.next() * TAU);
  }
  place(ctx, 'wreck', { ...xy(at(0, 0)), rot, hw, hh, height: ht, group }, ANYWHERE);
  place(ctx, 'wreck', { ...xy(at(hw * 0.4, hh + wh + 60)), rot: rot - 0.7, hw: ww, hh: wh, height: wt, group }, ANYWHERE);
  place(ctx, 'wreck', { ...xy(at(-hw - tw - 150, -hh - 40)), rot: rot + 1.1, hw: tw, hh: th, height: tt, group }, ANYWHERE);
  for (let k = 0, n = rng.int(...D.crates); k < n; k++) {
    place(ctx, 'crate', { ...xy(at(rng.range(hw + 80, hw + 260), rng.range(-160, 160))), rot: rng.next() * TAU }, ANYWHERE);
  }
  for (let k = 0; k < 4; k++) addDecor(ctx, 'barrel', ...at(rng.range(-hw, hw), hh + rng.range(20, 50)), rng.next() * TAU);
  for (let k = 0; k < 2; k++) addDecor(ctx, 'skeleton', ...at(rng.range(hw, hw + 90), rng.range(-60, 60)), rng.next() * TAU);
  addDecor(ctx, 'cable', ...at(hw * 0.2, -hh - 30), rot + 0.4, { len: 140, scale: 1 });
}

/** A ring of sandbags with one opening, the defenders' bones and their spent supplies, a wreck beside it. */
function lastStand(ctx, x, y) {
  const rng = ctx.rng, L = SETPIECES.laststand, group = ctx.groupSeq++, open = rng.next() * TAU;
  for (let k = 0; k < L.sandbags; k++) {
    const a = open + L.gapArc / 2 + (k + 0.5) * ((TAU - L.gapArc) / L.sandbags);
    place(ctx, 'sandbag', {
      x: x + Math.cos(a) * L.radius, y: y + Math.sin(a) * L.radius, rot: a + Math.PI / 2,
      hw: (L.radius * (TAU - L.gapArc)) / L.sandbags / 2 + 2, group,
    }, ANYWHERE);
  }
  strew(ctx, ['skeleton'], rng.int(...L.skeletons), x, y, 50, 50);
  strew(ctx, ['barrel', 'debris', 'tire', 'rubble'], 6, x, y, 70, 70);
  place(ctx, 'wreck', {
    x: x + Math.cos(open + Math.PI) * (L.radius + 140), y: y + Math.sin(open + Math.PI) * (L.radius + 140), rot: rng.next() * TAU, hw: 46,
    hh: 30, height: 60,
  }, OFF_ROAD);
}

/** Pick a stretch of a road away from keep-outs; returns {x, y, tx, ty} or null. */
function roadSpot(ctx, rd, need) {
  const cum = polyLength(rd.pts), total = cum[cum.length - 1], rng = ctx.rng;
  for (let t = 0; t < 30; t++) {
    const s = rng.range(0.1, 0.9) * total, p = alongPoly(rd.pts, cum, s), q = alongPoly(rd.pts, cum, s + need);
    if (!inArena(ctx, p.x, p.y, 150) || !inArena(ctx, q.x, q.y, 150)) continue;
    if (maskAt(ctx, p.x, p.y) & M.KEEP || maskAt(ctx, q.x, q.y) & M.KEEP) continue;
    return { s, cum };
  }
  return null;
}

/** Abandoned convoy: trucks and cars stopped nose to tail in one lane, some burned out, people who never got out. */
function convoy(ctx, rd) {
  const rng = ctx.rng, C = SETPIECES.convoy, n = rng.int(...C.vehicles), spot = roadSpot(ctx, rd, n * 110);
  if (!spot) return;
  const group = ctx.groupSeq++, lane = rd.half * 0.45;
  let s = spot.s;
  for (let k = 0; k < n; k++) {
    const p = alongPoly(rd.pts, spot.cum, s), rot = Math.atan2(p.ty, p.tx) + rng.range(-0.18, 0.18);
    const x = p.x - p.ty * lane, y = p.y + p.tx * lane, roll = rng.next();
    let o;
    if (rng.chance(C.burned)) o = place(ctx, 'wreck', { x, y, rot, hw: 38, hh: 14, height: 26, group }, ANYWHERE);
    else if (roll < 0.4) o = place(ctx, 'truck', { x, y, rot, style: rng.pick(['cargo', 'military', 'tanker']), group }, ANYWHERE);
    else if (roll < 0.55) o = place(ctx, 'bus', { x, y, rot, group }, ANYWHERE);
    else o = addCar(ctx, x, y, rot, { group, skeleton: C.skeletons });
    const half = o ? o.hw : 30;
    if (o && rng.chance(C.skeletons * 0.5)) addDecor(ctx, 'skeleton', x + p.ty * 40, y - p.tx * 40, rng.next() * TAU);
    if (rng.chance(0.6)) addDecor(ctx, rng.pick(['debris', 'tire', 'cone', 'barrel']), x - p.ty * (lane + 30), y + p.tx * (lane + 30), rng.next() * TAU);
    s += half * 2 + rng.range(...C.spacing);
  }
}

/** A street closed by cars, sandbags and barriers with one lane left open. */
function barricade(ctx, rd, sp) {
  const rng = ctx.rng, B = SETPIECES.barricade, cum = polyLength(rd.pts), total = cum[cum.length - 1];
  const near = sp.near === 'player' && ctx.anchors.player;
  let best = null;
  for (let t = 0; t < 20; t++) {
    const s = rng.range(0.15, 0.85) * total, p = alongPoly(rd.pts, cum, s);
    if (!inArena(ctx, p.x, p.y, 150) || maskAt(ctx, p.x, p.y) & M.KEEP) continue;
    const d = near ? Math.hypot(p.x - near[0], p.y - near[1]) : 0;
    if (!best || d < best.d) best = { p, d };
  }
  if (!best) return;
  const { p } = best, nx = -p.ty, ny = p.tx, reach = rd.half + (rd.sidewalk || 0), openSide = rng.chance(0.5) ? 1 : -1, group = ctx.groupSeq++;
  const a = -reach + (openSide < 0 ? B.openLane : 0), b = reach - (openSide > 0 ? B.openLane : 0);
  lineOf(ctx, 'sandbag', p.x + nx * a, p.y + ny * a, p.x + nx * b, p.y + ny * b, { group, seg: 60, place: ANYWHERE });
  const cars = rng.int(...B.cars);
  for (let k = 0; k < cars; k++) {
    const t = lerp(a, b, (k + 0.5) / cars);
    addCar(ctx, p.x + nx * t + p.tx * 30, p.y + ny * t + p.ty * 30, Math.atan2(ny, nx) + rng.range(-0.2, 0.2), { group, place: ANYWHERE });
  }
  for (let k = 0; k < 5; k++) {
    addDecor(
      ctx, rng.pick(['cone', 'barrel', 'sign', 'debris']), p.x + nx * rng.range(-reach, reach) - p.tx * rng.range(20, 60),
      p.y + ny * rng.range(-reach, reach) - p.ty * rng.range(20, 60), rng.next() * TAU
    );
  }
}

/** A burned-out bus slewed across a street lane. */
function burnedBus(ctx, rd) {
  const rng = ctx.rng, spot = roadSpot(ctx, rd, 120);
  if (!spot) return;
  const p = alongPoly(rd.pts, spot.cum, spot.s), x = p.x - p.ty * rd.half * 0.3, y = p.y + p.tx * rd.half * 0.3;
  if (!place(ctx, 'bus', { x, y, rot: Math.atan2(p.ty, p.tx) + rng.range(-0.35, 0.35) }, ANYWHERE)) return;
  strew(ctx, ['debris', 'tire', 'rubble'], rng.int(...SETPIECES.bus.debris), x, y, 90, 60);
  addDecor(ctx, 'skeleton', x + p.tx * 70, y + p.ty * 70, rng.next() * TAU);
}

/** A filling station beside a country road, with its tank, the last cars at the pumps and a billboard. */
function fuelStop(ctx, rd) {
  const rng = ctx.rng, F = SETPIECES.fuelstop;
  for (let t = 0; t < F.tries; t++) {
    const spot = roadSpot(ctx, rd, 200);
    if (!spot) return;
    const p = alongPoly(rd.pts, spot.cum, spot.s), side = rng.chance(0.5) ? 1 : -1, rot = Math.atan2(p.ty, p.tx) + (side > 0 ? 0 : Math.PI);
    const at = frame(p.x, p.y, rot), off = rd.half + F.off;
    if (!place(ctx, 'gasstation', { ...xy(at(0, off)), rot, hw: 88, hh: 54 }, OFF_ROAD)) continue;
    pave(ctx, ...at(0, off), rot, 170, F.off - 4, 0, 'concrete');
    place(ctx, 'tank', { ...xy(at(200, off + 30)), r: 42, style: 'fuel' }, OFF_ROAD);
    place(ctx, 'kiosk', { ...xy(at(-190, off + 20)), rot }, OFF_ROAD);
    place(ctx, 'billboard', { ...xy(at(-330, off)), rot, style: 'ad' }, OFF_ROAD);
    addCar(ctx, ...at(30, rd.half + 30), rot, { place: OFF_ROAD });
    addDecor(ctx, 'sign', ...at(130, rd.half + 20), rot);
    for (const u of [-120, 120]) addDecor(ctx, 'lamp', ...at(u, rd.half + 14), rot);
    strew(ctx, ['barrel', 'trash', 'tire'], 5, ...at(0, off + 40), 170, 60);
    return;
  }
}

/** Road choice for a recipe set piece: `on` index into the recipe-made roads, else a street (in a settlement if wanted). */
function pickRoad(ctx, sp, street) {
  const legs = ctx.roads.filter((r) => r.leg && !r.convoy);
  if (sp.on !== undefined) {
    const leg = ctx.legs[sp.on], rd = ctx.roads.find((r) => r.leg === leg && !r.convoy);
    if (rd) return rd;
  }
  const pool = street ? ctx.roads.filter((r) => r.site && r.kind === 'street') : legs;
  return pool.length ? ctx.rng.pick(pool) : legs.length ? ctx.rng.pick(legs) : null;
}

/** Set pieces that stand in the open: build(ctx, x, y, rot) and the radius they need. */
const OPEN = {
  dropship: { build: dropship, r: 300 }, laststand: { build: lastStand, r: 200 }, chapel: { build: chapel, r: 230 }, mast: { build: mast, r: 230 },
  battery: { build: battery, r: 270 }, depot: { build: depot, r: 300 }, orchard: { build: orchard, r: 420 }, turbines: { build: turbines, r: 460 },
  drill: { build: drill, r: 250 }, wreckfield: { build: wreckfield, r: 380 },
};
/** Set pieces on a road: build(ctx, road, sp); `street` ones look for a street of a settlement first. */
const ROADSIDE = {
  convoy: { build: convoy },
  barricade: { build: barricade, street: true },
  bus: { build: burnedBus, street: true },
  fuelstop: { build: fuelStop },
};

/** An open spot of radius r, as far as possible from everything else there is to see (`seen`, [x, y] each). */
function openSpot(ctx, r, seen) {
  const cap = COUNTRY.room, bad = M.KEEP | M.WATER | M.ROAD | M.SITE | M.FIELD | M.PAVED;
  const free = (x, y) => !(maskAt(ctx, x, y) & bad) && roomAt(ctx, x, y) > r && seen.every(([sx, sy]) => Math.hypot(sx - x, sy - y) > r * 2);
  return findSpot(ctx, r + 100, free, {
    score: (x, y) => Math.min(cap, roomAt(ctx, x, y), ...seen.map(([sx, sy]) => Math.hypot(sx - x, sy - y))) + ctx.rng.next() * COUNTRY.chance,
  });
}

/** Landmarks for the open country, one per COUNTRY.landmark of arena, no kind twice before all have been used. */
function pickLandmarks(ctx) {
  const kinds = (ctx.recipe.country !== false && COUNTRY.landmarks[ctx.biomeId]) || [], out = [];
  for (let n = kinds.length && Math.round((ctx.w * ctx.h) / COUNTRY.landmark), pool = []; out.length < n;) {
    if (!pool.length) pool = kinds.slice();
    out.push({ kind: pool.splice(ctx.rng.int(0, pool.length - 1), 1)[0] });
  }
  return out;
}

/** Place the recipe's set pieces and the landmarks of the country around them. */
export function* placeSetpieces(ctx) {
  const seen = [];
  for (const sp of [...(ctx.recipe.setpieces || []), ...pickLandmarks(ctx)]) {
    yield;
    const open = OPEN[sp.kind], side = ROADSIDE[sp.kind];
    if (open) {
      const at = sp.at ? [sp.at[0] * ctx.w, sp.at[1] * ctx.h] : openSpot(ctx, open.r, seen);
      if (!at) continue;
      seen.push(at);
      open.build(ctx, ...at, sp.rot ?? ctx.rng.next() * TAU);
    } else {
      const rd = pickRoad(ctx, sp, side.street);
      if (rd) side.build(ctx, rd, sp);
    }
  }
}

// ---------- night specials ----------

/** Night 1: a concrete landing pad around the start with lamps and a ring of cargo with lanes between. */
function landingPad(ctx, def) {
  const rng = ctx.rng, [px, py] = ctx.anchors.player;
  pave(ctx, px, py, 0, 0, 0, def.r, 'concrete', M.PAVED);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    addDecor(ctx, 'lamp', px + Math.cos(a) * (def.r - 12), py + Math.sin(a) * (def.r - 12), a);
    addDecor(ctx, 'cone', px + Math.cos(a + 0.3) * (def.r + 10), py + Math.sin(a + 0.3) * (def.r + 10), a);
  }
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU + rng.range(-0.15, 0.15), d = MAP_RULES.startClear + rng.range(80, 160);
    if (rng.chance(0.65)) {
      place(ctx, 'container', {
        x: px + Math.cos(a) * d, y: py + Math.sin(a) * d, rot: a + Math.PI / 2 + rng.range(-0.3, 0.3),
        style: rng.pick(['blue', 'white', 'rust']),
      }, OFF_ROAD);
    } else {
      for (let j = 0, g = ctx.groupSeq++; j < 3; j++) {
        place(ctx, 'crate', { x: px + Math.cos(a) * d + j * 34, y: py + Math.sin(a) * d, rot: 0, hw: 17, hh: 17, group: g }, OFF_ROAD);
      }
    }
  }
}

/** Night 3: cliff ridges splitting the canyon into corridors with passes, and cliff pockets around the nests. */
function canyon(ctx, def) {
  const rng = ctx.rng;
  for (const ridge of def.ridges) cliffRow(ctx, ridge.map(([u, v]) => [u * ctx.w, v * ctx.h]), def.cliffR, { gaps: def.gaps });
  const [px, py] = ctx.anchors.player;
  for (const [nx, ny] of ctx.anchors.nests || []) {
    const face = Math.atan2(py - ny, px - nx), group = ctx.groupSeq++, R = def.pocketR, step = ((def.cliffR[0] + def.cliffR[1]) / 2) * 1.2;
    for (let a = def.pocketOpen / 2; a < TAU - def.pocketOpen / 2; a += step / R) {
      const x = nx + Math.cos(face + a) * R, y = ny + Math.sin(face + a) * R;
      if (inArena(ctx, x, y, -200)) cliff(ctx, x, y, rng.range(...def.cliffR), group);
    }
  }
}

/** Night 5: the mine mouth cut into the north edge (fixed). */
function mineMouth(ctx, def) {
  const o = makeObstacle(ctx, 'minemouth', { x: def.at[0] * ctx.w, y: def.at[1] * ctx.h, rot: 0 });
  commitObstacle(ctx, o);
  ctx.fixed.add(o);
  pave(ctx, o.x, o.y + o.hh + 120, 0, o.hw * 0.7, 140, 0, 'gravel');
  for (let k = 0; k < 6; k++) addDecor(ctx, k % 2 ? 'lamp' : 'barrel', o.x + (k - 2.5) * 90, o.y + o.hh + 40, 0);
}

/** A long ore conveyor in runs with walkable gaps between them, on lamp-lit supports. */
function conveyorLine(ctx, pts) {
  const C = SETPIECES.conveyor, P = pts.map(([u, v]) => [u * ctx.w, v * ctx.h]), cum = polyLength(P), total = cum[cum.length - 1];
  let s = 0, group = ctx.groupSeq++, n = 0;
  while (s < total) {
    const a = alongPoly(P, cum, s), b = alongPoly(P, cum, Math.min(total, s + C.seg)), len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > 30) {
      place(ctx, 'conveyor', {
        x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, rot: Math.atan2(b.y - a.y, b.x - a.x), hw: len / 2 + 1, hh: 13, group,
      }, OFF_ROAD);
    }
    s += C.seg;
    if (++n % C.run === 0) { addDecor(ctx, 'lamp', b.x, b.y, 0); s += C.gap; group = ctx.groupSeq++; }
  }
}

/** Mesas standing in a badlands arena. */
function mesas(ctx, n) {
  for (let k = 0, t = 0; k < n && t < n * 12; t++) {
    const x = ctx.rng.range(200, ctx.w - 200), y = ctx.rng.range(200, ctx.h - 200);
    if (place(ctx, 'mesa', { x, y, style: ctx.biome.nature.rock }, { forbid: M.WATER | M.ROAD | M.KEEP | M.SITE, gap: ROADS.half.street * 3 })) k++;
  }
}

/** Place the recipe's special pieces (before settlements fill in). */
export function placeSpecials(ctx) {
  const sp = ctx.recipe.special || {};
  if (sp.landingPad) landingPad(ctx, sp.landingPad);
  if (sp.canyon) canyon(ctx, sp.canyon);
  if (sp.minemouth) mineMouth(ctx, sp.minemouth);
  if (sp.mesas) mesas(ctx, sp.mesas);
  if (sp.conveyor) conveyorLine(ctx, sp.conveyor);
  if (sp.stronghold) stronghold(ctx);
}
