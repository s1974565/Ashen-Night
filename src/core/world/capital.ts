// The capital on the horizon: how the land opens toward it, and when half of it lies dark.
import { CAPITAL } from '../../config/index.ts';
import { lerp, smoothstep } from '../math.ts';

/** How much of the land's height is left in the direction `az` (rad) from the middle of a map with this view of the capital: `least` in the gap, 1 beside it. */
export function gapAt(capital: { az: number; half: number } | null | undefined, az: number, least: number) {
  if (!capital) return 1;
  const off = Math.abs(Math.atan2(Math.sin(az - capital.az), Math.cos(az - capital.az)));
  return lerp(least, 1, smoothstep(capital.half + CAPITAL.gap.beside, capital.half + CAPITAL.gap.closed, off));
}

/**
 * Whether its eastern half is without power. The station that feeds it stands in the town of the second night: it falls there before the
 * player's eyes, or by dawn where they chose the other building; from then on the story says so (mods.cityDark, story/consequences.ts).
 */
export const blackout = ({ mods, mission, structures, dawn }: {
  mods: { cityDark?: unknown }; mission: { defendTarget?: string }; structures: { kind?: string; hp: number }[];
  dawn?: unknown
}) => !!mods.cityDark
  || structures.some((structure) => structure.kind === 'generator' && structure.hp <= 0) || (mission.defendTarget === 'clinic' && !!dawn);

/** The middle of the capital on a map, [x, y] in units; null where there is none. */
export const capitalAt = ({ capital, arena }: { capital?: { az: number; km: number } | null; arena: { w: number; h: number } }): [number, number] | null => (capital ? [
  arena.w / 2 + Math.cos(capital.az) * capital.km * 10000,
  arena.h / 2 + Math.sin(capital.az) * capital.km * 10000
] : null);
