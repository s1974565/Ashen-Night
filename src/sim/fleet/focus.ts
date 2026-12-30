import type { Player, Enemy, Fleet, World } from '../types.ts';
import type { Point } from '../../core/math.ts';
// Where the two ships that come lay their shells: a field that lies on the thickest of the enemy and moves on after them, wave by wave (ARMADA.focus), into the town as well: by then there is nothing left there to spare but who fights, and round these it is left out (bands.ts isOurs). world.fleet.focus: {x, y}, its middle, null before the first wave.
import { ARMADA, ENEMIES } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';

const { focus: FOCUS, keep: KEEP } = ARMADA, cells = Math.ceil((2 * FOCUS.reach) / FOCUS.cell), ACROSS = Math.round(FOCUS.wide / FOCUS.cell), DOWN = Math.round(FOCUS.deep / FOCUS.cell);
const sums = new Float64Array((cells + 1) * (cells + 1)); // of all cells north and west of a corner

/** What e counts for: a giant for many, whoever is far from the player for less, and whoever is so near that no shell may fall there for nothing. */
function weightOf(enemy: Enemy, player: Player) {
  const distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
  return distance < KEEP.clear ? 0 : (FOCUS.weighs[enemy.type as keyof typeof FOCUS.weighs] ?? 1) * (1 - (1 - FOCUS.least) * clamp((distance - FOCUS.near) / (FOCUS.far - FOCUS.near), 0, 1));
}

/** The field of that size with most in it, {x, y, most}, and what the one around `now` holds (`here`). */
function heaviest(world: World, now: Point | null) {
  const { player, enemies } = world, x0 = player.x - FOCUS.reach, y0 = player.y - FOCUS.reach, best = { x: player.x, y: player.y - FOCUS.deep, most: 0, here: 0 };
  sums.fill(0);
  for (const enemy of enemies) {
    if (enemy.dead || ENEMIES[enemy.type].static) continue;
    const column = Math.floor((enemy.x - x0) / FOCUS.cell), rowIndex = Math.floor((enemy.y - y0) / FOCUS.cell), weight = weightOf(enemy, player);
    if (now && Math.abs(enemy.x - now.x) < FOCUS.wide / 2 && Math.abs(enemy.y - now.y) < FOCUS.deep / 2) best.here += weight;
    if (column >= 0 && rowIndex >= 0 && column < cells && rowIndex < cells) sums[(rowIndex + 1) * (cells + 1) + column + 1] += weight;
  }
  for (let rowIndex = 1; rowIndex <= cells; rowIndex++) for (let column = 1, row = 0; column <= cells; column++) {
    row += sums[rowIndex * (cells + 1) + column];
    sums[rowIndex * (cells + 1) + column] = row + sums[(rowIndex - 1) * (cells + 1) + column];
  }
  for (let rowIndex = 0; rowIndex + DOWN <= cells; rowIndex++) {
    const worldY = y0 + (rowIndex + DOWN / 2) * FOCUS.cell;
    for (let column = 0; column + ACROSS <= cells; column++) {
      const upper = rowIndex * (cells + 1) + column, lower = upper + DOWN * (cells + 1), count = sums[lower + ACROSS] - sums[lower] - sums[upper + ACROSS] + sums[upper];
      if (count > best.most + 1e-6) Object.assign(best, { x: x0 + (column + ACROSS / 2) * FOCUS.cell, y: worldY, most: count });
    }
  }
  return best.most ? centred(enemies, player, best) : best;
}

/** The same field moved so that its middle lies where the middle of those in it is. */
function centred(enemies: Enemy[], player: Player, best: Point & { most: number; here: number }) {
  let worldX = 0, worldY = 0, sum = 0;
  for (const enemy of enemies) {
    if (enemy.dead || ENEMIES[enemy.type].static || Math.abs(enemy.x - best.x) > FOCUS.wide / 2 || Math.abs(enemy.y - best.y) > FOCUS.deep / 2) continue;
    const weight = weightOf(enemy, player);
    worldX += enemy.x * weight; worldY += enemy.y * weight; sum += weight;
  }
  return sum ? Object.assign(best, { x: worldX / sum, y: worldY / sum }) : best;
}

/** Before a wave: the first lies on the thickest crowd there is, the next go after it, never far at once. */
export function moveFocus(world: World, fleet: Fleet) {
  const now = fleet.focus, { x: worldX, y: worldY, most, here } = heaviest(world, now);
  if (!now) return void (fleet.focus = { x: worldX, y: worldY });
  if (most <= here * FOCUS.stays) return;
  const dx = worldX - now.x, dy = worldY - now.y, factor = Math.min(1, FOCUS.step / (Math.hypot(dx, dy) || 1));
  fleet.focus = { x: now.x + dx * factor, y: now.y + dy * factor };
}

/** Is y, give or take `slip`, in the field across which the shells fall? */
export const isShelled = ({ focus }: Fleet, worldY: number, slip = 0) => !!focus && Math.abs(worldY - focus.y) < FOCUS.deep / 2 + slip;
/** The y next to that field on its far side. */
export const pastFocus = ({ focus }: Fleet, slip: number) => focus!.y - FOCUS.deep / 2 - slip;
/** And on its near side; nowhere before there is one. */
export const beforeFocus = ({ focus }: Fleet, slip: number) => (focus ? focus.y + FOCUS.deep / 2 + slip : Infinity);
