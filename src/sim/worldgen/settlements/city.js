// City: a street grid with avenues, blocks split into lots (shared walls or walkable alleys), a highrise core, apartment
// and office rings, low-rise edges, plazas, parks, parking lots, bus stops, billboards and traffic lights. A metro city runs
// past the arena edge into the flat band outside so the skyline continues (those blocks are scenery only).
import { CITY, ROADS, OBSTACLE_SIZE, RELIEF } from '../../../config/worldgen.js';
import { borderCrossings } from '../water.js';
import { M, inArena } from '../context.js';
import { addStreet } from '../roads.js';
import { pave } from '../surface.js';
import { ANYWHERE, OFF_ROAD, makeObstacle, canPlace, commitObstacle, place, addDecor } from '../place.js';
import { polyDist } from '../grid.js';
import { frame, addCar, xy } from './common.js';

const SW = ROADS.sidewalk;

/** Grid line offsets from -ext to ext with block widths from CITY.block plus the street gap at each line. */
function lines(rng, ext, gap) {
  const out = [];
  let u = -rng.range(...CITY.block) / 2 - gap / 2;
  while (u > -ext) u -= rng.range(...CITY.block) + gap;
  for (; u < ext; u += rng.range(...CITY.block) + gap) out.push(u);
  return out;
}

/** Is a world point within the city bounds? */
function inBounds(site, ctx, x, y) {
  if (site.metro) return x > -site.band && y > -site.band && x < ctx.w + site.band && y < ctx.h + site.band;
  return Math.hypot(x - site.x, y - site.y) < site.r;
}

/** Longest run of resampled points inside bounds (and off water for plain streets). */
function clipLine(site, ctx, a, b, avenue) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 40), runs = [];
  let run = [];
  for (let k = 0; k <= n; k++) {
    const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n;
    const ok = inBounds(site, ctx, x, y) && (avenue || !ctx.rivers.some((rv) => polyDist(rv.pts, x, y) < rv.half + 70));
    if (ok) run.push([x, y]);
    else if (run.length) { runs.push(run); run = []; }
  }
  if (run.length) runs.push(run);
  return runs.filter((r) => r.length > 2);
}

/** Plan streets, avenues and blocks. */
export function* plan(site, ctx) {
  const rng = ctx.rng, C = CITY;
  site.metro = ctx.biomeId === 'metro' && site.main;
  site.band = C.outsideBand;
  const base = site.metro ? Math.round(site.axis / (Math.PI / 2)) * (Math.PI / 2) : site.axis;
  const rot = base + rng.range(...C.rot), at = frame(site.x, site.y, rot), ext = site.metro ? Math.hypot(ctx.w, ctx.h) / 2 + C.outsideBand : site.r;
  const sGap = 2 * (C.streetHalf + SW), us = lines(rng, ext, sGap), vs = lines(rng, ext, sGap);
  const mid = (arr) => arr.reduce((m, v, i) => (Math.abs(v) < Math.abs(arr[m]) ? i : m), 0);
  const avenue = (arr, i) => (i - mid(arr)) % C.avenueEvery === 0;
  Object.assign(site, { at, frameRot: rot, blocks: [], us, vs });
  for (const [list, alongU] of [[us, false], [vs, true]]) {
    for (const [i, c] of list.entries()) {
      yield;
      const av = avenue(list, i), half = av ? C.avenueHalf : C.streetHalf;
      const a = alongU ? at(-ext, c) : at(c, -ext), b = alongU ? at(ext, c) : at(c, ext);
      for (const run of clipLine(site, ctx, a, b, av)) {
        const rd = addStreet(ctx, 'street', run, { half, sidewalk: SW, site });
        rd.avenue = av;
        if (av) site.ports.push(run[0], run[run.length - 1]);
        if (av && i === mid(list) && alongU) site.chord = [run[0], run[run.length - 1]];
        if (site.metro && av && Math.abs(i - mid(list)) <= 1) exitAvenue(ctx, rd);
      }
    }
  }
  for (let i = 1; i < us.length; i++) {
    yield;
    for (let j = 1; j < vs.length; j++) {
      const hu = (us[i] - us[i - 1]) / 2, hv = (vs[j] - vs[j - 1]) / 2;
      const gu = (avenue(us, i - 1) ? C.avenueHalf : C.streetHalf) + SW, gu2 = (avenue(us, i) ? C.avenueHalf : C.streetHalf) + SW;
      const gv = (avenue(vs, j - 1) ? C.avenueHalf : C.streetHalf) + SW, gv2 = (avenue(vs, j) ? C.avenueHalf : C.streetHalf) + SW;
      const u0 = us[i - 1] + gu, u1 = us[i] - gu2, v0 = vs[j - 1] + gv, v1 = vs[j] - gv2;
      const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, [x, y] = at(cu, cv);
      if (u1 - u0 < 120 || v1 - v0 < 120 || !inBounds(site, ctx, x, y)) continue;
      const wet = ctx.rivers.some((rv) => polyDist(rv.pts, x, y) < rv.half + Math.min(hu, hv));
      site.blocks.push({ cu, cv, bw: u1 - u0, bh: v1 - v0, x, y, riverside: wet });
    }
  }
  site.pads.push({ x: site.x, y: site.y, r: site.metro ? ext : site.r, blend: 1 });
}

