// The machines that are left after dawn, as the few places where they stand: {x, y, n}, at most DAWN_UI.groups of them. The places
// are kept from one look to the next and glide along with their machines, so that a mark neither jumps nor flickers.
import { DAWN_UI } from '../../config/ui.js';
import { dist2 } from '../../core/math.js';
import { eachLeft } from '../../sim/director.js';

const { groups: MOST, spread, every, glide } = DAWN_UI;

export function createRemnants(world) {
  let groups = [], due = -Infinity, seen = 0;

  function nearestTo(x, y) {
    let nearest = null, best = Infinity;
    for (const g of groups) {
      const d = dist2(g.cx, g.cy, x, y);
      if (d < best) { best = d; nearest = g; }
    }
    return best < spread ** 2 || groups.length >= MOST ? nearest : null;
  }

  /** Everybody goes to the nearest place, or begins one; the place then lies in the middle of its own. */
  function look() {
    for (const g of groups) g.n = g.sx = g.sy = 0;
    eachLeft(world, (x, y) => {
      let g = nearestTo(x, y);
      if (!g) groups.push(g = { x, y, cx: x, cy: y, n: 0, sx: 0, sy: 0 });
      g.n++;
      g.sx += x;
      g.sy += y;
    });
    groups = groups.filter((g) => g.n);
    for (const g of groups) { g.cx = g.sx / g.n; g.cy = g.sy / g.n; }
    // two that have come together are one from now on: the larger takes the other's machines at the next look
    groups = groups.filter((g) => !groups.some((o) => (o.n > g.n || (o.n === g.n && groups.indexOf(o) < groups.indexOf(g))) && dist2(o.cx, o.cy, g.cx, g.cy) < (spread / 2) ** 2));
  }

  /** The first look: the places are found over two rounds more, and the marks stand there at once. */
  function settle() {
    for (let i = 0; i < 2; i++) look();
    for (const g of groups) { g.x = g.cx; g.y = g.cy; }
  }

  return function remnants() {
    const { time } = world, dt = time - seen;
    seen = time;
    if (time >= due) {
      if (!groups.length) settle();
      look();
      due = time + every;
    }
    const k = 1 - Math.exp(-dt * glide);
    for (const g of groups) { g.x += (g.cx - g.x) * k; g.y += (g.cy - g.y) * k; }
    return groups;
  };
}
