// The settlement of those who hold the walls of Reedwater (QUARTERS): crew quarters and family homes in rows behind the inner wall, a square with canteen, clinic and school, and in the yard
// between the walls what an army of machines needs. It is the same place on every night: `damage` 0 as it was lived in, 1 as the first night left it.
// Leaves map.anchors.evacuation (EVACUATION) on a night on which people leave.
import { EVACUATION as E, QUARTERS as G } from '../../config/quarters.js';
import { RAMPART as R } from '../../config/rampart.js';
import { TAU } from '../../core/math.js';
import { M } from './context.js';
import { addDecor, place } from './place.js';
import { pave } from './surface.js';

const NORTH = -TAU / 4, HERE = { forbid: M.KEEP | M.ROAD, gap: 0 }, YARD = { forbid: 0, gap: 0 };

/** One building with its front toward `rot`, on ground of its own; it leaves a place before its door in ctx.doors. */
function build(ctx, kind, style, x, y, rot, depth, wide, height, opts, damage) {
  const round = kind === 'watertower', o = place(ctx, kind, { x, y, rot, height, style, ...(round ? { r: depth } : { hw: depth, hh: wide }), group: ctx.groupSeq++ }, opts);
  if (!o) { // where the last night has dug in nothing stands any more
    if (damage && !round) ctx.rubble.push({ kind, style, x, y, rot, height: height * 0.7, hw: depth, hh: wide });
    return null;
  }
  if (!round) pave(ctx, x, y, rot, depth + 22, wide + 16, 0, 'concrete', M.PAVED);
  if (damage && kind === 'building') o.damage = ctx.rng.range(0.4, 0.95);
  if (['building', 'house', 'shop', 'warehouse'].includes(kind) && style !== 'tent') ctx.doors.push([x + Math.cos(rot) * (depth + 16), y + Math.sin(rot) * (depth + 16)]);
  return o;
}

function rows(ctx, [mx, my], damage) {
  const { street: S, gardens } = G, { rng } = ctx;
  for (let t = S.from; t < S.to; t += 0.05) for (const side of [-1, 1]) pave(ctx, mx + Math.sin(side * t) * S.r, my - Math.cos(t) * S.r, NORTH + side * t, S.half, 36, 0, 'gravel', M.PAVED);
  for (const { kind, style, half: [depth, wide], height, r, face, at } of G.rows) {
    for (const t of at) build(ctx, kind, style, mx + Math.sin(t) * r, my - Math.cos(t) * r, NORTH + t + face, depth, wide, height, HERE, damage);
  }
  const homes = G.rows[1];
  homes.at.forEach((t, i) => {
    const a = NORTH + t, x = mx + Math.sin(t) * gardens.r, y = my - Math.cos(t) * gardens.r, beside = (d) => [x - Math.sin(a) * d, y + Math.cos(a) * d];
    if (!damage && i % 2) addDecor(ctx, 'laundry', ...beside(0), a);
    for (let k = 0; k < gardens.beds; k++) if (i % 2 === 0) addDecor(ctx, 'bed', ...beside((k - 1) * 28), a + TAU / 4);
    if (rng.chance(0.5)) addDecor(ctx, 'flowers', ...beside(38), a);
  });
  for (const t of [-0.74, -0.57, -0.4, 0.44, 0.61, 0.78]) if (!damage || rng.chance(G.wrecked.lamps)) addDecor(ctx, 'lamp', mx + Math.sin(t) * (S.r + 20), my - Math.cos(t) * (S.r + 20), NORTH + t + TAU / 2);
}

function town(ctx, [mx, my], damage) {
  const { at: [u0, v0], r } = G.square, [pu, pv] = G.playground;
  pave(ctx, mx + u0, my + v0, 0, 0, 0, r + 20, 'concrete', M.PAVED);
  for (const [u, v, kind, style, depth, wide, height, rot] of G.town) build(ctx, kind, style, mx + u, my + v, rot, depth, wide, height, HERE, damage);
  for (const [u, v, hw, turn] of G.stand.cover) place(ctx, 'sandbag', { x: mx + u, y: my + v, rot: turn, hw, hh: G.stand.hh, height: G.stand.height, style: 'bags', group: ctx.groupSeq++ }, YARD);
  pave(ctx, mx + pu, my + pv, 0, 60, 80, 0, 'sand', M.PAVED);
  addDecor(ctx, 'swings', mx + pu, my + pv, TAU / 2);
  for (let k = 0; k < 6; k++) { // no lamp where the player comes down
    const a = (k / 6) * TAU, x = mx + u0 + Math.cos(a) * (r - 30), y = my + v0 + Math.sin(a) * (r - 30);
    if (k !== 2 && (!damage || k === 4)) addDecor(ctx, 'lamp', x, y, a + TAU / 2);
    if (!damage || k % 3) addDecor(ctx, damage ? 'debris' : k % 2 ? 'bench' : 'flowers', x + Math.cos(a) * 24, y + Math.sin(a) * 24, a - TAU / 4);
  }
  for (const [u, v] of [[-160, -470], [165, -520], [-150, 160], [150, -140]]) place(ctx, 'car', { x: mx + u, y: my + v, rot: TAU / 4 + ctx.rng.range(-0.05, 0.05), group: ctx.groupSeq++ }, HERE);
}

