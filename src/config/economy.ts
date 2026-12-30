import type { Catalog } from './records.ts';
// Machine parts ('부품'): where a night's come from and what they buy between nights. A campaign has six shopping trips; its
// parts pay for most of everything by the last night, and every trip before it is a choice (roughly what the nights pay at normal difficulty, by id:
// 1 270, 2 215, 4 330, 3 325, 5 400, 6 1050; a night with more machines or bases gets a lower `worth`, not more parts). What each machine is worth is `salvage` in
// enemies.ts (a kill pays KILL_PAY of it), a night's own reward `reward` in config/missions/campaign.ts, what strikes, main guns and abilities cost is
// `cost` in strikes.ts, weapons.ts and abilities.ts, what upgrades of strikes cost is STRIKE_LEVELS in strikes.ts.
import { T, worded } from '../text/index.ts';

/** The lines of the results screen, in this order (sim/salvage.ts books every part under one of them). */
export const SALVAGE_SOURCES = ['night', 'kills', 'caches', 'sides', 'bases', 'giant'];

/** Share of a machine's `salvage` that killing it pays. The giant pays in full. */
export const KILL_PAY = 0.5;

const upgradesData = worded({
  armor: { costs: [35, 50, 70], per: 0.15 },
  cannon: { costs: [35, 50, 70], per: 0.1 },
  uplink: { costs: [35, 50, 70], per: 0.06 },
  rockets: { costs: [50, 70, 90], reload: [6, 5, 4] }, // s, from PLAYER.mech.rockets.cooldown
}, () => T.upgrades);
export const UPGRADES = upgradesData as Catalog<typeof upgradesData>;

/** Parts to spend before a battle of the free modes or a past night, always the same sum: nine tenths of what
 * everything costs (2540). The trial page has all of that (core/campaign/progress.ts). */
export const FREE_PARTS = 2300;

/** Supply caches hidden in settlements (map.caches): what touching one gives. */
export const CACHE_REWARDS = {
  reach: 34, // pickup distance beyond the player's radius
  salvage: { salvage: 15 },
  ammo: {}, // the rockets are loaded; a pilot on foot finds a medkit instead
  medkit: { heal: 0.4 }, // share of max armour / pilot health
  intel: { cooldownCut: 0.5 }, // share of every strike's remaining cooldown removed
};
