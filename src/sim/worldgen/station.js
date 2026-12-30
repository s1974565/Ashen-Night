// Newfield Station (recipe.special.station, STATION): the terminus of the region, south of the building of the night: its hall with two wings, a roof over the heads of its four tracks, platforms
// between them that run on under canopies, a siding with freight cars, and the tracks out to the border and on toward the city. Around it a line that would not deserve the name anywhere else:
// sandbags, cars, and whatever the houses beside it gave when they were taken apart (STATION.line).
// Leaves map.anchors.station [x, y] (the middle of the hall), rails [{x, y}, ...] where each track ends (sim/director/train.js), and line [[x, y], ...], the ground within the barricades.
import { STATION as S } from '../../config/outskirts.js';
import { RELIEF } from '../../config/worldgen.js';
import { TAU } from '../../core/math.js';
import { M } from './context.js';
import { gunStand } from './gunstand.js';
import { pileUp } from './hasty.js';
import { addDecor, place } from './place.js';
import { pave } from './surface.js';

const SOUTH = TAU / 4, ANY = { forbid: M.KEEP, gap: 0 }, HERE = { forbid: 0, gap: 0 }, SIDES = [-1, 1];
const middleOf = (ctx) => ctx.anchors.structures.clinic;

/** The tracks and the level ground they need, before the roads are routed. */
export function planStation(ctx) {
  if (!ctx.recipe.special?.station) return;
  const [x, y] = middleOf(ctx), end = y + S.buffers;
  for (const off of [...S.lines, S.siding.x]) ctx.legs.push({ kind: 'rail', way: [[x + off, end], [x + off, ctx.h + S.past + ctx.onward]], straight: true, exits: [] });
  ctx.passes.push({ x, y: ctx.h, dx: 0, dy: 1, half: RELIEF.passWidth });
  ctx.pads.push({ x, y: end + S.platforms.long / 2 - 180, r: S.pad, blend: 1 });
  ctx.anchors.rails = S.lines.map((off) => ({ x: x + off, y: end }));
  ctx.anchors.station = [x, y];
  ctx.anchors.line = S.line.around.map(([u, v]) => [x + u, y + v]);
}

/** The barricades around it: along every side of the line, open where a way leads through, the guns behind them and the houses they were made of outside. */
function line(ctx, [x, y]) {
  const { rng } = ctx, { around, gap, open, pieces, guns, stand, torn } = S.line, group = ctx.groupSeq++;
  around.forEach(([u, v], i) => {
    const [u2, v2] = around[(i + 1) % around.length], long = Math.hypot(u2 - u, v2 - v), a = Math.atan2(v2 - v, u2 - u), out = a - TAU / 4, at = (s, off = 0) => ({ x: x + u + Math.cos(a) * s + Math.cos(out) * off, y: y + v + Math.sin(a) * s + Math.sin(out) * off, a: out });
    if (open.closed.includes(i)) return; // where the trains go
    const ways = open.at[i] ?? [], ends = [0, ...ways.flatMap((s) => [s * long - gap / 2, s * long + gap / 2]), long];
    for (let k = 0; k < ends.length; k += 2) {
      const from = ends[k], room = ends[k + 1] - from;
      pileUp(ctx, room, (s) => at(from + s), group, HERE, pieces);
      for (let s = 60; s < room - 40; s += 170) pileUp(ctx, 74, (t) => at(from + s + t, -26), group, HERE, S.line.behind); // propped up from within
    }
    for (const s of ways) for (const side of SIDES) addDecor(ctx, 'lamp', ...Object.values(at(s * long + side * (gap / 2 + 14), -40)).slice(0, 2), out);
  });
  for (const [u, v, aim] of guns) ctx.strongpoint.push(gunStand(ctx, { x: x + u, y: y + v, aim }, stand));
  for (const [u, v, rot] of torn) {
    const o = place(ctx, 'house', { x: x + u, y: y + v, rot, hw: rng.range(42, 50), hh: rng.range(34, 40), height: 56, style: 'torn', group }, { forbid: M.ROAD, gap: 10 });
    if (o) for (const k of [-1, 1]) addDecor(ctx, 'boards', o.x + Math.cos(rot) * (o.hw + 26) + k * 22, o.y + Math.sin(rot) * (o.hw + 26) + k * 14, rng.range(0, TAU));
  }
}

/** One place along [x, y] to [x2, y2], up to `wide` beside it. */
function beside({ rng }, [x, y], [u, v, u2, v2, wide]) {
  const t = rng.next(), long = Math.hypot(u2 - u, v2 - v) || 1, off = wide * (rng.next() + rng.next() - 1);
  return [x + u + (u2 - u) * t - ((v2 - v) / long) * off, y + v + (v2 - v) * t + ((u2 - u) / long) * off];
}

/** Those who found no room inside: tents around their fires, the posts, and what lies about. Leaves map.anchors.camps [[x, y], ...], the fires. */
function camp(ctx, at) {
  const { rng } = ctx, { clusters, posts, left } = S.camp, [x, y] = at;
  ctx.anchors.camps = clusters.map(([u, v]) => [x + u, y + v]);
  for (const [u, v, n, r] of clusters) {
    addDecor(ctx, 'campfire', x + u, y + v, rng.range(0, TAU), { keep: true });
    for (let k = 0, a = rng.range(0, TAU); k < n; k++, a += (TAU / n) * rng.range(0.85, 1.15)) addDecor(ctx, 'shelter', x + u + Math.cos(a) * r, y + v + Math.sin(a) * r * 0.8, a + TAU / 2 + rng.range(-0.4, 0.4), { keep: true });
  }
  for (const [kind, u, v, rot] of posts) addDecor(ctx, kind, x + u, y + v, rot - TAU / 4, { keep: true });
  for (const run of left) for (let n = run[5]; n > 0; n--) addDecor(ctx, 'leftbehind', ...beside(ctx, at, run), rng.range(0, TAU), { keep: true });
}

