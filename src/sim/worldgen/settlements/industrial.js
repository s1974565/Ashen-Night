// Industrial estate: fenced lots along a main street — warehouses with loading yards, a factory with chimneys and pipe
// racks, an explosive tank farm (chains!), a container yard under gantry cranes, a rail yard with trains of wagons — and a
// line of power pylons. A refinery estate swaps the plant for a refinery and doubles the tanks.
import { INDUSTRIAL, ROADS, OBSTACLE_SIZE } from '../../../config/worldgen.js';
import { M } from '../context.js';
import { addStreet } from '../roads.js';
import { pave } from '../surface.js';
import { ANYWHERE, OFF_ROAD, place, compound, commitCompound, addDecor } from '../place.js';
import { frame, lineOf, addCar, xy } from './common.js';

const SW = ROADS.sidewalk;
const USES = ['warehouse', 'factory', 'tanks', 'containers', 'railyard', 'warehouse'];
const STYLES_WAGON = ['box', 'tanker', 'hopper', 'flat'];

/** Plan the main street, cross streets and lots. */
export function plan(site, ctx) {
  const rng = ctx.rng, I = INDUSTRIAL, rot = site.axis, at = frame(site.x, site.y, rot);
  const lw = rng.range(...I.lot[0]), lh = rng.range(...I.lot[1]), gap = 2 * (ROADS.half.street + SW);
  const cols = Math.max(2, Math.min(4, Math.floor((2 * site.r) / (2 * lw + gap))));
  const total = cols * 2 * lw + (cols - 1) * gap, vOff = ROADS.half.street + SW + lh;
  Object.assign(site, { at, frameRot: rot, lots: [] });
  const ext = total / 2 + 120;
  site.main = addStreet(ctx, site.through === 'highway' ? 'highway' : 'street', [at(-ext, 0), at(ext, 0)], { site, sidewalk: SW });
  site.chord = [at(-ext, 0), at(ext, 0)];
  site.ports.push(...site.chord);
  const uses = site.def.refinery ? ['factory', 'tanks', 'tanks', 'containers', 'railyard', 'warehouse'] : USES.slice();
  for (let i = 0; i < cols; i++) {
    const cu = -total / 2 + lw + i * (2 * lw + gap);
    if (i > 0) {
      const u = cu - lw - gap / 2;
      addStreet(ctx, 'street', [at(u, -2 * vOff), at(u, 2 * vOff)], { site, sidewalk: SW });
    }
    for (const side of [-1, 1]) {
      const k = site.lots.length;
      const [next] = uses.splice(k === 0 && site.def.refinery ? 0 : rng.int(0, uses.length - 1), 1);
      const use = next || rng.pick(['warehouse', 'containers', 'tanks']);
      site.lots.push({ cu, cv: side * vOff, hw: lw, hh: lh, side, use });
    }
  }
  for (const lot of site.lots) {
    if (lot.use !== 'railyard') continue;
    lot.tracks = [];
    for (let k = 0, n = rng.int(...I.tracks); k < n; k++) {
      const v = lot.cv - lot.hh + 50 + k * I.trackStep;
      if (v > lot.cv + lot.hh - 40) break;
      lot.tracks.push(v);
      addStreet(ctx, 'rail', [at(lot.cu - lot.hw - 60, v), at(lot.cu + lot.hw + 60, v)], { site, lamps: false });
    }
  }
  site.pads.push({ x: site.x, y: site.y, r: Math.max(total / 2, 2 * vOff) + 100, blend: 1 });
}

/** Build each lot by its use, then fences and pylons. */
export function* build(site, ctx) {
  for (const lot of site.lots) {
    const [x, y] = site.at(lot.cu, lot.cv);
    lot.x = x; lot.y = y;
    pave(ctx, x, y, site.frameRot, lot.hw, lot.hh, 0, lot.use === 'railyard' ? 'gravel' : 'concrete', M.PAVED);
    LOT[lot.use](site, ctx, lot);
    lotFence(site, ctx, lot);
    yield;
  }
  pylons(site, ctx);
}

const lp = (site, lot, fu, fv) => site.at(lot.cu + fu * lot.hw, lot.cv + fv * lot.hh);

