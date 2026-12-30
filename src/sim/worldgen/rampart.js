// The fortress of Reedwater (RAMPART): two walls from cliff to cliff, a terrace behind each, large guns on platforms along them, hangars and barracks between them, the town behind the
// second, and before the first the slope with what is left of the hamlets that were here before there were walls. `damage` 0: as it was built; 1: as the first night left it.
// Leaves map.anchors.rampart: [{k, x, y, aim (outward)}, ...], map.anchors.guns, the large guns, and map.anchors.turrets, the small ones: [{x, y, aim, up (over the ground; of the small ones level: the height itself), k, ring (0 outer wall, 1 inner), post (its name on both nights), wrecked (of a small one: the wall under it is gone)}, ...], map.anchors.refit: is it the last night, on which stands again what the first one broke?, map.anchors.bulwark, the places behind the inner wall, and
// map.anchors.afield, places beyond it all.
import { RAMPART as R } from '../../config/rampart.js';
import { SURFACE_ID } from '../../config/catalog.js';
import { NORTH, angleDiff, dist, lerp, smoothstep, TAU } from '../../core/math.js';
import { carveBreach, laySlabs } from '../terrain.js';
import { cliffRow } from './cliffs.js';
import { M, W, inArena } from './context.js';
import { everyCell, stampShape } from './grid.js';
import { pileUp } from './hasty.js';
import { OFF_ROAD, addDecor, commitObstacle, makeObstacle, place } from './place.js';
import { pave } from './surface.js';

const FREE = { forbid: M.KEEP, gap: 0 }, { outer: OUTER, inner: INNER } = R;
const middleOf = ({ w, h }) => [R.middle[0] * w, R.middle[1] * h];
const angleOf = (wall, k) => NORTH + k * wall.each;
const isHole = (k) => Math.abs(k) <= R.hole;
/** Half as long as a piece of this wall. */
export const halfOf = (wall) => Math.tan(wall.each / 2) * (wall.r + wall.hh);

/** The place `beside` the middle of a ring's stretch at angle a, and `back` behind it. */
export const behind = ([mx, my], r, a, beside, back) => ({ x: mx + Math.cos(a) * (r - back) - Math.sin(a) * beside, y: my + Math.sin(a) * (r - back) + Math.cos(a) * beside });

/** Where the roads cross the outer wall: the pieces that have to be gates. */
function gatesOf(ctx, [mx, my]) {
  const far = (p) => Math.hypot(p[0] - mx, p[1] - my) > OUTER.r, gates = new Set();
  for (const { pts } of ctx.roads) {
    for (let i = 1; i < pts.length; i++) {
      const [x, y] = pts[i], k = Math.round(angleDiff(NORTH, Math.atan2(y - my, x - mx)) / OUTER.each);
      if (Math.abs(k) <= OUTER.reach && far(pts[i]) !== far(pts[i - 1])) gates.add(k);
    }
  }
  return [...gates];
}

/** The level ground of the town, and the hamlets in ruins, before the sites are planned. */
export function planRampart(ctx) {
  const def = ctx.recipe.special?.rampart;
  if (!def) return;
  const [mx, my] = middleOf(ctx);
  ctx.recipe = { ...ctx.recipe, sites: [...ctx.recipe.sites, ...R.ruins.map(([t, r, radius]) => ({ type: 'ruins', at: [(mx + Math.sin(t) * r) / ctx.w, (my - Math.cos(t) * r) / ctx.h], r: radius, small: true }))] };
}

/** How high a ramp up to a gate at `a` stands over the lower ground `out` before a wall, `off` beside the road; `step`: to the upper one. */
function rampAt(out, off, step) {
  const { slope, road, bank } = R.ramp;
  return Math.max(0, step - out * slope - Math.max(0, off - road) * bank);
}

