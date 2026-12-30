import type { Point } from '../../core/math.ts';
import type { Aim } from '../terrain.ts';
import type { Context, Placement } from './types.ts';
// What people throw up in an hour (HASTY): cars, containers, sandbags, whatever is at hand, end to end and none of it straight.
import { STRONGPOINT } from '../../config/missions/emplacements.ts';
import { HASTY } from '../../config/missions/outskirts.ts';
import { OBSTACLE_SIZE } from '../../config/world/worldgen.ts';
import { TAU } from '../../core/math.ts';
import { MASK } from './context.ts';
import { place } from './place.ts';

const DRY = { forbid: MASK.WATER };

type Pile = readonly (readonly (string | number | { hh: [number,number], h: [number,number] })[])[];
type Part = [string, number, string?, { hh: [number,number], h: [number,number] }?];
function pickPiece({ rng }: Context, pieces: Pile) {
  let radius = rng.next() * pieces.reduce((sum, [, weight]) => sum + (weight as number), 0);
  return pieces.find(([, weight]) => (radius -= weight as number) < 0) ?? pieces[0];
}

/** Pile it up over `long` units of a way: at(s) -> {x, y, a (what it faces)}. pieces: what of (HASTY.pieces). over: one fires over it, whatever its height. */
export function pileUp(context: Context, long: number, at: (distance: number) => Point & { a: number }, group: number, opts: Placement = DRY, pieces: Pile = HASTY.pieces, over = false) {
  const { rng } = context, askew = (by: number) => rng.range(-by, by);
  for (let step = 0; step < long;) {
    const [kind, , style, size] = pickPiece(context, pieces) as Part, [least, most] = OBSTACLE_SIZE[kind].hw!, room = (long - step) / 2;
    if (room < least * 0.8) return;
    const hw = Math.min(rng.range(least, most), Math.max(room, least)), { x: positionX, y: positionY, a: angle } = at(Math.min(long - hw, step + hw)), off = askew(HASTY.stray);
    const scenery = place(
      context, kind,
      { fuel: 'dry', x: positionX + Math.cos(angle) * off, y: positionY + Math.sin(angle) * off, rot: angle + TAU / 4 + askew(HASTY.skew), hw, style, group, ...(size && { hh: rng.range(...size.hh), height: rng.range(...size.h) }), ...(over && { shots: false }) },
      opts
    );
    if (scenery) scenery.piled = true; // the swarm bites its way through it (OBSTACLE_TUNING.gnawed)
    step += 2 * hw + HASTY.gap;
  }
}

/** A barricade around the front of the gun at {x, y, aim}: {at (how far out), over (rad), pieces}; what it has no room for is left out. */
export function screenGun(context: Context, { x: positionX, y: positionY, aim }: Aim, { at, over, pieces }: { at: number, over: number, pieces: Pile }, opts?: Placement) {
  pileUp(
    context, at * over,
    (distanceAlong) => { const angle = aim - over / 2 + distanceAlong / at; return { x: positionX + Math.cos(angle) * at, y: positionY + Math.sin(angle) * at, a: angle }; },
    context.groupSeq++, opts, pieces
  );
}

// Place the ring last on ground kept clear for the objective. Its first opening faces the player.
const { ring, guns } = STRONGPOINT;
const spot = ([positionX, positionY]: readonly number[], radius: number, angle: number) => ({ x: positionX + Math.cos(angle) * radius, y: positionY + Math.sin(angle) * radius });

export function placeStrongpoint(context: Context) {
  const { player, structures } = context.anchors;
  const { defendTarget } = context.mission;
  const middle = defendTarget && structures?.[defendTarget];
  if (!middle || context.recipe.special?.powerplant || context.recipe.special?.station) return; // those have an outer line of their own (works.ts, station.ts)
  const share = TAU / ring.openings, turn = share / 2 - Math.asin(ring.gap / 2 / ring.r), group = context.groupSeq++;
  const first = Math.atan2(player[1] - middle[1], player[0] - middle[0]);
  for (let slot = 0; slot < ring.openings; slot++) {
    const mid = first + (slot + 0.5) * share;
    pileUp(context, 2 * turn * ring.r, (distanceAlong) => {
      const angle = mid - turn + distanceAlong / ring.r;
      return { ...spot(middle, ring.r, angle), a: angle };
    }, group);
    for (const progress of guns.turns) context.strongpoint.push({ ...spot(middle, guns.r, mid + progress), aim: mid + progress });
  }
}
