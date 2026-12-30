import * as pigment from '../../theme/effects.ts';
import type { Catalog } from '../records.ts';
// The mech's main guns, one of which is taken out each night. None ever runs dry; what sets them apart is what they are fired at: the gatling at everything
// a little, the scatter gun at whatever has come close, the piercing gun at all that stand in one line, the autocannon at thick shells that stand together, for each of its rounds is a blast.
// All reach as far as a machine can be seen (HORIZON), but for the scatter gun. rate: shots/s; mag?, reload?: a gun of momentary firepower pours out `mag` shots at that rate, then loads for `reload` s (sim/player/guns.ts);
// damage, ap: of each round against armour (armor.ts); pierce: bodies a round flies on through as it kills them (through: also those it only wounds);
// fades?: [from, to] the way over which each round loses its force evenly, until nothing is left of it and it is gone;
// pellets?: rounds per shot; splash?: the round also bursts that wide for `blast`, with the look and sound `source` of an explosion;
// desc: what a player chooses by. cost: parts it is bought for.
import { T, worded } from '../../text/index.ts';

/** How far off one sees the swarm on a clear night: the horizon it comes over (TIDE.far). Whatever one sees can be hit. */
export const HORIZON = 10000;

const weaponsData = worded({
  gatling: {
    rate: 40, damage: 20, ap: 2, speed: 4000, spread: 0.027, radius: 4, knock: 20, pierce: 3, color: pigment.amber861,
  },
  scatter: {
    rate: 5, mag: 6, reload: 1.1, pellets: 24, damage: 30, ap: 3, speed: 1800, spread: 0.18, fades: [400, 1200], radius: 6, knock: 150, pierce: 4,
    color: pigment.amber918, cost: 40,
  },
  piercing: {
    rate: 1 / 0.4, mag: 2, reload: 1.2, damage: 700, ap: 5, speed: 6000, spread: 0.002, radius: 13, knock: 420, pierce: Infinity, through: true,
    color: pigment.mist888, cost: 60,
  },
  autocannon: {
    rate: 1 / 0.3, mag: 4, reload: 2, damage: 300, ap: 4, speed: 3200, spread: 0.004, radius: 6, knock: 700, pierce: 0,
    splash: 110, blast: 200, source: 'autocannon', color: pigment.lime933, cost: 70,
  },
}, () => T.weapons);
export const WEAPONS = weaponsData as Catalog<typeof weaponsData, { id: string; range: number }>;

for (const [id, gun] of Object.entries(WEAPONS)) Object.assign(gun, { id, range: gun.fades?.[1] ?? HORIZON });

export const FIRST_WEAPON = 'gatling';

/** A magazine left half empty fills again, at the pace of a reload, once this many s have passed without the next shot that a held trigger would have fired. */
export const MAG_REST = 0.35;