/** Raise the terraces behind the walls, and the ramps up to the gates of the inner one, once no slope is evened out any more. */
export function* raiseTerraces(ctx) {
  const def = ctx.recipe.special?.rampart;
  if (!def) return;
  const [mx, my] = middleOf(ctx), H = ctx.height, { outer, inner, half, fade } = R.terrace;
  const offs = (a, d) => Math.min(...INNER.gates.map((k) => { const t = a - angleOf(INNER, k); return Math.cos(t) > 0 ? Math.abs(Math.sin(t)) * d : Infinity; }));
  yield* everyCell(ctx.grid, (i, x, y) => {
    const dx = x - mx, dy = y - my, d = Math.hypot(dx, Math.min(0, dy)), a = Math.atan2(dy, dx), south = 1 - smoothstep(...fade, dy), beside = Math.abs(dx) < half;
    if (south <= 0) return;
    if (beside && d < INNER.r) H[i] = lerp(H[i], inner, south);
    else if (beside && d < OUTER.r) H[i] = outer + rampAt(d - INNER.r, offs(a, d), inner - outer);
  });
  if (!def.damage) return;
  carveBreach(ctx.hgrid, mx, my, -R.hole, R.hole);
  ctx.breaches = [];
  for (let k = -R.hole; k <= R.hole; k++) { // earth and dust over what was paved
    const at = behind([mx, my], OUTER.r, angleOf(OUTER, k), 0, -20);
    pave(ctx, at.x, at.y, angleOf(OUTER, k) + TAU / 4, halfOf(OUTER) + 20, 170, 0, k % 2 ? 'dirt' : 'ash');
    ctx.breaches.push(laySlabs(ctx.hgrid, mx, my, k, ctx.gates.includes(k)));
  }
}

/** Keep the bands the walls stand in, the yard's ways and the field of fire free of everything that comes later; the terraces are paved behind the walls. */
function clearBands(ctx, mx, my) {
  stampShape(ctx.grid, mx, my, 0, 0, 0, OUTER.r + R.open, 0, (i, within) => {
    const d = OUTER.r + R.open + within, out = d - OUTER.r, dry = ctx.wclass[i] < W.SHALLOW && !(ctx.mask[i] & M.ROAD);
    if (d < INNER.r - 170) return;
    ctx.mask[i] |= M.KEEP | M.PAVED;
    if (!dry) return;
    if (d > INNER.r && out < 10) ctx.surface[i] = SURFACE_ID[Math.abs(d - (INNER.r + OUTER.r) / 2) < 190 ? 'gravel' : 'concrete'];
    else if (d > INNER.r - 170 && d <= INNER.r) ctx.surface[i] = SURFACE_ID.concrete;
    else if (out >= 10 && out < 150) ctx.surface[i] = SURFACE_ID.gravel;
    else if (out < R.open * 0.8 && ctx.rng.chance(0.55)) ctx.surface[i] = SURFACE_ID.dirt;
  });
}

/** A piece of a wall. battered: 0..1. */
function piece(ctx, middle, wall, k, group, gate, battered = 0) {
  const a = angleOf(wall, k), at = behind(middle, wall.r, a, 0, 0), ring = wall === OUTER ? 'outer' : 'inner';
  const o = makeObstacle(ctx, 'wall', { ...behind(middle, wall.r, a, 0, -R.crown.rail), rot: a + TAU / 4, hw: halfOf(wall), hh: wall.hh, height: wall.height, style: gate ? 'gatehouse' : wall.style, shots: false, group });
  o.level = R.terrace[ring] + R.parapet - wall.height;
  o.brim = R.crown.brim;
  if (battered) o.damage = battered;
  ctx.fixed.add(commitObstacle(ctx, o));
  ctx.crown[ring][k + wall.reach] = true;
  ctx.pieces.get(wall).set(k, o);
  return { k, ...at, aim: a };
}

/** The open gate of the inner wall: a tower to each side, as wide open as a road needs. */
function openGate(ctx, middle, k, group, battered) {
  const a = angleOf(INNER, k), half = halfOf(INNER), way = R.way, hw = (half - way) / 2;
  for (const side of [-1, 1]) {
    const o = makeObstacle(ctx, 'wall', { ...behind(middle, INNER.r, a, side * (way + hw), 0), rot: a + TAU / 4 + (side > 0 ? TAU / 2 : 0), hw, hh: 30, height: INNER.height + 24, style: 'gatetower', shots: false, group });
    if (battered) o.damage = battered;
    ctx.fixed.add(commitObstacle(ctx, o));
  }
}

