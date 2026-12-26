// The night's machine parts, booked by where they came from (SALVAGE_SOURCES).
import { SALVAGE_SOURCES } from '../config/index.js';
import { T } from '../text/index.js';

/** An empty ledger for world.stats.salvage. */
export const openLedger = () => Object.fromEntries(SALVAGE_SOURCES.map((id) => [id, 0]));

/** Book `amount` parts (fractions add up over the night). */
export function earn(world, source, amount) {
  world.stats.salvage[source] += amount;
}

/** The ledger as whole parts: [{id, label, amount}], empty lines left out. */
export function salvageParts(world) {
  return Object.entries(world.stats.salvage)
    .map(([id, amount]) => ({ id, label: T.salvage[id], amount: Math.floor(amount + 1e-6) }))
    .filter((p) => p.amount > 0);
}