function yard(ctx, middle, damage) {
  const { rng } = ctx, polar = (t, r) => [middle[0] + Math.sin(t) * r, middle[1] - Math.cos(t) * r], { tents: T, ammo: A } = G;
  for (const [kind, style, t, r, depth, wide, height, face] of G.yard) if (!damage || (kind !== 'kiosk' && rng.chance(0.6))) {
    const o = build(ctx, kind, style, ...polar(t, r), NORTH + t + face, depth, wide, height, YARD, damage);
    if (o && ['wall', 'container'].includes(kind)) ctx.fixed.add(o); // a way up onto the inner wall
  }
  if (!damage) for (const t of T.at) build(ctx, 'building', 'tent', ...polar(t, T.r), NORTH + t, ...T.half, T.height, YARD, 0);
  for (const k of R.cannons.outer) {
    const a = NORTH + k * R.outer.each, [x, y] = polar(k * R.outer.each, R.outer.r), group = ctx.groupSeq++;
    for (const far of A.beside) for (const back of A.back) {
      const beside = far * Math.sign(k);
      if (damage && rng.chance(0.7)) continue;
      place(ctx, 'crate', { x: x - Math.sin(a) * beside - Math.cos(a) * back, y: y + Math.cos(a) * beside - Math.sin(a) * back, rot: a, hw: A.half[0], hh: A.half[1], height: A.height, style: 'shells', group }, YARD);
    }
  }
}

/** Lamps along the main street, horns on masts, a shelter at every stop. */
function street(ctx, [mx, my], damage) {
  for (let v = -2260; v < 700; v += G.lamps.every) for (const side of [-1, 1]) {
    if (Math.abs(v + R.inner.r) < 200 || (damage && !ctx.rng.chance(G.wrecked.lamps))) continue;
    const waits = side > 0 && E.stops.some(([at]) => Math.abs(v + 40 - at) < E.long);
    addDecor(ctx, 'lamp', mx + side * (waits ? G.lamps.behind : G.lamps.off), my + v + side * 40, side < 0 ? 0 : TAU / 2);
  }
  for (const [t, r] of G.speakers) addDecor(ctx, 'speaker', mx + Math.sin(t) * r, my - Math.cos(t) * r, NORTH + t);
  E.stops.forEach(([v], i) => {
    const x = mx - E.curb, y = my + v;
    if (!damage) addDecor(ctx, 'busstop', x + 46, y, TAU / 2);
    else addDecor(ctx, 'stopwreck', x + 46, y, TAU / 2 + 0.1 * (i % 3 - 1));
    if (damage && [3, 5].includes(i)) Object.assign(place(ctx, 'bus', { x: x + 4, y, rot: TAU / 4 + 0.13 * (i - 4), group: ctx.groupSeq++ }, YARD) ?? {}, { damage: 1 }); // one that never left
  });
}

/** The last night: what lies about where they lived and waited. Nothing of it is in the way. */
function litter(ctx, [mx, my]) {
  const { rng } = ctx, { r, ...N } = G.wrecked, [u0, v0] = G.square.at;
  const anywhere = () => { const a = rng.next() * TAU, d = r * Math.sqrt(rng.next()); return [mx + u0 + Math.cos(a) * d, my + v0 + Math.sin(a) * d]; };
  const strew = (n, kinds) => { for (let i = 0; i < n; i++) addDecor(ctx, rng.pick(kinds), ...anywhere(), rng.next() * TAU); };
  for (let i = 0; i < N.craters + N.burnt; i++) {
    const [x, y] = anywhere(), size = i < N.craters ? rng.range(24, 58) : rng.range(40, 95);
    pave(ctx, x, y, 0, 0, 0, size, i < N.craters ? 'dirt' : 'ash');
    if (i < N.craters) for (let k = 0; k < 3; k++) { const a = rng.next() * TAU; addDecor(ctx, 'rubble', x + Math.cos(a) * size, y + Math.sin(a) * size, a); }
  }
  strew(N.heaps, ['rubble', 'debris', 'debris', 'tire', 'barrel']);
  strew(N.fires, ['blaze']);
  for (let i = 0; i < N.luggage; i++) { // dropped where they stood and ran
    const [v] = rng.pick(E.stops);
    addDecor(ctx, 'luggage', mx - E.curb + rng.range(26, 130), my + v + rng.range(-90, 90), rng.next() * TAU);
  }
}

/** The way out: down the middle of the road, from the first stop to the land beyond the border. */
function wayOut(ctx, [mx, my]) {
  const first = my + Math.min(...E.stops.map(([v]) => v)) - 200, way = [[mx, first]];
  const pts = ctx.roads.flatMap((r) => r.pts).filter(([x, y]) => y > my + 260 && Math.abs(x - mx) < 900).sort((a, b) => a[1] - b[1]);
  way.push([mx, my + 200]);
  for (const [x, y] of pts) if (y > way.at(-1)[1] + 60) way.push([Math.round(x), Math.round(y)]);
  ctx.anchors.evacuation = { way, stops: E.stops.map(([v]) => my + v - first), doors: ctx.doors.map((p) => p.map(Math.round)) };
}

export function quarters(ctx, damage) {
  const middle = [R.middle[0] * ctx.w, R.middle[1] * ctx.h];
  ctx.doors = [];
  rows(ctx, middle, damage);
  town(ctx, middle, damage);
  yard(ctx, middle, damage);
  street(ctx, middle, damage);
  if (damage) litter(ctx, middle);
  else wayOut(ctx, middle);
}