function outerWall(ctx, middle, damage) {
  const { rng } = ctx, group = ctx.groupSeq++, half = halfOf(OUTER);
  for (let k = -OUTER.reach; k <= OUTER.reach; k++) {
    if (damage && isHole(k)) {
      const a = angleOf(OUTER, k);
      ctx.rubble.push({ kind: 'wall', style: 'rampart', ...behind(middle, OUTER.r, a, 0, 0), rot: a + TAU / 4, height: OUTER.height / 2, hw: half, hh: 120 });
      continue;
    }
    const p = piece(ctx, middle, OUTER, k, group, ctx.gates.includes(k), damage && rng.range(...R.wrecked.hull));
    ctx.anchors.rampart.push(p);
    const end = behind(middle, OUTER.r, p.aim, half - 12, R.lamp);
    if (!damage || rng.chance(0.4)) addDecor(ctx, 'lamp', end.x, end.y, p.aim + TAU / 2);
  }
}

function innerWall(ctx, middle, damage) {
  const { rng } = ctx, group = ctx.groupSeq++;
  for (let k = -INNER.reach; k <= INNER.reach; k++) {
    const battered = damage && rng.range(...R.wrecked.hull) * 0.7, a = angleOf(INNER, k), at = behind(middle, INNER.r, a, 0, 0);
    if (INNER.gates.includes(k)) openGate(ctx, middle, k, group, battered);
    else piece(ctx, middle, INNER, k, group, false, battered);
    ctx.anchors.bulwark.push({ k, ...at, aim: a, gate: INNER.gates.includes(k) });
  }
}

/** Where a large gun stands again whose wall is gone: on a bed of girders in the yard, {x, y, aim, up}. */
function cradle(ctx, middle, k) {
  const { at, r, hw, hh, height } = R.patched.cradle, a = NORTH + Math.sign(k) * at, spot = behind(middle, r, a, 0, 0);
  ctx.fixed.add(commitObstacle(ctx, makeObstacle(ctx, 'wall', { ...spot, rot: a + TAU / 4, hw, hh, height, style: 'cradle', shots: false, group: ctx.groupSeq++ })));
  return { ...spot, aim: a, up: height };
}

/** Where along a piece the bastion of a small gun stands out, the nearest to `beside` that is clear of the housings and of those that have theirs: {u, x, y}, or null. */
function bastionAt({ guns: great, turrets }, middle, wall, a, beside) {
  const S = R.turrets, clear = (p) => great.every((g) => dist(g.x, g.y, p.x, p.y) > S.housing) && turrets.every((g) => dist(g.x, g.y, p.x, p.y) > S.apart);
  for (let d = 0; d < 2 * halfOf(wall); d += 4) {
    for (const u of [beside + d, beside - d]) {
      const p = behind(middle, wall.r, a, u, -S.ahead);
      if (Math.abs(u) < halfOf(wall) && clear(p)) return { u, ...p };
    }
  }
  return null;
}

/** The places of the guns, large and small, on both walls; the large ones with their housing. */
function guns(ctx, middle, damage) {
  const { rng, anchors } = ctx, { cannons: C, barbette: { hw, hh }, turrets: S, wrecked: { turrets } } = R;
  const places = Array.from({ length: 2 * OUTER.reach + 1 }, (_, i) => i - OUTER.reach).filter((k) => !isHole(k)).flatMap((k) => S.beside.map((_, i) => `${k}:${i}`)), stand = new Set();
  while (damage && stand.size < turrets) stand.add(rng.pick(places)); // so many of those on the outer wall are left by the last night
  [['outer', OUTER], ['inner', INNER]].forEach(([row, wall], ring) => {
    const gone = (k) => damage && ring === 0 && isHole(k);
    for (const k of C[row]) {
      const post = `great:${ring}:${k}`;
      if (gone(k)) {
        anchors.guns.push({ ...cradle(ctx, middle, k), k, ring, post });
        continue;
      }
      const a = angleOf(wall, k), at = behind(middle, wall.r, a, 0, C.back);
      const o = makeObstacle(ctx, 'wall', { ...at, rot: a + TAU / 4, hw, hh, height: C.up, style: 'barbette', shots: false, group: ctx.groupSeq++ });
      o.level = R.terrace[row];
      if (damage) o.damage = 0.4;
      ctx.fixed.add(commitObstacle(ctx, o));
      ctx.fixed.add(commitObstacle(ctx, makeObstacle(ctx, 'wall', { ...behind(middle, wall.r, a, 0, C.back + hh + C.step.hh), rot: a + TAU / 4, ...C.step, style: 'concrete', shots: false, group: ctx.groupSeq++ }))); // a mech gets up there in two jumps
      anchors.guns.push({ ...at, aim: a, up: C.up - R.crown.over, k, ring, post });
    }
    for (let k = -wall.reach; k <= wall.reach; k++) {
      if (gone(k) || wall.gates?.includes(k)) continue;
      const a = angleOf(wall, k), holds = S.beside.map((_, i) => !damage || ring === 1 || stand.has(`${k}:${i}`)); // one on the first night, toward the middle, on a few pieces
      const o = ctx.pieces.get(wall).get(k);
      o.posts = []; // so far beside its middle one stands
      S.beside.forEach((beside, i) => {
        if (!damage && (i !== +(k < 0) || !S.ready[row].includes(k))) return;
        const at = bastionAt(anchors, middle, wall, a, beside);
        if (!at) return;
        if (holds[i]) o.posts.push(Math.round(at.u));
        anchors.turrets.push({ x: at.x, y: at.y, aim: a, level: R.terrace[row] + R.parapet + S.bastion.over, k, ring, post: `small:${ring}:${k}:${i}`, wrecked: !holds[i] });
      });
    }
  });
}

