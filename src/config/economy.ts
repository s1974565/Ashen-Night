import type { Catalog } from './records.ts';
// Unlock prices live with each item. Strike upgrades are priced in combat/strikes.ts.
import { T, worded } from '../text/index.ts';

/** The lines of the results screen, in this order (sim/salvage.ts books every part under one of them). */
export const SALVAGE_SOURCES = ['night', 'kills', 'caches', 'sides', 'bases', 'giant'];

/** Share of a machine's `salvage` that killing it pays. The giant pays in full. */
export const KILL_PAY = 0.5;

const mechCosts = [40, 55, 70];
const upgradesData = worded({
  armor: { costs: mechCosts, per: 0.15 },
  cannon: { costs: mechCosts, per: 0.1 },
  uplink: { costs: mechCosts, per: 0.06 },
  rockets: { costs: [50, 70, 90], reload: [6, 5, 4] }, // s, from PLAYER.mech.rockets.cooldown
}, () => T.upgrades);
export const UPGRADES = upgradesData as Catalog<typeof upgradesData>;

/** Fixed budget for free play and replays. The trial covers the entire catalog. */
export const FREE_PARTS = 2300;

/** Pickup height ends at the lid. The mast and light are visual markers. */
export const CACHE_CRATE = { reach: 34, scale: 1.5, bodyHeight: 11, lidHeight: 1.6 };

export const CACHE_REWARDS = {
  salvage: { salvage: 20 },
  ammo: { seconds: 10, cooldownCut: 80 }, // percent off shoulder rocket cooldown
  medkit: { seconds: 20, speedBonus: 30 }, // full health, immunity and extra movement speed (%)
};
