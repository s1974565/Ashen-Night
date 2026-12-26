// Night definitions: objective, duration, spawn phases and scripted events.
// phases: from time t (s) `rate` enemies per second, picked by the weights in `mix`, are saved up and come as packs of `pack`
// ([least, most]) bodies (PACKS). Pacing per night: gentle start, pushes with breathers in between, a last
// spike. The nights held against the swarm (1, 2, 4, 5, `defence`) have no breathers: the packs grow, and assaults follow on one another.
// New machine types arrive one or two at a time, first as a small scripted group so the player meets them in the open.
// events: {t, assault, mix?}: a one-sided assault (ASSAULT) of that many machines, or {t, spawn, count, at?} with at:
// 'front' (the side the swarm leans on, default), 'near' (ENEMY_AI.nearSpawn ring, ambush),
// 'flank' (a pincer from behind the player's view), 'burrow' (telegraphed: climbs out of the ground near the player),
// 'bossSpawn' (map.anchors.bossSpawn). left: it waits until no more bosses than that stand on the field. None of them comes any more once the horde is announced.
// stages: what a breakthrough has instead of phases and events: by the wall that stands (siege).
// horde: {count, mix}: what covers a whole side before dawn (HORDE): so long before the end of a night with a `duration`, or once
// the objective of one without is met.
// sides: optional side objectives {t, kind (SIDES)} offered during the night.
// spoils: mechs in reserve that every fallen boss brings.
// pushOn: the machines of the player's side that nobody called march on by themselves (sim/squad/push.js).
// worth: × the parts every machine of a crowd pays, where so many come that a night would pay too much (1 without it).
// reserve: mechs in reserve beyond those of the difficulty.
// trucks, truckFirst, truckGap: how many cross on the convoy's night, s until the first leaves, s between two of them.
// recipe: what the map is built from, where it is not the night's own (NIGHT_RECIPES).
import { BREACH, BREACH_RECIPE } from './breach.js';
import { DEFENCE, DEFENCE_RECIPE } from './defence.js';
import { T, worded } from '../text/index.js';

/** Two nights of the story are the two walled battles of free play in short (their maps and rules: DEFENCE, BREACH). */
const LINES = { arena: DEFENCE.arena, recipe: DEFENCE_RECIPE, objective: 'lines', siteBias: DEFENCE.siteBias, lean: DEFENCE.lean };
const BREAKTHROUGH = { arena: BREACH.arena, recipe: BREACH_RECIPE, duration: 0, objective: 'breach', pushOn: true, phases: [], events: [] };

/**
 * What a breakthrough sends, one stage per wall that stands and one more for the base behind them: `rate` machines a second as packs of
 * `size`, an `assault` of `count` every `every` s, and `big` machines, the next group of the list every `every` s, no more than
 * `bosses` colossi and the like at once. Their raids, the
 * bases' own, come on top (BREACH.sizes). k: × every crowd.
 */
const siege = (k) => [
  {
    rate: 32 * k, size: [110, 150], mix: { mite: 0.925, beetle: 0.028, spitter: 0.007, flyer: 0.03, charger: 0.006 },
    assault: { every: 38, count: 520 * k, mix: { mite: 34, leaper: 1 } },
    big: { every: 32, groups: [['charger', 5], ['brood', 1], ['reaver', 4]] }, bosses: 1,
  },
  {
    rate: 44 * k, size: [130, 190], mix: { mite: 0.902, beetle: 0.034, spitter: 0.009, bomber: 0.016, leaper: 0.01, flyer: 0.02, charger: 0.009 },
    assault: { every: 35, count: 740 * k, mix: { mite: 34, leaper: 1, bomber: 1, beetle: 1 } },
    big: { every: 25, groups: [['charger', 9], ['colossus', 1], ['reaver', 7], ['brood', 2]] }, bosses: 2,
  },
  {
    rate: 56 * k, size: [150, 220], mix: { mite: 0.88, beetle: 0.042, spitter: 0.011, bomber: 0.018, leaper: 0.012, flyer: 0.022, charger: 0.015 },
    assault: { every: 32, count: 980 * k, mix: { mite: 34, leaper: 1, bomber: 1, beetle: 2, charger: 0.3 } },
    big: { every: 20, groups: [['reaver', 10], ['colossus', 1], ['charger', 13], ['brood', 4], ['colossus', 1]] }, bosses: 4, // and the giant (GIANT.when)
  },
  {
    rate: 95 * k, size: [200, 290], mix: { mite: 0.855, beetle: 0.05, spitter: 0.014, bomber: 0.02, leaper: 0.014, flyer: 0.024, charger: 0.023 },
    assault: { every: 28, count: 1900 * k, mix: { mite: 34, leaper: 1, bomber: 1, beetle: 3, charger: 0.6 } },
    big: { every: 15, groups: [['colossus', 2], ['reaver', 14], ['charger', 18], ['brood', 5]] }, bosses: 8,
  },
];