const LOT = {
  warehouse(site, ctx, lot) {
    const rng = ctx.rng, rot = site.frameRot, S = OBSTACLE_SIZE.warehouse;
    const hw = Math.min(rng.range(...S.hw), lot.hw * 0.62), hh = Math.min(rng.range(...S.hh), lot.hh * 0.55);
    place(ctx, 'warehouse', { ...xy(lp(site, lot, -0.3, lot.side * 0.3)), rot, hw, hh, style: rng.pick(['metal', 'brick', 'hangar']) }, OFF_ROAD);
    containerRow(site, ctx, lot, 0.62, -0.5, rng.int(2, 4));
    for (let k = 0; k < 2; k++) {
      place(ctx, 'truck', {
        ...xy(lp(site, lot, 0.55, -lot.side * (0.1 + k * 0.4))), rot: rot + Math.PI / 2, style: rng.pick(['cargo', 'cargo', 'tanker']),
      }, OFF_ROAD);
    }
    crates(site, ctx, lot, 0.2, -lot.side * 0.7);
  },
  factory(site, ctx, lot) {
    const rng = ctx.rng, rot = site.frameRot, S = OBSTACLE_SIZE.factory, refinery = site.def.refinery;
    const hw = Math.min(rng.range(...S.hw), lot.hw * 0.55), hh = Math.min(rng.range(...S.hh), lot.hh * 0.5);
    const [fx, fy] = lp(site, lot, -0.25, lot.side * 0.25), c = compound(ctx);
    c.add('factory', { x: fx, y: fy, rot, hw, hh, style: refinery ? 'refinery' : rng.pick(['plant', 'smelter']) });
    for (let k = 0, n = rng.int(...INDUSTRIAL.chimneys); k < n; k++) {
      const r = rng.range(...OBSTACLE_SIZE.chimney.r);
      const [cx, cy] = site.at(lot.cu - lot.hw * 0.25 - hw + r + k * 2.4 * r, lot.cv + lot.side * (lot.hh * 0.25 + hh + r));
      c.add('chimney', { x: cx, y: cy, r });
    }
    const [px, py] = site.at(lot.cu - lot.hw * 0.25 + hw + 70, lot.cv + lot.side * lot.hh * 0.25);
    c.add('piperack', { x: px, y: py, rot, hw: 72, hh: 13 });
    commitCompound(ctx, c, OFF_ROAD);
    for (let k = 0; k < (refinery ? 3 : 1); k++) {
      place(ctx, 'tank', { ...xy(lp(site, lot, 0.62, lot.side * (0.6 - k * 0.55))), r: rng.range(44, 56), style: rng.pick(['fuel', 'gas']) }, OFF_ROAD);
    }
    for (let k = 0; k < 5; k++) addDecor(ctx, 'barrel', ...lp(site, lot, rng.range(-0.8, 0.8), -lot.side * rng.range(0.5, 0.85)), rng.next() * 6);
  },
  tanks(site, ctx, lot) {
    const rng = ctx.rng, I = INDUSTRIAL, rot = site.frameRot, r = rng.range(...I.tankR), pitch = 2 * r + I.tankGap;
    const nu = Math.max(1, Math.floor((2 * lot.hw - 60) / pitch)), nv = Math.max(1, Math.floor((2 * lot.hh - 60) / pitch));
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const u = lot.cu - ((nu - 1) * pitch) / 2 + i * pitch, v = lot.cv - ((nv - 1) * pitch) / 2 + j * pitch;
        place(ctx, 'tank', { ...xy(site.at(u, v)), r, style: rng.chance(0.25) ? 'water' : rng.pick(['fuel', 'fuel', 'gas']) }, OFF_ROAD);
      }
    }
    if (nv > 1) {
      const [px, py] = site.at(lot.cu, lot.cv);
      place(ctx, 'piperack', { x: px, y: py, rot, hw: Math.min(170, (nu * pitch) / 2), hh: 13 }, OFF_ROAD);
    }
    addDecor(ctx, 'sign', ...lp(site, lot, -0.9, -lot.side * 0.9), rot);
  },
  containers(site, ctx, lot) {
    const rng = ctx.rng, rot = site.frameRot;
    const rows = rng.int(...INDUSTRIAL.containerRows);
    for (let k = 0; k < rows; k++) containerRow(site, ctx, lot, -0.5 + k * (1 / Math.max(1, rows - 1)) * 0.9, -0.15, rng.int(3, 6), true);
    for (const fu of [-0.85, 0.85]) place(ctx, 'crane', { ...xy(lp(site, lot, fu, 0)), rot }, OFF_ROAD);
    addDecor(ctx, 'cable', ...lp(site, lot, 0, 0), rot, { len: Math.round(lot.hw * 1.7), scale: 1 });
  },
  railyard(site, ctx, lot) {
    const rng = ctx.rng, I = INDUSTRIAL, rot = site.frameRot;
    for (const v of lot.tracks) {
      const group = ctx.groupSeq++, n = rng.int(...I.wagonsPerTrack), style = rng.pick(STYLES_WAGON);
      let u = lot.cu - lot.hw + 80 + rng.range(0, 80);
      for (let w = 0; w < n && u < lot.cu + lot.hw - 70; w++) {
        place(ctx, 'wagon', {
          ...xy(site.at(u, v)), rot, hw: 66, hh: 15, style: rng.chance(0.7) ? style : rng.pick(STYLES_WAGON), group,
        }, ANYWHERE);
        u += 134 + (rng.chance(0.2) ? 70 : 0);
      }
    }
  },
};