function yard(ctx, middle, damage) {
  const { rng } = ctx, hurt = () => damage && rng.range(0.2, 0.85);
  for (const [kind, style, t, r, hw, hh, height] of R.yard) {
    const a = NORTH + t, at = behind(middle, r, a, 0, 0), gone = damage && (rng.chance(R.wrecked.houses) || kind === 'tank'); // what held fuel went up on the first night
    pave(ctx, at.x, at.y, a + TAU / 4, hw + 50, (hh || hw) + 50, 0, 'concrete');
    const o = place(ctx, gone ? 'ruin' : kind, kind === 'tank' && !gone ? { ...at, r: hw, height, style } : { ...at, rot: a - TAU / 4, hw, hh: hh || hw, height: gone ? height * 0.6 : height, style: gone ? 'concrete' : style }, FREE);
    if (o && !gone && damage) o.damage = hurt();
  }
  const { t, r, radius, height } = R.command, a = NORTH + t, at = behind(middle, r, a, 0, 0), tower = place(ctx, 'building', { ...at, rot: a, hw: radius, hh: radius, height, style: 'command' }, FREE);
  if (tower && damage) tower.damage = 0.55;
  for (const t0 of R.depots.t) {
    const group = ctx.groupSeq++;
    for (let i = 0; i < R.depots.trucks; i++) {
      const p = behind(middle, R.depots.r, NORTH + t0, (i - 1) * 62, 0), wrecked = damage && rng.chance(0.6);
      place(ctx, wrecked ? 'wreck' : 'truck', { ...p, rot: NORTH + t0 + rng.range(-0.06, 0.06) * (damage ? 6 : 1), style: 'military', group, ...(wrecked && { hw: 40, hh: 14, height: 30 }) }, FREE);
    }
    for (let i = 0; i < 4; i++) place(ctx, 'crate', { ...behind(middle, R.depots.r, NORTH + t0, Math.sign(t0) * (150 + (i % 2) * 36), (i >> 1) * 36), rot: NORTH + t0, hw: 16, hh: 16, group }, FREE);
  }
}

/** Reeds all over the wet land down there. */
function reeds(ctx, [mx, my]) {
  const { n, from, to, arc } = R.reeds, { rng } = ctx;
  for (let k = 0; k < n; k++) {
    const a = NORTH + rng.range(-arc, arc), d = OUTER.r + rng.range(from, to);
    addDecor(ctx, 'reeds', mx + Math.cos(a) * d, my + Math.sin(a) * d, rng.next() * TAU);
  }
}

/** Cliffs from the ends of the outer wall to the southern border: nothing comes up there. */
function cliffs(ctx, middle) {
  const { r, out, least } = R.cliffs, [mx, my] = middle, end = (OUTER.reach + 0.62) * OUTER.each;
  for (const side of [-1, 1]) {
    const from = behind(middle, OUTER.r, NORTH + side * end, 0, 0), x = mx + side * (R.terrace.half + out);
    cliffRow(ctx, [[from.x, from.y], [x, lerp(from.y, my, 0.35)], [x, ctx.h + 200]], r, { fixed: true, jitter: 0.2, least }); // seen from the terrace too, which lies halfway up
    const nook = Object.values(behind(middle, INNER.r + 70, NORTH + side * INNER.reach * 0.96 * INNER.each, 0, 0));
    cliffRow(ctx, [nook, [x, nook[1] - 20]], r, { fixed: true, jitter: 0, least }); // no nook where the inner wall meets them
    cliffRow(ctx, [[from.x + side * 40, from.y - 90], [from.x + side * 420, from.y - 330], [side < 0 ? 60 : ctx.w - 60, from.y - 420]], [80, 130], { gaps: [[0.62, 0.8]] });
  }
}

