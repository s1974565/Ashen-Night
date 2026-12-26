// Radio callouts: allyCallout {id, kind, x, y, name, allyType}, rate-limited globally, per kind and per ally so the radio
// carries the important lines (contact, a big one, man down) without chatter.
import { ALLY_CALLOUTS as C } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { squadState } from './state.js';

/** Emit a callout for ally a if the clocks allow it (and its chance rolls); returns true when it was said. */
export function callout(world, a, kind) {
  const calls = squadState(world).calls, t = world.time;
  if (t - calls.any < C.gap || t - (calls.kind[kind] ?? -Infinity) < C.cd[kind] || t - a.ai.callT < C.perAlly) return false;
  if (!a.ai.rng.chance(C.chance[kind])) return false;
  calls.any = t;
  calls.kind[kind] = t;
  a.ai.callT = t;
  world.events.emit('allyCallout', { id: a.id, kind, x: a.x, y: a.y, name: a.name, allyType: a.type });
  return true;
}

/** The living ally nearest (x, y) within hearing range, or null. */
export function nearestListener(list, x, y) {
  let best = null, bd = C.hearing * C.hearing;
  for (const o of list) {
    if (o.dead) continue;
    const d2 = dist2(o.x, o.y, x, y);
    if (d2 < bd) { bd = d2; best = o; }
  }
  return best;
}