/** A metro avenue that crosses the arena border keeps going out through a mountain pass. */
function exitAvenue(ctx, rd) {
  for (const e of borderCrossings(ctx, rd.pts)) {
    ctx.passes.push({ ...e, half: RELIEF.passWidth });
    const atStart = Math.hypot(rd.pts[0][0] - e.x, rd.pts[0][1] - e.y) < Math.hypot(rd.pts[rd.pts.length - 1][0] - e.x, rd.pts[rd.pts.length - 1][1] - e.y);
    const end = atStart ? rd.pts[0] : rd.pts[rd.pts.length - 1], tail = [];
    for (let s = 100; s <= ROADS.exitOut + (e.dy > 0.7 ? ctx.onward : 0); s += 100) tail.push([end[0] + e.dx * s, end[1] + e.dy * s]);
    rd.pts = atStart ? [...tail.reverse(), ...rd.pts] : [...rd.pts, ...tail];
  }
}

/** District 0 (core) .. 2 (edge) by normalised distance from the centre. */
function district(site, ctx, b) {
  const R = site.metro ? Math.min(ctx.w, ctx.h) / 2 : site.r;
  const d = Math.hypot(b.x - site.x, b.y - site.y) / R;
  return d < CITY.core ? 0 : d < CITY.mid ? 1 : 2;
}

/** Build every block by its use. */
export function* build(site, ctx) {
  const rng = ctx.rng, C = CITY, a = ctx.anchors;
  const special = [a.player, ...Object.values(a.structures || {})];
  for (const b of site.blocks) {
    const scenery = !inArena(ctx, b.x, b.y, -40);
    const hit = special.some((p) => Math.abs(rel(site, p)[0] - b.cu) < b.bw / 2 + 60 && Math.abs(rel(site, p)[1] - b.cv) < b.bh / 2 + 60);
    const dist = district(site, ctx, b), roll = rng.next();
    if (hit) plaza(site, ctx, b, true);
    else if (b.riverside) park(site, ctx, b);
    else if (scenery) lots(site, ctx, b, dist, true);
    else if (dist > 0 && roll < C.park) park(site, ctx, b);
    else if (roll < C.park + C.plaza) plaza(site, ctx, b, false);
    else if (dist > 0 && roll < C.park + C.plaza + C.parking) parking(site, ctx, b);
    else lots(site, ctx, b, dist, false);
    yield;
  }
  yield* furniture(site, ctx);
}

/** World point -> city frame (u, v). */
function rel(site, [x, y]) {
  const c = Math.cos(site.frameRot), s = Math.sin(site.frameRot), dx = x - site.x, dy = y - site.y;
  return [dx * c + dy * s, -dx * s + dy * c];
}

/** Recursive lot split of a block rectangle [u0, v0, u1, v1]; leaves get a building each. */
function split(rng, r, depth, out) {
  const w = r[2] - r[0], h = r[3] - r[1];
  if (depth <= 0 || (w < CITY.minLot && h < CITY.minLot)) { out.push(r); return; }
  const alley = rng.chance(0.35) ? CITY.alley : 0, alongU = w > h;
  const L = alongU ? w : h, t = rng.range(0.38, 0.62) * L;
  if (L - alley < 160) { out.push(r); return; }
  const a = alongU ? [r[0], r[1], r[0] + t - alley / 2, r[3]] : [r[0], r[1], r[2], r[1] + t - alley / 2];
  const b = alongU ? [r[0] + t + alley / 2, r[1], r[2], r[3]] : [r[0], r[1] + t + alley / 2, r[2], r[3]];
  split(rng, a, depth - 1, out);
  split(rng, b, depth - 1, out);
}

