// What people throw up in an hour (HASTY): cars, containers, sandbags, whatever is at hand, end to end and none of it straight.
import { HASTY } from '../../config/outskirts.js';
import { OBSTACLE_SIZE } from '../../config/worldgen.js';
import { TAU } from '../../core/math.js';
import { M } from './context.js';
import { place } from './place.js';

const DRY = { forbid: M.WATER };

function pickPiece({ rng }, pieces) {
  let r = rng.next() * pieces.reduce((sum, [, weight]) => sum + weight, 0);
  return pieces.find(([, weight]) => (r -= weight) < 0) ?? pieces[0];
}

/** Pile it up over `long` units of a way: at(s) -> {x, y, a (what it faces)}. pieces: what of (HASTY.pieces). over: one fires over it, whatever its height. */
export function pileUp(ctx, long, at, group, opts = DRY, pieces = HASTY.pieces, over = false) {
  const { rng } = ctx, askew = (by) => rng.range(-by, by);
  for (let s = 0; s < long;) {
    const [kind, , style, size] = pickPiece(ctx, pieces), [least, most] = OBSTACLE_SIZE[kind].hw, room = (long - s) / 2;
    if (room < least * 0.8) return;
    const hw = Math.min(rng.range(least, most), Math.max(room, least)), { x, y, a } = at(Math.min(long - hw, s + hw)), off = askew(HASTY.stray);
    const o = place(ctx, kind, { fuel: 'dry', x: x + Math.cos(a) * off, y: y + Math.sin(a) * off, rot: a + TAU / 4 + askew(HASTY.skew), hw, style, group, ...(size && { hh: rng.range(...size.hh), height: rng.range(...size.h) }), ...(over && { shots: false }) }, opts);
    if (o) o.piled = true; // the swarm bites its way through it (OBSTACLE_TUNING.gnawed)
    s += 2 * hw + HASTY.gap;
  }
}

/** A barricade around the front of the gun at {x, y, aim}: {at (how far out), over (rad), pieces}; what it has no room for is left out. */
export function screenGun(ctx, { x, y, aim }, { at, over, pieces }, opts) {
  pileUp(ctx, at * over, (s) => { const a = aim - over / 2 + s / at; return { x: x + Math.cos(a) * at, y: y + Math.sin(a) * at, a }; }, ctx.groupSeq++, opts, pieces);
}