/** The cars that got no farther. */
function jam(ctx, [x, y]) {
  const { rng } = ctx, J = S.jam, group = ctx.groupSeq++;
  for (const [u, v, u2, v2, rows, share, off] of J.runs) {
    const long = Math.hypot(u2 - u, v2 - v), c = (u2 - u) / long, s = (v2 - v) / long, a = Math.atan2(s, c) + off;
    for (let row = 0; row < rows; row++) for (let d = rng.range(0, 30), n = row * 2; d < long; n++) {
      if (n % J.every === J.every - 1) { d += J.lane; continue; }
      const side = (row - (rows - 1) / 2) * J.beside + rng.range(-4, 4), kind = rng.next() < 0.07 ? 'bus' : rng.next() < 0.12 ? 'truck' : 'car';
      if (rng.next() < share) {
        const rot = a + rng.range(-0.16, 0.16) + (rng.chance(0.06) ? 1 : 0), car = place(ctx, kind, { x: x + u + c * d - s * side, y: y + v + s * d + c * side, rot, group, fuel: rng.chance(J.dregs) ? 'dregs' : 'dry' }, { forbid: M.WATER | M.PAVED, gap: 3 });
        if (car && kind === 'car') addDecor(ctx, 'leftcar', car.x, car.y, rot, { keep: true, style: rng.next() < J.lit ? 'lit' : 'dark' });
      }
      d += kind === 'car' ? J.long * rng.range(0.92, 1.15) : J.long * 2.1;
    }
  }
}

export function station(ctx) {
  const at = middleOf(ctx), [x, y] = at, { rng } = ctx, end = y + S.buffers, { long, half, at: rows } = S.platforms, mid = end + long / 2, group = ctx.groupSeq++;
  line(ctx, at);
  jam(ctx, at);
  camp(ctx, at);
  ctx.anchors.afield = S.heads.map(([u, v]) => [x + u, Math.max(120, y + v)]);
  pave(ctx, x, y - 170, 0, 540, 300, 0, 'concrete', M.PAVED);
  for (const side of SIDES) place(ctx, 'building', { x: x + side * S.wings.at, y: y + 4, rot: -SOUTH, hw: S.wings.depth, hh: S.wings.wide, height: S.wings.height, style: 'wing', vital: true, group }, HERE);
  ctx.anchors.keepout = [ // nothing as heavy as a mech gets up there (sim/player/keepout.js)
    { x, y, hw: S.hall.half, hh: S.hall.depth, top: S.hall.high },
    { x, y: end - 30 + S.shed.long / 2, hw: S.shed.half, hh: S.shed.long / 2, top: S.shed.high, under: true },
    ...rows.flatMap(([off]) => S.canopies.at.map((v) => ({ x: x + off, y: end + v, hw: S.canopies.half, hh: S.canopies.len / 2, top: S.canopies.high, under: true }))),
  ];
  addDecor(ctx, 'shed', x, end - 30 + S.shed.long / 2, SOUTH, { len: S.shed.long, keep: true });
  for (const [off] of rows) {
    pave(ctx, x + off, mid - 60, SOUTH, long / 2 + 60, half, 0, 'concrete', M.PAVED);
    addDecor(ctx, 'platform', x + off, mid - 30, SOUTH, { len: long + 60, keep: true });
    for (const v of S.canopies.at) addDecor(ctx, 'canopy', x + off, end + v, SOUTH, { len: S.canopies.len, keep: true });
    for (let v = 60; v < long; v += 170) addDecor(ctx, 'bench', x + off, end + v, SOUTH);
  }
  for (const off of S.lines) addDecor(ctx, 'buffer', x + off, end - 14, SOUTH, { keep: true });
  for (let v = S.shed.long + 40; end + v < ctx.h + S.past + ctx.onward; v += S.masts) for (const [k, dx] of S.lines.entries()) addDecor(ctx, 'catenary', x + dx + (k % 2 ? 26 : -26), end + v, k % 2 ? Math.PI : 0, { len: S.masts, keep: true });
  for (const v of S.siding.wagons) place(ctx, 'wagon', { x: x + S.siding.x, y: end + v, rot: SOUTH, hw: 66, hh: 15, style: rng.pick(['box', 'box', 'flat', 'tanker']), vital: true, group }, HERE);
  for (const [u, v, style] of S.yard) place(ctx, style === 'bus' ? 'bus' : style ? 'truck' : 'car', { x: x + u, y: y + v, rot: rng.range(-0.25, 0.25) + (u < 0 ? 0 : Math.PI), ...(style && style !== 'bus' && { style }), fuel: 'dry', group }, HERE);
  for (const u of [-318, 318]) for (let k = 0; k < 6; k++) place(ctx, 'crate', { x: x + u + (k % 2) * 34 - 17, y: end + 30 + (k >> 1) * 36, rot: 0, hw: 15, hh: 15, group }, HERE);
  pave(ctx, x, mid - 90, SOUTH, long / 2 + 190, S.siding.x + 40, 0, null, M.KEEP);
  pave(ctx, x, y - 200, 0, 520, 280, 0, null, M.KEEP);
  pave(ctx, x, (end + long + ctx.h) / 2, SOUTH, (ctx.h - end - long) / 2, S.lines.at(-1) + 60, 0, null, M.KEEP); // nothing on the tracks
  pave(ctx, x, mid - 40, SOUTH, long / 2 + 180, 590, 0, null, M.KEEP); // and nothing grows within the line
}
