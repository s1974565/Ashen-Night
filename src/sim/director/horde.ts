import type { Formation } from '../../config/index.ts';
import type { Pair, World } from '../types.ts';
// The horde: the ground gives way at two places side by side (DIFFICULTY.mouths), a thousand climb out at each and march in as one body, and as many as die come after them, out of the next
// pair of places, until all of it is spent. It is the last thing a night sends before dawn (director/dawn.ts), and what free play sends every few pushes. While it is on (world.horde)
// only the convoy's surviving nests still send new groups.
import { HORDE } from '../../config/index.ts';
import { dist2 } from '../../core/math.ts';
import { quicken } from '../calls.ts';
import { crowdSpot, roomToward } from '../spawn.ts';
import { emitAssault, startAssault } from './assault.ts';

/** How long before dawn the last horde of this night is announced, s; 0 where none comes. */
export const leadOf = ({ mission: { horde } }: World) => (horde ? horde.lead ?? HORDE.lead : 0);

/**
 * When dawn breaks: at a set time, or so long after the night's objective is met (world.metAt) that its last horde has come; later by
 * what held that up (world.held).
 */
export const dawnAt = (world: World) => world.held + (world.mission.duration || (world.metAt ?? Infinity) + HORDE.rest + leadOf(world));

/** How far the night has come, s: what it plans by the clock waits while its dawn is held up. */
export const nightTime = (world: World) => world.time - world.held;

/** Where wave `turn` of it climbs out, [[x, y]..]: the nearest of the places the mission fixes, the others by turns, or side by side on the front, as far off as the arena goes. */
function sitesOf(world: World, angle: number, turn: number): Pair[] {
  const { heads, player: player, diff: { mouths } } = world, { ahead, apart, headSpread } = HORDE;
  if (world.convoy) {
    const { flanks } = world.convoy;
    return Array.from({ length: mouths }, (_, index) => flanks[(turn * mouths + index) % flanks.length]);
  }
  if (heads) {
    const near = [...heads].sort((coordinates, otherCoordinates) => dist2(coordinates[0], coordinates[1], player.x, player.y) - dist2(
      otherCoordinates[0], otherCoordinates[1], player.x, player.y
    )), most = Math.min(mouths, near.length);
    return Array.from({ length: most }, (_, index) => near[(turn + index) % near.length]);
  }
  const other = angle + (turn % 2 ? (turn % 4 === 1 ? 1 : -1) * HORDE.turn : 0);
  return Array.from({ length: mouths }, (_, index) => {
    const column = other + (index - (mouths - 1) / 2) * apart, radius = Math.max(headSpread * 0.8, Math.min(ahead, roomToward(world, column) - headSpread * 0.6));
    return [player.x + Math.cos(column) * radius, player.y + Math.sin(column) * radius];
  });
}

/** The next one of them comes out, and it is time for the next wave where the last one is out: {wave} counts on, and the ship makes up for some of the strikes. */
function climbOut(world: World) {
  const horde = world.horde!, assault = world.assault!;
  if (horde.sent >= horde.wave * horde.each && horde.wave < horde.of) {
    assault.sites = sitesOf(world, assault.a, horde.wave++);
    quicken(world, HORDE.refresh);
    emitAssault(world, assault, 'next');
  }
  return crowdSpot(world, ...assault.sites![horde.sent++ % assault.sites!.length], HORDE.headSpread);
}

/**
 * Announce it: the ship makes every strike ready, for this is what they are for. budget: points for the entire horde.
 * world.horde: {wave (as many as climb out at one set of places), of, each: how many that is, sent (are out), n (all of it)} while it is on.
 */
export function callHorde(world: World, { budget, formation }: { budget: number, formation: Formation }) {
  const home = world.horde = { wave: 1, of: 1, each: HORDE.each * world.diff.mouths, sent: 0, n: 0 };
  quicken(world, 1);
  startAssault(world, budget, formation, HORDE, { sites: (world, assault) => sitesOf(world, assault.a, 0), place: climbOut, most: Math.round(home.each * HORDE.deep) });
  home.n = world.assault!.n;
  home.of = Math.max(1, Math.round(home.n / home.each));
}

/** Is all of it out? */
export const isSpent = (world: World) => world.horde!.sent >= world.horde!.n;