export const MISSIONS = worded({
  1: {
    arena: [4000, 4000], duration: 225, objective: 'survive', worth: 0.5,
    tutorial: true, pack: [110, 150],
    phases: [ // nothing with a thick shell: the mech has no rockets yet
      { t: 0, rate: 8, mix: { mite: 1 } },
      { t: 15, rate: 20, mix: { mite: 1 } },
      { t: 40, rate: 30, mix: { mite: 0.99, leaper: 0.01 } }, // first push
      { t: 88, rate: 34, mix: { mite: 0.99, leaper: 0.01 } },
      { t: 115, rate: 40, mix: { mite: 0.94, leaper: 0.01, flyer: 0.05 } }, // fliers arrive late
    ],
    events: [
      { t: 40, spawn: 'leaper', count: 3 },
      { t: 35, assault: 400 }, // first assault: a wall of bodies from one side
      { t: 70, assault: 600 },
      { t: 113, spawn: 'flyer', count: 14 },
      { t: 106, assault: 850, mix: { mite: 60, leaper: 1 } },
      { t: 134, spawn: 'leaper', count: 5 },
    ],
    horde: { count: 2300, mix: { mite: 70, leaper: 1 } },
    reward: 60,
  },
  2: {
    arena: [4400, 4400], duration: 255, objective: 'defend', worth: 0.5,
    defendTarget: 'clinic', // unless the story says another (mods.defendTarget): one of the map's anchors.structures
    pack: [120, 160],
    phases: [
      { t: 0, rate: 14, mix: { mite: 0.97, flyer: 0.03 } },
      { t: 25, rate: 28, mix: { mite: 0.94, beetle: 0.02, flyer: 0.03, spitter: 0.006 } },
      { t: 55, rate: 35, mix: { mite: 0.92, beetle: 0.02, flyer: 0.03, spitter: 0.006, bomber: 0.025 } },
      { t: 100, rate: 40, mix: { mite: 0.915, beetle: 0.02, flyer: 0.03, spitter: 0.006, bomber: 0.025, charger: 0.004 } },
      { t: 150, rate: 46, mix: { mite: 0.915, beetle: 0.02, flyer: 0.03, spitter: 0.006, bomber: 0.025, charger: 0.004 } },
    ],
    events: [
      { t: 9, spawn: 'beetle', count: 4 }, // the first shells, for the first rockets
      { t: 34, spawn: 'spitter', count: 3 },
      { t: 42, assault: 500 },
      { t: 80, assault: 750, mix: { mite: 40, bomber: 1 } },
      { t: 52, spawn: 'bomber', count: 12 },
      { t: 92, spawn: 'brood', count: 1 },
      { t: 102, spawn: 'charger', count: 2 },
      { t: 150, spawn: 'brood', count: 1 },
      { t: 118, assault: 950, mix: { mite: 36, bomber: 1 } },
      { t: 150, assault: 1100, mix: { mite: 36, bomber: 1 } },
      { t: 118, spawn: 'mite', count: 30, at: 'flank' },
      { t: 160, spawn: 'flyer', count: 24 },
      { t: 166, spawn: 'charger', count: 2 },
    ],
    sides: [{ t: 60, kind: 'survivors' }],
    horde: { count: 2600, mix: { mite: 36, beetle: 1, flyer: 1 } },
    reward: 65,
  },
  3: {
    arena: [5000, 5000], duration: 0, objective: 'nests',
    nests: 3, pack: [90, 125],
    phases: [
      { t: 0, rate: 5, mix: { mite: 0.94, beetle: 0.04, spitter: 0.015 } },
      { t: 30, rate: 7, mix: { mite: 0.84, beetle: 0.04, spitter: 0.015, leaper: 0.025, flyer: 0.05 } },
      { t: 75, rate: 4, mix: { mite: 0.92, flyer: 0.08 } }, // breather
      { t: 90, rate: 9, mix: { mite: 0.82, beetle: 0.04, spitter: 0.015, leaper: 0.025, bomber: 0.03, flyer: 0.03 } },
      { t: 150, rate: 11, mix: { mite: 0.81, beetle: 0.04, spitter: 0.015, leaper: 0.025, bomber: 0.03, flyer: 0.03, charger: 0.01 } },
      { t: 220, rate: 12, mix: { mite: 0.8, beetle: 0.04, spitter: 0.015, leaper: 0.03, bomber: 0.03, flyer: 0.03, charger: 0.01 } },
    ],
    events: [
      { t: 32, spawn: 'leaper', count: 4, at: 'burrow' },
      { t: 60, spawn: 'mortar', count: 1 },
      { t: 92, assault: 380 },
      { t: 105, spawn: 'brood', count: 1 },
      { t: 125, spawn: 'mortar', count: 1 },
      { t: 160, spawn: 'leaper', count: 7, at: 'burrow' },
      { t: 180, spawn: 'mite', count: 30, at: 'flank' },
      { t: 200, spawn: 'charger', count: 3 },
      { t: 215, assault: 500, mix: { mite: 14, leaper: 1 } },
      { t: 240, spawn: 'mortar', count: 1 },
    ],
    sides: [{ t: 45, kind: 'beacon' }],
    horde: { count: 2000, mix: { mite: 22, beetle: 1, flyer: 1, leaper: 1 } },
    reward: 70,
  },
  4: {
    ...LINES, duration: 335, worth: 0.4,
    pack: [130, 180],
    phases: [
      { t: 0, rate: 30, mix: { mite: 0.985, beetle: 0.015 } },
      { t: 35, rate: 45, mix: { mite: 0.975, beetle: 0.015, spitter: 0.005 } },
      { t: 105, rate: 55, mix: { mite: 0.955, beetle: 0.017, spitter: 0.005, bomber: 0.015 } },
      { t: 180, rate: 65, mix: { mite: 0.945, beetle: 0.017, spitter: 0.005, bomber: 0.015, leaper: 0.01, charger: 0.003 } },
    ],
    events: [
      { t: 30, assault: 500 },
      { t: 70, assault: 700 },
      { t: 80, spawn: 'charger', count: 2 },
      { t: 110, assault: 900, mix: { mite: 40, bomber: 1 } },
      { t: 150, spawn: 'brood', count: 2 },
      { t: 150, assault: 1100, mix: { mite: 40, bomber: 1, leaper: 1 } },
      { t: 190, assault: 1300, mix: { mite: 40, bomber: 1, leaper: 1 } },
      { t: 228, assault: 1300, mix: { mite: 40, bomber: 1, leaper: 1 } },
      { t: 225, spawn: 'charger', count: 3 },
    ],
    horde: { count: 3000, mix: { mite: 44, beetle: 1, leaper: 1 } },
    reward: 50,
  },
  5: {
    arena: [4600, 4600], duration: 0, objective: 'convoy', worth: 0.75,
    trucks: 4, truckFirst: 4, truckGap: 30, bridgeX: 0.5, pack: [130, 180],
    phases: [
      { t: 0, rate: 18, mix: { mite: 0.95, beetle: 0.02, spitter: 0.007, flyer: 0.02 } },
      { t: 30, rate: 30, mix: { mite: 0.91, beetle: 0.02, spitter: 0.007, bomber: 0.02, leaper: 0.015, flyer: 0.02 } },
      { t: 85, rate: 36, mix: { mite: 0.905, beetle: 0.02, spitter: 0.007, bomber: 0.02, leaper: 0.015, charger: 0.005, reaver: 0.0025, flyer: 0.02 } },
      { t: 130, rate: 42, mix: { mite: 0.905, beetle: 0.02, spitter: 0.007, bomber: 0.02, leaper: 0.015, charger: 0.005, reaver: 0.0025, flyer: 0.02 } },
    ],
    events: [
      { t: 35, spawn: 'reaver', count: 1 }, // first walker: meet it alone
      { t: 45, assault: 650, mix: { mite: 24, leaper: 1 } },
      { t: 82, assault: 850, mix: { mite: 30, bomber: 1 } },
      { t: 75, spawn: 'brood', count: 1 },
      { t: 88, spawn: 'reaver', count: 2 },
      { t: 115, spawn: 'mortar', count: 2 },
      { t: 100, spawn: 'mite', count: 30, at: 'flank' },
      { t: 122, assault: 1100, mix: { mite: 30, bomber: 1 } },
      { t: 150, spawn: 'reaver', count: 3 },
      { t: 160, spawn: 'leaper', count: 5, at: 'burrow' },
      { t: 175, spawn: 'flyer', count: 30 },
    ],
    sides: [{ t: 50, kind: 'cache' }],
    horde: { count: 2800, mix: { mite: 28, beetle: 1, flyer: 2, leaper: 1 } },
    reward: 75,
  },
  6: {
    ...BREAKTHROUGH, worth: 0.07,
    stages: siege(1),
    horde: { count: 2400, mix: { mite: 36, beetle: 1, leaper: 1 } },
    reward: 20, // the bases themselves pay (BASES)
  },
  7: {
    // colossi in twos and threes, then the giant with an escort of them (GIANT.when): the night is won when all of them have fallen
    arena: [5000, 5000], duration: 0, objective: 'boss', worth: 0.6, reserve: 2, spoils: 1,
    pack: [130, 170],
    phases: [
      { t: 0, rate: 14, mix: { mite: 0.88, beetle: 0.03, spitter: 0.01, bomber: 0.03, flyer: 0.03 } },
      { t: 25, rate: 18, mix: { mite: 0.88, beetle: 0.03, spitter: 0.01, bomber: 0.025, leaper: 0.015, charger: 0.005, flyer: 0.025 } },
      { t: 95, rate: 20, mix: { mite: 0.88, beetle: 0.03, spitter: 0.01, bomber: 0.025, leaper: 0.015, charger: 0.005, flyer: 0.025 } },
      { t: 185, rate: 14, mix: { mite: 0.94, bomber: 0.02, flyer: 0.03 } }, // the giant comes over the horizon
      { t: 260, rate: 22, mix: { mite: 0.885, beetle: 0.03, spitter: 0.01, bomber: 0.025, leaper: 0.015, charger: 0.004, reaver: 0.002, flyer: 0.025 } },
    ],
    events: [
      { t: 14, spawn: 'reaver', count: 2 },
      { t: 26, assault: 600, mix: { mite: 24, bomber: 1 } },
      { t: 40, spawn: 'colossus', count: 2, at: 'bossSpawn' },
      { t: 85, assault: 700, mix: { mite: 24, leaper: 1 } },
      { t: 100, spawn: 'brood', count: 2 },
      { t: 125, spawn: 'colossus', count: 3, at: 'bossSpawn', left: 1 },
      { t: 155, assault: 800, mix: { mite: 28, bomber: 1 } },
      { t: 155, spawn: 'mortar', count: 1 },
      { t: 175, spawn: 'reaver', count: 2 },
      { t: 200, spawn: 'leaper', count: 8, at: 'burrow' },
      { t: 225, assault: 900, mix: { mite: 28, leaper: 1 } },
      { t: 250, spawn: 'mite', count: 40, at: 'flank' },
      { t: 290, assault: 1000, mix: { mite: 24, flyer: 1, bomber: 1 } },
      { t: 350, assault: 1100, mix: { mite: 24, bomber: 1, leaper: 1 } },
    ],
    sides: [{ t: 70, kind: 'cache' }, { t: 150, kind: 'beacon' }], // no machines to wake: none are left
    horde: { count: 3000, mix: { mite: 18, beetle: 1, flyer: 2, leaper: 1 } },
    reward: 0,
  },
  // free play: a generated map from the skirmish options, waves without end (ENDLESS drives the pacing)
  skirmish: {
    arena: [4800, 4800], duration: 0, objective: 'endless',
    phases: [], events: [], reward: 0,
  },
  // the three-line defence: every pack and assault comes down the ways to the gates that are held (DEFENCE, director/defence.js)
  defence: {
    ...LINES, duration: 635, worth: 0.47,
    pack: [140, 200],
    phases: [
      { t: 0, rate: 35, mix: { mite: 0.985, beetle: 0.015 } },
      { t: 45, rate: 50, mix: { mite: 0.975, beetle: 0.015, spitter: 0.005 } },
      { t: 110, rate: 58, mix: { mite: 0.955, beetle: 0.017, spitter: 0.005, bomber: 0.017 } },
      { t: 200, rate: 64, mix: { mite: 0.95, beetle: 0.017, spitter: 0.005, bomber: 0.014, leaper: 0.01 } },
      { t: 300, rate: 70, mix: { mite: 0.945, beetle: 0.017, spitter: 0.005, bomber: 0.014, leaper: 0.01, charger: 0.0035 } },
      { t: 420, rate: 76, mix: { mite: 0.94, beetle: 0.017, spitter: 0.005, bomber: 0.014, leaper: 0.012, charger: 0.005 } },
    ],
    events: [
      { t: 35, assault: 500 },
      { t: 75, assault: 700 },
      { t: 100, spawn: 'charger', count: 3 },
      { t: 115, assault: 900, mix: { mite: 40, bomber: 1 } },
      { t: 155, assault: 1000, mix: { mite: 40, bomber: 1 } },
      { t: 180, spawn: 'brood', count: 2 },
      { t: 195, assault: 1100, mix: { mite: 40, bomber: 1, leaper: 1 } },
      { t: 235, assault: 1200, mix: { mite: 40, bomber: 1, leaper: 1 } },
      { t: 260, spawn: 'reaver', count: 3 },
      { t: 275, assault: 1300, mix: { mite: 40, bomber: 1, leaper: 1 } },
      { t: 315, assault: 1300, mix: { mite: 40, bomber: 1, leaper: 1 } },
      { t: 340, spawn: 'charger', count: 6 },
      { t: 355, assault: 1400, mix: { mite: 36, bomber: 1, leaper: 1 } },
      { t: 395, assault: 1400, mix: { mite: 36, bomber: 1, leaper: 1 } },
      { t: 470, spawn: 'colossus', count: 1, at: 'bossSpawn' },
      { t: 435, assault: 1400, mix: { mite: 36, bomber: 1, leaper: 1 } },
      { t: 475, assault: 1500, mix: { mite: 36, bomber: 1, leaper: 1 } },
      { t: 500, spawn: 'brood', count: 3 },
      { t: 515, assault: 1500, mix: { mite: 40, bomber: 1, leaper: 1 } },
    ],
    horde: { count: 3600, mix: { mite: 44, beetle: 1, leaper: 1 } },
    reward: 0,
  },
  // the same turned round: the swarm holds the lines, and what stands at the end of them is its large base (BREACH, director/breach.js)
  breach: {
    ...BREAKTHROUGH, worth: 0.07,
    stages: siege(1.12),
    horde: { count: 3000, mix: { mite: 36, beetle: 1, leaper: 1 } },
    reward: 0,
  },
}, () => T.missions);

/**
 * What the story's choices and results change on the nights after them (story/consequences.js): multipliers and counts of
 * world.mods. The forces that join are STORY_ALLIES.
 */
export const STORY_EFFECTS = {
  earlyBridge: { trucks: 2, truckGap: 26 }, // the convoy left at once, before all of it was ready
  frontGate: { held: 3, spawnMult: 0.9 }, // with all three lines standing after the gates' night, fewer come round by the river
  clinicHeld: { pilotMult: 1.5, regenMult: 1.4 },
  mechanics: { saved: 3, cooldownMult: 0.92 }, // from so many saved trucks on they repair the relay
  lullaby: { bossHpMult: 0.85 },
  refuse: { spawnMult: 0.9 },
  salvagedPerTruck: 2, // stopped guard machines the people of one saved truck get running again; story.ink names the same number
  proxyFrom: 2, // how close 다라 has to be to run a machine by remote
};
