// Machine parts ('부품'): where a night's come from and what they buy between nights. A campaign has six shopping trips; its
// parts pay for about half of everything before the last night, so every trip is a choice. What each machine is worth is `salvage` in
// enemies.js (a kill pays KILL_PAY of it), a night's own reward `reward` in missions.js, what strikes, main guns and abilities cost is
// `cost` in strikes.js, weapons.js and abilities.js, what upgrades of strikes cost is STRIKE_LEVELS in strikes.js.
import { T, worded } from '../text/index.js';

/** The lines of the results screen, in this order (sim/salvage.js books every part under one of them). */
export const SALVAGE_SOURCES = ['night', 'kills', 'caches', 'sides', 'bases', 'giant'];

/** Share of a machine's `salvage` that killing it pays. The giant pays in full. */
export const KILL_PAY = 0.5;

export const UPGRADES = worded({
  armor: { costs: [50, 70, 110, 160], per: 0.15 },
  cannon: { costs: [50, 70, 110, 160], per: 0.15 },
  uplink: { costs: [50, 70, 110], per: 0.06 },
  rockets: { costs: [70, 110, 160], reload: [7, 6, 4] }, // s, from PLAYER.mech.rockets.cooldown; twice as often in the end, hence the price
  pilot: { costs: [40, 50], per: 0.25, recall: 0.15 },
  walls: { costs: [40, 50, 75], per: 0.25 },
}, () => T.upgrades);

/** Parts to spend before a battle of the free modes or a past night, always the same sum: about 55 % of what everything costs (3735), a little
 * more than the story gives before its last night. With one set of four strikes it leaves little to wish for. */
export const FREE_PARTS = 2000;

/** Supply caches hidden in settlements (map.caches): what touching one gives. */
export const CACHE_REWARDS = {
  reach: 34, // pickup distance beyond the player's radius
  salvage: { salvage: 15 },
  // rockets reloaded (before the mech has any: the main gun overcharged as by a supply station); recall: added to an ejected pilot's gauge
  ammo: { rockets: true, recall: 0.5 },
  medkit: { heal: 0.4 }, // share of max armour / pilot health
  intel: { cooldownCut: 0.5 }, // share of every strike's remaining cooldown removed
};
