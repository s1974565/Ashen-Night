// Which of the labels in the world may be read this frame. What the night is about always may; what stands on the player's side (a target
// that is `quiet`) only from near by or under the crosshair, a few at a time. Where two would lie over one another the one that matters more stays, then the nearer.
import { LABEL_UI } from '../../config/presentation/ui.ts';
import { clamp } from '../../core/math.ts';
import type { Target } from './targets.ts';

type Box = { x0: number; x1: number; y0: number; y1: number };
export interface LabelSpot {
  t: Target;
  d: number;
  x: number;
  y: number;
  foot: number;
  off: boolean;
  seen: boolean;
  box: Box;
  under: boolean;
  read: boolean;
}

/** What comes first where there is no room for both: where a giant can be hurt, a threat and the place to go to now, then the night's own things, then what the player called, then the rest of their side. */
export const rankOf = (target: Target) => (target.ring ? 4 : target.quiet ? (target.dot ? 1 : 0) : target.urgent || target.strong ? 3 : 2);

/** How far the crosshair lies beside something of the player's side, px on the screen (W × H); Infinity where it is not on it, between its foot and its label. */
function aside({ t: target, d: distance, x: pointX, y: pointY, foot, off, seen }: LabelSpot, viewWidth: number, viewHeight: number) {
  if (!target.quiet || off || distance > LABEL_UI.aimed) return Infinity;
  const slack = LABEL_UI.slack * (seen ? LABEL_UI.keep : 1), by = Math.abs(pointX - viewWidth / 2);
  return by < Math.max(0, foot - pointY) * LABEL_UI.girth + slack && viewHeight / 2 > pointY - slack && viewHeight / 2 < foot + slack ? by : Infinity;
}

/** Near enough to be read without a look at it; one that is read stays so a little farther out. */
const near = ({ t: target, d: distance, off, seen }: LabelSpot) => !target.quiet || (!target.aimed && !off && distance < LABEL_UI.near * (seen ? LABEL_UI.keep : 1));

/** How wide a line of a label is, px. */
export function widthOf(text: string, size: number) {
  let em = 0;
  for (const character of text) em += character > '\u2e7f' ? LABEL_UI.letter.wide : LABEL_UI.letter.narrow;
  return em * size + LABEL_UI.pad;
}

/** The room its words take on the screen, into `box`: over its point, or below it at the edge of the view. */
function measure({ t: target, x: pointX, y: pointY, off, box }: LabelSpot) {
  const size = target.strong ? LABEL_UI.size.strong : LABEL_UI.size.plain, bar = target.bar === null ? 0 : target.quiet ? LABEL_UI.bar.quiet : LABEL_UI.bar.plain;
  const half = Math.max(widthOf(target.label, size), bar) / 2, high = size + (target.quiet ? 0 : LABEL_UI.size.metres) + (bar ? LABEL_UI.bar.high : 0) + LABEL_UI.pad, lift = target.icon ? LABEL_UI.lift.icon : LABEL_UI.lift.plain;
  box.x0 = pointX - half;
  box.x1 = pointX + half;
  box.y0 = off && !target.strong ? pointY + lift : pointY - lift - high;
  box.y1 = box.y0 + high;
}

const over = (first: Box, second: Box) => first.x0 < second.x1 + LABEL_UI.gap && second.x0 < first.x1 + LABEL_UI.gap && first.y0 < second.y1 + LABEL_UI.gap && second.y0 < first.y1 + LABEL_UI.gap;
const farness = (spot: LabelSpot) => (spot.under ? 0 : spot.d * (spot.seen ? LABEL_UI.stay : 1)); // the one that is read stays while another is only just nearer
const byWeight = (first: LabelSpot, second: LabelSpot) => rankOf(second.t) - rankOf(first.t) || farness(first) - farness(second);

/** The room to the left and right of the crosshair where the lines of the gun and the rockets stand. */
function beside(viewWidth: number, viewHeight: number) {
  const { from, to, up, down, unit: [least, share, most] } = LABEL_UI.loads, unit = clamp(viewHeight * share, least, most), y0 = viewHeight / 2 - up * unit, y1 = viewHeight / 2 + down * unit;
  return [-1, 1].map((side) => ({ aside: true, box: { x0: viewWidth / 2 + Math.min(side * from, side * to) * unit, x1: viewWidth / 2 + Math.max(side * from, side * to) * unit, y0, y1 } }));
}

/** Sets `read` of each spot {t: the target, d: how far, x, y, foot: the screen height of its foot, off: at the edge of the view, seen: read until now, box}. */
export function pickLabels(spots: LabelSpot[], viewWidth: number, viewHeight: number) {
  const kept: { aside?: boolean; box: Box }[] = beside(viewWidth, viewHeight);
  let quiet = 0, aimed = null, least = Infinity;
  for (const spot of spots) {
    const by = aside(spot, viewWidth, viewHeight);
    spot.under = false;
    if (by < least) { least = by; aimed = spot; }
  }
  if (aimed) aimed.under = true; // the one the crosshair is on, or the most
  for (const spot of [...spots].sort(byWeight)) {
    spot.read = false;
    if (!spot.t.label && spot.t.bar === null) continue;
    if (!(spot.under || near(spot)) || (spot.t.quiet && !spot.under && quiet >= LABEL_UI.most)) continue;
    measure(spot);
    if (kept.some((keptLabel) => over(keptLabel.box, spot.box) && !(keptLabel.aside && spot.t.strong))) continue;
    spot.read = true;
    kept.push(spot);
    if (spot.t.quiet) quiet++;
  }
}