const KIND_BY_DISTRICT = [['highrise', 'highrise', 'building'], ['apartment', 'building', 'apartment', 'shop'], ['house', 'apartment', 'shop', 'building']];

/** Buildings on split lots; edge lots step back from the street by a setback, inner edges share walls. */
function lots(site, ctx, b, dist, scenery) {
  const rng = ctx.rng, C = CITY, rot = site.frameRot, group = ctx.groupSeq++, setback = dist === 0 ? C.coreSetback : rng.range(...C.setback);
  const rect = [b.cu - b.bw / 2 + setback, b.cv - b.bh / 2 + setback, b.cu + b.bw / 2 - setback, b.cv + b.bh / 2 - setback], out = [];
  split(rng, rect, rng.int(...C.splitDepth) + (dist === 2 ? 1 : 0), out);
  const kinds = dist === 1 && rng.chance(C.midHighrise) ? KIND_BY_DISTRICT[0] : KIND_BY_DISTRICT[dist];
  for (const r of out) {
    let kind = rng.pick(kinds);
    const hw = (r[2] - r[0]) / 2, hh = (r[3] - r[1]) / 2;
    if (kind === 'house' && (hw > 80 || hh > 70)) kind = 'building';
    if (kind === 'shop' && (hw > 70 || hh > 55)) kind = 'apartment';
    const size = OBSTACLE_SIZE[kind];
    const height = kind === 'highrise' ? rng.range(...size.h) * (dist === 0 ? 1 : 0.6) : rng.range(...size.h);
    const style = kind === 'highrise' ? rng.pick(C.highriseStyles) : kind === 'apartment' ? rng.pick(C.apartmentStyles)
      : kind === 'building' ? rng.pick(C.buildingStyles) : undefined;
    const [x, y] = site.at((r[0] + r[2]) / 2, (r[1] + r[3]) / 2);
    const o = makeObstacle(ctx, kind, { x, y, rot, hw, hh, height, style, group });
    if (canPlace(ctx, o, { outside: true })) commitObstacle(ctx, o);
  }
  if (!scenery && rng.chance(C.billboard) && dist > 0) {
    const [x, y] = site.at(b.cu, b.cv - b.bh / 2 - 4);
    place(ctx, 'billboard', { x, y, rot, style: rng.pick(['ad', 'ad', 'colony']) }, ANYWHERE);
  }
}

/** Concrete plaza with trees, benches, lamps, a kiosk and a billboard (or an open square around an anchor). */
function plaza(site, ctx, b, open) {
  const rng = ctx.rng, rot = site.frameRot;
  pave(ctx, b.x, b.y, rot, b.bw / 2 + SW, b.bh / 2 + SW, 0, 'concrete', M.PAVED);
  const pt = (fu, fv) => site.at(b.cu + fu * b.bw / 2, b.cv + fv * b.bh / 2);
  for (const [fu, fv] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) {
    place(ctx, 'tree', { ...xy(pt(fu, fv)), style: 'broad' });
    addDecor(ctx, 'bench', ...pt(fu * 0.55, fv * 0.8), rot);
    addDecor(ctx, 'lamp', ...pt(fu * 0.5, fv * 0.5), rot);
    addDecor(ctx, 'flowers', ...pt(fu * 0.7, fv * 0.65), rng.next() * 6);
  }
  if (open) return;
  place(ctx, 'kiosk', { ...xy(pt(0.3, 0)), rot });
  addDecor(ctx, 'trash', ...pt(0.42, 0.1), 0);
  if (rng.chance(0.6)) place(ctx, 'billboard', { ...xy(pt(-0.2, 0.9)), rot, style: 'colony' });
}

