// Which of the labels in the world may be read this frame. What the night is about always may; what stands on the player's side (a target
// that is `quiet`) only from near by or under the crosshair, a few at a time. Where two would lie over one another the one that matters more stays, then the nearer.
import { LABEL_UI as L } from '../../config/ui.js';
import { clamp } from '../../core/math.js';

/** What comes first where there is no room for both: where a giant can be hurt, a threat and the place to go to now, then the night's own things, then what the player called, then the rest of their side. */
export const rankOf = (t) => (t.ring ? 4 : t.quiet ? (t.dot ? 1 : 0) : t.urgent || t.strong ? 3 : 2);

/** How far the crosshair lies beside something of the player's side, px on the screen (W × H); Infinity where it is not on it, between its foot and its label. */
function aside({ t, d, x, y, foot, off, seen }, W, H) {
  if (!t.quiet || off || d > L.aimed) return Infinity;
  const slack = L.slack * (seen ? L.keep : 1), by = Math.abs(x - W / 2);
  return by < Math.max(0, foot - y) * L.girth + slack && H / 2 > y - slack && H / 2 < foot + slack ? by : Infinity;
}

/** Near enough to be read without a look at it; one that is read stays so a little farther out. */
const near = ({ t, d, off, seen }) => !t.quiet || (!t.aimed && !off && d < L.near * (seen ? L.keep : 1));

/** How wide a line of a label is, px. */
export function widthOf(text, size) {
  let em = 0;
  for (const c of text) em += c > '\u2e7f' ? L.letter.wide : L.letter.narrow;
  return em * size + L.pad;
}

/** The room its words take on the screen, into `box`: over its point, or below it at the edge of the view. */
function measure({ t, x, y, off, box }) {
  const size = t.strong ? L.size.strong : L.size.plain, bar = t.bar === null ? 0 : t.quiet ? L.bar.quiet : L.bar.plain;
  const half = Math.max(widthOf(t.label, size), bar) / 2, high = size + (t.quiet ? 0 : L.size.metres) + (bar ? L.bar.high : 0) + L.pad, lift = t.icon ? L.lift.icon : L.lift.plain;
  box.x0 = x - half;
  box.x1 = x + half;
  box.y0 = off && !t.strong ? y + lift : y - lift - high;
  box.y1 = box.y0 + high;
}

const over = (a, b) => a.x0 < b.x1 + L.gap && b.x0 < a.x1 + L.gap && a.y0 < b.y1 + L.gap && b.y0 < a.y1 + L.gap;
const farness = (s) => (s.under ? 0 : s.d * (s.seen ? L.stay : 1)); // the one that is read stays while another is only just nearer
const byWeight = (a, b) => rankOf(b.t) - rankOf(a.t) || farness(a) - farness(b);

/** The room to the left and right of the crosshair where the lines of the gun and the rockets stand. */
function beside(W, H) {
  const { from, to, up, down, unit: [least, share, most] } = L.loads, u = clamp(H * share, least, most), y0 = H / 2 - up * u, y1 = H / 2 + down * u;
  return [-1, 1].map((side) => ({ aside: true, box: { x0: W / 2 + Math.min(side * from, side * to) * u, x1: W / 2 + Math.max(side * from, side * to) * u, y0, y1 } }));
}

/** Sets `read` of each spot {t: the target, d: how far, x, y, foot: the screen height of its foot, off: at the edge of the view, seen: read until now, box}. */
export function pickLabels(spots, W, H) {
  const kept = beside(W, H);
  let quiet = 0, aimed = null, least = Infinity;
  for (const s of spots) {
    const by = aside(s, W, H);
    s.under = false;
    if (by < least) { least = by; aimed = s; }
  }
  if (aimed) aimed.under = true; // the one the crosshair is on, or the most
  for (const s of [...spots].sort(byWeight)) {
    s.read = false;
    if (!s.t.label && s.t.bar === null) continue;
    if (!(s.under || near(s)) || (s.t.quiet && !s.under && quiet >= L.most)) continue;
    measure(s);
    if (kept.some((k) => over(k.box, s.box) && !(k.aside && s.t.strong))) continue;
    s.read = true;
    kept.push(s);
    if (s.t.quiet) quiet++;
  }
}
