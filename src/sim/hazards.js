// Telegraphs: every area attack is shown on the ground before it lands.
import { FAIRNESS } from '../config/index.js';

/** Show a telegraph (never shorter than FAIRNESS.minTelegraph) and return the stored hazard. */
export function addHazard(world, h) {
  const total = Math.max(FAIRNESS.minTelegraph, h.t);
  const hz = { ...h, t: total, total, tick: 0 };
  world.hazards.push(hz);
  world.events.emit('telegraph', { kind: h.kind, x: h.x, y: h.y, r: h.r, source: h.source, t: total, enemy: h.owner?.type });
  return hz;
}

/** Take an attacker's telegraphs back (it was stunned, or walks away): nothing lands untold, nothing told stays behind. */
export function cancelHazards(world, owner) {
  world.hazards = world.hazards.filter((h) => h.owner !== owner);
}
