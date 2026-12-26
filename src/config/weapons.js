// The mech's main guns, one of which is taken out each night. None ever runs dry; what sets them apart is what they are fired at:
// rate: shots/s; mag?, reload?: a gun of momentary firepower pours out `mag` shots at that rate, then loads for `reload` s (sim/player/guns.js);
// damage, ap: of each round against armour (armor.js); pierce: bodies a round flies on through as it kills them (through: also those it
// only wounds);
// pellets?: rounds per shot; splash?: the round also bursts that wide for `blast`, with the look and sound `source` of an explosion;
// burn?: the round bursts into flame: whatever stands within `radius` burns for `time` s at `dps`, met by its shell like any blast.
// role, desc: what a player chooses by. cost: parts it is bought for in the campaign; free play has them all.
import { T, worded } from '../text/index.js';

export const WEAPONS = worded({
  gatling: {
    rate: 30, damage: 20, ap: 2, speed: 1400, spread: 0.045, range: 820, radius: 4, knock: 20, pierce: 3, color: '#ffc766',
  },
  incendiary: {
    rate: 8, damage: 18, ap: 2, speed: 1000, spread: 0.03, range: 640, radius: 6, knock: 10, pierce: 0,
    burn: { radius: 56, time: 5, dps: 56, ap: 3 }, color: '#ff7a36', cost: 45,
  },
  scatter: {
    rate: 5, mag: 4, reload: 1.1, pellets: 24, damage: 32, ap: 3, speed: 1400, spread: 0.18, range: 480, radius: 6, knock: 150, pierce: 4,
    color: '#ffe0a0', cost: 40,
  },
  piercing: {
    rate: 10, mag: 10, reload: 1, damage: 130, ap: 4, speed: 2300, spread: 0.006, range: 1200, radius: 13, knock: 110, pierce: 16, through: true,
    color: '#a8e4ff', cost: 60,
  },
  autocannon: {
    rate: 8, mag: 8, reload: 1.5, damage: 110, ap: 5, speed: 1500, spread: 0.014, range: 920, radius: 6, knock: 200, pierce: 0,
    splash: 84, blast: 110, source: 'autocannon', color: '#c8ff6a', cost: 70,
  },
}, () => T.weapons);

for (const id in WEAPONS) WEAPONS[id].id = id;

export const FIRST_WEAPON = 'gatling';

/** A magazine left half empty fills again, at the pace of a reload, once the trigger has rested this many s. */
export const MAG_REST = 0.35;

/**
 * Fire on machines (sim/combat/burning.js). burnTick: s between two bites; body: share of a machine's radius that catches; reach: extra
 * query radius for large ones. leap: `after` s a burning machine sets those within `radius` alight, `most` at once; such a fire leaps on
 * `times` times before it only burns out.
 */
export const WEAPON_RULES = { burnTick: 0.25, body: 0.6, reach: 90, leap: { after: 0.2, radius: 30, most: 3, times: 3 } };