/** A row of containers, touching (one group), at lot fractions (fu centre of the row, fv), n long along v. */
function containerRow(site, ctx, lot, fu, fv, n, alongU) {
  const rng = ctx.rng, rot = site.frameRot, group = ctx.groupSeq++;
  for (let k = 0; k < n; k++) {
    const u = alongU ? lot.cu + (k - (n - 1) / 2) * 98 : lot.cu + fu * lot.hw, v = alongU ? lot.cv + fu * lot.hh : lot.cv + (fv + k * 0.3) * lot.hh;
    place(ctx, 'container', {
      ...xy(site.at(u, v)), rot, height: rng.chance(0.4) ? 100 : 50,
      style: rng.pick(['red', 'blue', 'green', 'rust', 'white']), group,
    }, OFF_ROAD);
  }
}

function crates(site, ctx, lot, fu, fv) {
  const group = ctx.groupSeq++;
  for (let k = 0; k < 3; k++) {
    place(ctx, 'crate', { ...xy(site.at(lot.cu + fu * lot.hw + k * 34, lot.cv + fv * lot.hh)), rot: site.frameRot, hw: 17, hh: 17, group }, OFF_ROAD);
  }
  addDecor(ctx, 'barrel', ...site.at(lot.cu + fu * lot.hw - 40, lot.cv + fv * lot.hh), 0);
}

/** Chain fence around a lot with a gate on the main-street side and one on a cross side. */
function lotFence(site, ctx, lot) {
  const rng = ctx.rng, group = ctx.groupSeq++, hw = lot.hw + 6, hh = lot.hh + 6;
  const edges = [[[-hw, -hh], [hw, -hh]], [[hw, -hh], [hw, hh]], [[hw, hh], [-hw, hh]], [[-hw, hh], [-hw, -hh]]];
  const front = lot.side > 0 ? 0 : 2, cross = rng.chance(0.5) ? 1 : 3;
  edges.forEach(([[a0, b0], [a1, b1]], k) => {
    const gaps = k === front ? [{ t: rng.range(0.3, 0.7), w: 160 }] : k === cross ? [{ t: 0.5, w: 130 }] : [];
    lineOf(ctx, 'fence', ...site.at(lot.cu + a0, lot.cv + b0), ...site.at(lot.cu + a1, lot.cv + b1), { style: 'chain', group, gaps, place: OFF_ROAD });
  });
  if (rng.chance(0.5)) addCar(ctx, ...site.at(lot.cu + lot.hw * 0.7, lot.cv - lot.side * (lot.hh - 40)), site.frameRot + Math.PI / 2);
}

/** Power pylons marching past the estate, with cables. */
function pylons(site, ctx) {
  const rot = site.frameRot, step = INDUSTRIAL.pylonStep, v = (site.lots[0]?.hh ?? 200) * 2 + 160;
  let prev = null;
  for (let u = -site.r - 600; u <= site.r + 600; u += step) {
    const [x, y] = site.at(u, -v), o = place(ctx, 'pylon', { x, y }, { forbid: M.WATER | M.ROAD | M.KEEP, outside: true });
    if (o && prev) addDecor(ctx, 'cable', (x + prev[0]) / 2, (y + prev[1]) / 2, rot, { len: Math.round(Math.hypot(x - prev[0], y - prev[1])), scale: 1 });
    prev = o ? [x, y] : null;
  }
}
