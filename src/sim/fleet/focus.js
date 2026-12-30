// Where the two ships that come lay their shells: a field that lies on the thickest of the enemy and moves on after them, wave by wave (ARMADA.focus), into the town as well: by then there is nothing left there to spare but who fights, and round these it is left out (bands.js isOurs). world.fleet.focus: {x, y}, its middle, null before the first wave.
import { ARMADA, ENEMIES } from '../../config/index.js';
import { clamp } from '../../core/math.js';

const { focus: F, keep: KEEP } = ARMADA, N = Math.ceil((2 * F.reach) / F.cell), ACROSS = Math.round(F.wide / F.cell), DOWN = Math.round(F.deep / F.cell);
const sums = new Float64Array((N + 1) * (N + 1)); // of all cells north and west of a corner

/** What e counts for: a giant for many, whoever is far from the player for less, and whoever is so near that no shell may fall there for nothing. */
function weightOf(e, p) {
  const d = Math.hypot(e.x - p.x, e.y - p.y);
  return d < KEEP.clear ? 0 : (F.weighs[e.type] ?? 1) * (1 - (1 - F.least) * clamp((d - F.near) / (F.far - F.near), 0, 1));
}

/** The field of that size with most in it, {x, y, most}, and what the one around `now` holds (`here`). */
function heaviest(world, now) {
  const { player: p, enemies } = world, x0 = p.x - F.reach, y0 = p.y - F.reach, best = { x: p.x, y: p.y - F.deep, most: 0, here: 0 };
  sums.fill(0);
  for (const e of enemies) {
    if (e.dead || ENEMIES[e.type].static) continue;
    const i = Math.floor((e.x - x0) / F.cell), j = Math.floor((e.y - y0) / F.cell), weight = weightOf(e, p);
    if (now && Math.abs(e.x - now.x) < F.wide / 2 && Math.abs(e.y - now.y) < F.deep / 2) best.here += weight;
    if (i >= 0 && j >= 0 && i < N && j < N) sums[(j + 1) * (N + 1) + i + 1] += weight;
  }
  for (let j = 1; j <= N; j++) for (let i = 1, row = 0; i <= N; i++) {
    row += sums[j * (N + 1) + i];
    sums[j * (N + 1) + i] = row + sums[(j - 1) * (N + 1) + i];
  }
  for (let j = 0; j + DOWN <= N; j++) {
    const y = y0 + (j + DOWN / 2) * F.cell;
    for (let i = 0; i + ACROSS <= N; i++) {
      const a = j * (N + 1) + i, b = a + DOWN * (N + 1), n = sums[b + ACROSS] - sums[b] - sums[a + ACROSS] + sums[a];
      if (n > best.most + 1e-6) Object.assign(best, { x: x0 + (i + ACROSS / 2) * F.cell, y, most: n });
    }
  }
  return best.most ? centred(enemies, p, best) : best;
}

/** The same field moved so that its middle lies where the middle of those in it is. */
function centred(enemies, p, best) {
  let x = 0, y = 0, sum = 0;
  for (const e of enemies) {
    if (e.dead || ENEMIES[e.type].static || Math.abs(e.x - best.x) > F.wide / 2 || Math.abs(e.y - best.y) > F.deep / 2) continue;
    const w = weightOf(e, p);
    x += e.x * w; y += e.y * w; sum += w;
  }
  return sum ? Object.assign(best, { x: x / sum, y: y / sum }) : best;
}

/** Before a wave: the first lies on the thickest crowd there is, the next go after it, never far at once. */
export function moveFocus(world, fleet) {
  const now = fleet.focus, { x, y, most, here } = heaviest(world, now);
  if (!now) return void (fleet.focus = { x, y });
  if (most <= here * F.stays) return;
  const dx = x - now.x, dy = y - now.y, k = Math.min(1, F.step / (Math.hypot(dx, dy) || 1));
  fleet.focus = { x: now.x + dx * k, y: now.y + dy * k };
}

/** Is y, give or take `slip`, in the field across which the shells fall? */
export const isShelled = ({ focus }, y, slip = 0) => !!focus && Math.abs(y - focus.y) < F.deep / 2 + slip;
/** The y next to that field on its far side. */
export const pastFocus = ({ focus }, slip) => focus.y - F.deep / 2 - slip;
/** And on its near side; nowhere before there is one. */
export const beforeFocus = ({ focus }, slip) => (focus ? focus.y + F.deep / 2 + slip : Infinity);