/** Park: grass with scattered trees and bushes, crossing paths, benches and lamps. */
function park(site, ctx, b) {
  const rng = ctx.rng, rot = site.frameRot;
  pave(ctx, b.x, b.y, rot, b.bw / 2, b.bh / 2, 0, 'grass', M.PAVED);
  pave(ctx, b.x, b.y, rot, b.bw / 2, 12, 0, 'gravel');
  pave(ctx, b.x, b.y, rot, 12, b.bh / 2, 0, 'gravel');
  for (let k = 0; k < 14; k++) {
    const u = b.cu + rng.range(-0.45, 0.45) * b.bw, v = b.cv + rng.range(-0.45, 0.45) * b.bh;
    if (Math.abs(u - b.cu) < 60 || Math.abs(v - b.cv) < 60) continue;
    place(ctx, rng.chance(0.7) ? 'tree' : 'bush', {
      ...xy(site.at(u, v)), style: rng.chance(0.7) ? rng.pick(['broad', 'birch']) : 'green',
    }, OFF_ROAD);
  }
  for (const s of [-1, 1]) {
    addDecor(ctx, 'bench', ...site.at(b.cu + s * 40, b.cv + 24), rot);
    addDecor(ctx, 'lamp', ...site.at(b.cu + s * 30, b.cv - 20), rot);
    addDecor(ctx, 'flowers', ...site.at(b.cu + s * 80, b.cv - 30), 0);
  }
}

/** Parking lot: rows of cars nose to nose with drive aisles, lamps and cones. */
function parking(site, ctx, b) {
  const rng = ctx.rng, rot = site.frameRot;
  pave(ctx, b.x, b.y, rot, b.bw / 2, b.bh / 2, 0, 'asphalt', M.PAVED);
  for (let v = b.cv - b.bh / 2 + 34; v < b.cv + b.bh / 2 - 30; v += 112 + 44) {
    const group = ctx.groupSeq++;
    for (let u = b.cu - b.bw / 2 + 24; u < b.cu + b.bw / 2 - 20; u += 25) {
      if (rng.chance(0.4)) continue;
      addCar(ctx, ...site.at(u, v), rot + Math.PI / 2 + rng.range(-0.04, 0.04), { group });
    }
    addDecor(ctx, 'lamp', ...site.at(b.cu, v + 60), rot);
  }
  for (let k = 0; k < 3; k++) addDecor(ctx, 'cone', ...site.at(b.cu + rng.range(-0.4, 0.4) * b.bw, b.cv + rng.range(-0.4, 0.4) * b.bh), rng.next() * 6);
}

/** Traffic lights, hydrants, trash, bus stops and parked cars along the city streets. */
function* furniture(site, ctx) {
  const rng = ctx.rng, rot = site.frameRot, C = CITY;
  for (const u of site.us) {
    yield;
    for (const v of site.vs) {
      const [x, y] = site.at(u, v);
      if (!inArena(ctx, x, y, 40)) continue;
      const off = C.streetHalf + SW * 0.5;
      addDecor(ctx, 'trafficlight', ...site.at(u + off, v + off), rot);
      addDecor(ctx, 'trafficlight', ...site.at(u - off, v - off), rot + Math.PI);
      if (rng.chance(0.5)) addDecor(ctx, 'hydrant', ...site.at(u + off + 30, v - off), rot);
      if (rng.chance(0.4)) addDecor(ctx, 'trash', ...site.at(u - off - 40, v + off), rot);
    }
  }
  for (const rd of ctx.roads) {
    if (rd.site !== site) continue;
    yield;
    const parkOff = rd.half - 13;
    for (let i = 1; i < rd.pts.length; i += 2) {
      const [ax, ay] = rd.pts[i - 1], [bx, by] = rd.pts[i], r = Math.atan2(by - ay, bx - ax);
      if (!inArena(ctx, ax, ay, 60)) continue;
      const side = rng.chance(0.5) ? 1 : -1, nx = -Math.sin(r) * side, ny = Math.cos(r) * side;
      if (rng.chance(C.parkedCar)) addCar(ctx, ax + nx * parkOff, ay + ny * parkOff, r + rng.range(-0.04, 0.04));
      else if (rd.avenue && rng.chance(C.busStop * 0.3)) {
        const off = rd.half + SW * 0.5;
        addDecor(ctx, 'sign', ax + nx * off, ay + ny * off, r);
        addDecor(ctx, 'bench', ax + nx * (off + 6) + Math.cos(r) * 20, ay + ny * (off + 6) + Math.sin(r) * 20, r);
      }
    }
  }
}