/** The last night: what still burns, and craters, burnt patches and wrecks in the yard and before the walls. */
function scars(ctx, middle) {
  const { rng } = ctx, { craters, wrecks, burnt, fires } = R.wrecked, spot = (r0, r1, arc) => behind(middle, rng.range(r0, r1), NORTH + rng.range(-arc, arc), 0, 0);
  for (let i = 0; i < craters; i++) { const p = spot(1750, 3100, 0.55); pave(ctx, p.x, p.y, 0, 0, 0, rng.range(26, 80), rng.pick(['ash', 'dirt'])); }
  for (let i = 0; i < burnt; i++) { const p = spot(700, 2350, 0.7); pave(ctx, p.x, p.y, 0, 0, 0, rng.range(40, 110), 'ash'); addDecor(ctx, rng.pick(['rubble', 'debris', 'rubble']), p.x, p.y, rng.next() * TAU); }
  for (let i = 0; i < fires; i++) { const p = spot(...(i % 2 ? [2545, 2640] : [1750, 2280]), 0.62); addDecor(ctx, 'blaze', p.x, p.y, rng.next() * TAU); }
  for (let i = 0; i < wrecks; i++) { const p = spot(1720, 2900, 0.55); place(ctx, 'wreck', { ...p, rot: rng.next() * TAU, hw: rng.range(26, 60), hh: rng.range(14, 24), height: rng.range(16, 40) }, OFF_ROAD); }
}

export function rampart(ctx, { damage }) {
  const middle = middleOf(ctx);
  Object.assign(ctx.anchors, { rampart: [], bulwark: [], guns: [], turrets: [], refit: !!damage });
  ctx.gates = gatesOf(ctx, middle);
  ctx.crown = { x: middle[0], y: middle[1], outer: Array(2 * OUTER.reach + 1).fill(false), inner: Array(2 * INNER.reach + 1).fill(false), free: { outer: !!damage, inner: true } };
  ctx.pieces = new Map([[OUTER, new Map()], [INNER, new Map()]]); // the pieces of both walls by k
  cliffs(ctx, middle);
  outerWall(ctx, middle, damage);
  innerWall(ctx, middle, damage);
  guns(ctx, middle, damage);
  yard(ctx, middle, damage);
  if (damage) scars(ctx, middle);
  clearBands(ctx, ...middle);
  reeds(ctx, middle);
  ctx.anchors.afield = R.heads.at.map((t) => Object.values(behind(middle, R.heads.r, NORTH + t, 0, 0)));
}

/** The last night: barricades on the slope of rubble in the hole of the outer wall, row behind row; the road stays open. */
function barricade(ctx, middle) {
  const { rows, long, gap, pieces } = R.wrecked.barricades, OPEN = { forbid: M.WATER | M.ROAD, gap: 0 };
  for (const [r, over, shift] of rows) {
    for (let s = -over * r + shift; s + long <= over * r; s += long + gap) {
      pileUp(ctx, long, (t) => { const a = NORTH + (s + t) / r; return { ...behind(middle, r, a, 0, 0), a }; }, ctx.groupSeq++, OPEN, pieces, true);
    }
  }
}

/** The last night: what the town's buildings look like after the first (once everything stands), and what bars the hole in the wall. */
export function batter(ctx) {
  const def = ctx.recipe.special?.rampart;
  if (!def?.damage) return;
  const { rng } = ctx, HOMES = new Set(['house', 'shop', 'apartment', 'church', 'barn', 'greenhouse', 'building', 'warehouse', 'kiosk']);
  for (const o of ctx.obstacles) {
    if (!HOMES.has(o.kind) || o.damage !== undefined || !inArena(ctx, o.x, o.y)) continue;
    if (o.style !== 'command' && rng.chance(R.wrecked.houses) && o.hw <= 130) Object.assign(o, { kind: 'ruin', style: 'brick', height: Math.min(o.height * 0.6, 90), floors: undefined });
    else o.damage = rng.range(0.25, 0.8);
  }
  barricade(ctx, middleOf(ctx));
}
