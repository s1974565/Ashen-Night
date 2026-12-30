// Radio callouts: allyCallout {id, kind, x, y, name, allyType}, rate-limited globally, per kind and per ally so the radio
// carries the important lines (contact, a big one, man down) without chatter.
import { ALLY_CALLOUTS } from '../../config/index.ts';
import { dist2 } from '../../core/math.ts';
import { squadState } from './state.ts';
import type { Ally, World } from '../types.ts';

/** Emit a callout for the ally if the clocks allow it (and its chance rolls); returns true when it was said. */
export function callout(world: World, ally: Ally, kind: keyof typeof ALLY_CALLOUTS.cd) {
  const calls = squadState(world).calls, now = world.time;
  if (now - calls.any < ALLY_CALLOUTS.gap || now - (calls.kind[kind] ?? -Infinity) < ALLY_CALLOUTS.cd[kind] || now - ally.ai.callT < ALLY_CALLOUTS.perAlly) return false;
  if (!ally.ai.rng.chance(ALLY_CALLOUTS.chance[kind])) return false;
  calls.any = now;
  calls.kind[kind] = now;
  ally.ai.callT = now;
  world.events.emit('allyCallout', { id: ally.id, kind, x: ally.x, y: ally.y, name: ally.name, allyType: ally.type });
  return true;
}

/** The living ally nearest (x, y) within hearing range, or null. */
export function nearestListener(list: Ally[], pointX: number, pointY: number) {
  let best = null, bestDistanceSq = ALLY_CALLOUTS.hearing * ALLY_CALLOUTS.hearing;
  for (const candidate of list) {
    if (candidate.dead) continue;
    const distanceSq = dist2(candidate.x, candidate.y, pointX, pointY);
    if (distanceSq < bestDistanceSq) { bestDistanceSq = distanceSq; best = candidate; }
  }
  return best;
}
