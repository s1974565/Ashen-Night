// Telegraphs: every area attack is shown on the ground before it lands.
import { ENEMIES, ENEMY_AI, FAIRNESS } from '../config/index.js';

/**
 * What one attack of a machine may still take from the player, as shares of their full armour: {left, pace: at most so much a tick}; undefined where its type sets no limit (`most`).
 * Whatever belongs to the same attack shares one. A beam that comes after them spreads it over all the time it burns.
 */
export function purseOf(type, { kind, runs, active } = {}) {
  const { most } = ENEMIES[type] ?? {};
  return most && { left: most, pace: kind === 'line' && active && !runs ? (most * ENEMY_AI.beamTick) / active : most };
}

/** Show a telegraph (never shorter than FAIRNESS.minTelegraph) and return the stored hazard. no: the how manieth of the night. */
export function addHazard(world, h) {
  const total = Math.max(FAIRNESS.minTelegraph, h.t);
  const hz = { no: world.telegraphs++, purse: purseOf(h.owner?.type ?? h.by, h), ...h, t: total, total, lasts: h.active, tick: 0 };
  world.hazards.push(hz);
  world.events.emit('telegraph', { kind: h.kind, x: h.x, y: h.y, r: h.r, source: h.source, t: total, enemy: h.owner?.type, at: h.at ?? h.owner?.tk, gate: h.gate ?? !!h.owner?.siege?.half });
  return hz;
}

/** An attacker lets go: what it has shown is taken back, a beam that burns dies down within `within` s. */
export function fadeHazards(world, owner, within) {
  world.hazards = world.hazards.filter((h) => h.owner !== owner || h.firing);
  for (const h of world.hazards) if (h.owner === owner) h.active = Math.min(h.active, within);
}

/** Take an attacker's telegraphs back (it was stunned, or walks away): nothing lands untold, nothing told stays behind. */
export function cancelHazards(world, owner) {
  world.hazards = world.hazards.filter((h) => h.owner !== owner);
}
