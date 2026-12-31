import type { Catalog, FormationPool } from '../records.ts';
export type MissionId = number | 'skirmish' | 'breach' | 'defence';

// Night definitions: objective, duration, spawn phases and scripted events.
// rate: points/s saved up for packs. Each scheduled assault has its own budget and formation pool.
// Fixed spawn events introduce one species or bring a boss at the given time.
// 'front' (the side the swarm leans on, default), 'near' (ENEMY_AI.nearSpawn ring, ambush),
// 'flank' (a pincer from behind the player's view), 'burrow' (telegraphed: climbs out of the ground near the player),
// 'bossSpawn' (map.anchors.bossSpawn). None of them comes any more once the horde is announced.
// colossi: `abreast` of them come at `t`, and `after` s after one has fallen the next, until there have been `most` (sim/director/colossi.ts).
// bases: what the swarm's bases are there otherwise than elsewhere (BASES.sizes).
// stages: what a breakthrough has instead of phases and events: by the wall that stands (siege).
// tide: nobody comes any other way than from the horizon (config/missions/tide.ts); its map has a plateau.
// flood: timed orders for the horizon. horde: one total budget, announced lead seconds before dawn.
// sides: optional side objectives {t, kind (SIDES)} offered during the night.
// pushOn: the machines of the player's side that nobody called march on by themselves (sim/squad/push.ts).
// worth: × the parts every machine of a crowd pays, where so many come that a night would pay too much (1 without it).
// noAllies: strikes that bring machines cannot be taken along (core/campaign/progress.ts isAllowed), and what their levels cost comes back (refundClosed). slots: how many strikes can be taken along, where it is not LOADOUT_SLOTS (slotsOn).
// With each nest that falls, the stream drops towards `ebb` times its rate.
// presses: share of the tide that still comes at dawn, the nearest; the others turn back (sim/director/dawn.ts). Nobody on the field withers then either.
// sweeps: nobody new sets out by day either, but nobody turns back: who is out there, over the horizon too, goes on coming until the fleet has swept them all away, and only then is the night won (sim/director/dawn.ts).
// wrecks: of the giants named at most so many lie there (`most`); of more the oldest fall to ash within `goes` s, each once it has lain there for `least` s, and any after `longest` s (sim/wrecks.ts). Elsewhere: ENEMIES[type].lies.
// warns: × the time a giant's beam takes to gather before it fires.
// fleet: the fleet can come (sim/fleet.ts), so its models are made while the battle loads (core/flight/fleet.ts fleetComes).
// relief: a siege with squads in reserve (RESERVES), and what is in one: {force: {type: n}, pods, mode}; a breakthrough has its own (BREACH.squads).
// fresh: a squad that comes down behind the next line each time a line of doors is lost (director/defence.ts), written as in `relief`.
// landing: what comes down with the player (LANDING).
// lift: when the carrier comes that takes the player home once the night is won (sim/director/lift.ts): 'now', as the day breaks, whoever is left; 'clear', only once
// nobody is left. Without it the night ends with the last of them. liftAfter: s from there until it sets out, for a look around.
// trucks: how many carriers are in the convoy (CONVOY).
// recipe: what the map is built from, where it is not the night's own (NIGHT_RECIPES).
import { packRate } from '../combat/swarm.ts';
import { BREACH, BREACH_RECIPE } from './breach.ts';
import { CONVOY } from './convoy.ts';
import { DAM_RECIPE, DEFENCE, DEFENCE_RECIPE } from './defence.ts';
import { CANYON_ARENA } from './canyon.ts';
import { LANDING } from './nests.ts';
import { T, worded } from '../../text/index.ts';

/** What nights 4 and 6 have in common with the long battles on the same maps, `defence` and `breach`, which no menu leads to: only tests and tools play them (their maps and rules: DEFENCE, BREACH). */
const LINES = { arena: DEFENCE.arena, recipe: DEFENCE_RECIPE, objective: 'lines', lean: DEFENCE.lean };
const LAST_ASSAULT = { budget: 12000, lead: 130, formation: 2 as const };
const BREAKTHROUGH = { arena: BREACH.arena, recipe: BREACH_RECIPE, duration: 0, objective: 'breach', pushOn: true, bases: BREACH.sizes, phases: [], events: [] };

function scheduledAssault(time: number, budget: number, formation: FormationPool) {
  return { t: time, assault: budget, formation };
}

type SiegeStage = {
  rate: number;
  size: [number, number];
  formation: FormationPool;
  assault: { every: number; budget: number; formation: FormationPool };
  big: { every: number; groups: [string, number][] };
  surge?: { high: number; low: number; rest: number };
};

// One stage per wall, then the final push on the core.
const SIEGE: SiegeStage[] = [
  {
    rate: packRate(0), size: [225, 330], formation: 2,
    assault: { every: 34, budget: 1500, formation: 2 },
    big: { every: 32, groups: [['charger', 6], ['brood', 1], ['reaver', 5]] }, surge: { high: 1200, low: 580, rest: 16 },
  },
  {
    rate: packRate(1 / 3), size: [280, 380], formation: 2,
    assault: { every: 30, budget: 2000, formation: 2 },
    big: { every: 37, groups: [['charger', 12], ['reaver', 9], ['brood', 2]] }, surge: { high: 1550, low: 740, rest: 18 },
  },
  {
    rate: packRate(2 / 3), size: [360, 460], formation: 2,
    assault: { every: 28, budget: 2500, formation: 2 },
    big: { every: 32, groups: [['reaver', 16], ['charger', 20], ['brood', 4]] }, surge: { high: 1800, low: 900, rest: 20 },
  },
  { // without a pause, from every side, as many as the field takes
    rate: packRate(1), size: [410, 530], formation: 2,
    assault: { every: 24, budget: 3000, formation: 2 },
    big: { every: 24, groups: [['reaver', 25], ['charger', 35], ['brood', 8]] }, // and two massifs (GIANT.when) on top of them
  },
];

function timedPacks(...stages: [number, FormationPool][]) {
  const last = Math.max(1, stages.length - 1);
  return stages.map(([t, formation], i) => ({ t, rate: packRate(i / last), formation }));
}

const missionsData = worded({
  1: {
    arena: [5400, 7200], duration: 282, objective: 'rampart', tide: true, lift: 'clear', worth: 0.3, presses: 0.5, warns: 1.7, relief: { force: { trooper: 6, launcher: 2 }, pods: 2, mode: 'hold' as const },
    tutorial: true, pack: [110, 150],
    phases: [], events: [],
    // From the horizon it is some 40 s to the foot of the slope and as long again up to the wall. The large ones are for the great guns, for strikes, for rockets and for whoever gets behind them.
    flood: [
      { t: 14, budget: 60, over: 24, from: -0.4, to: 0.4, r: 4600, formation: 'mites' as const },
      { t: 14, budget: 12500, over: 40, from: -0.6, to: 0.6, formation: 'ground' as const },
      { t: 42, budget: 16000, over: 50, from: -0.8, to: 0.8, formation: 'ground' as const },
      { t: 42, budget: 3800, over: 20, from: -0.5, to: 0.5, r: 8200, formation: 'vanguard' as const },
      { t: 60, budget: 14800, over: 110, from: -0.7, to: 0.7, formation: 'vanguard' as const },
      { t: 88, budget: 900, over: 20, from: -0.8, to: 0.8, formation: 'flyers' as const },
      { t: 98, budget: 5600, over: 8, from: -0.9, to: 0.9, formation: 1 as const },
      { t: 118, budget: 1100, over: 20, from: -0.9, to: 0.9, formation: 'flyers' as const },
      { t: 124, budget: 6000, over: 8, from: -0.9, to: 0.9, formation: 1 as const },
      { t: 152, budget: 6400, over: 8, from: -0.9, to: 0.9, formation: 1 as const },
      { t: 156, budget: 1400, over: 24, from: -0.9, to: 0.9, formation: 'flyers' as const },
      { t: 184, budget: 6800, over: 8, from: -0.9, to: 0.9, formation: 1 as const },
      { t: 194, budget: 1600, over: 24, from: -0.9, to: 0.9, formation: 'flyers' as const },
    ],
    reward: 60,
  },
  2: {
    arena: [4400, 4400], duration: 255, objective: 'defend', lift: 'now', worth: 0.47,
    defendTarget: 'clinic', // unless the story says another (mods.defendTarget): one of the map's anchors.structures
    pack: [180, 260],
    // heap after heap to sweep away with whatever is at hand; more chargers and others that ask for an aim the later it gets
    phases: timedPacks([0, 1], [25, 1], [55, 1], [100, 1], [150, 1]),
    events: [
      { t: 9, spawn: 'beetle', count: 4 },
      { t: 34, spawn: 'spitter', count: 3 },
      scheduledAssault(42, 1500, 1),
      scheduledAssault(80, 1800, 1),
      { t: 52, spawn: 'bomber', count: 12 },
      { t: 92, spawn: 'brood', count: 1 },
      { t: 102, spawn: 'charger', count: 2 },
      scheduledAssault(118, 2100, 1),
      scheduledAssault(150, 2400, 1),
      { t: 118, spawn: 'mite', count: 60, at: 'flank' },
      { t: 160, spawn: 'flyer', count: 24 },
      { t: 178, spawn: 'charger', count: 6 },
    ],
    sides: [{ t: 60, kind: 'survivors' }],
    horde: { budget: 6000, formation: 1 as const },
    reward: 90,
  },
  3: {
    arena: CANYON_ARENA, duration: 0, objective: 'nests', lift: 'now', worth: 0.36, landing: LANDING,
    nests: 7, ebb: 0.55, pack: [150, 210],
    phases: timedPacks([0, 'mixed'], [30, 'mixed'], [75, 'mixed'], [90, 'mixed'], [150, 'mixed'], [220, 2]),
    events: [
      { t: 21, spawn: 'leaper', count: 7, at: 'burrow' },
      { t: 48, spawn: 'charger', count: 4 },
      { t: 60, spawn: 'mortar', count: 1 },
      { t: 72, spawn: 'reaver', count: 3 },
      scheduledAssault(90, 1000, 'mixed'),
      { t: 105, spawn: 'brood', count: 2 },
      { t: 125, spawn: 'mortar', count: 1 },
      { t: 160, spawn: 'leaper', count: 10, at: 'burrow' },
      { t: 180, spawn: 'bomber', count: 12, at: 'flank' },
      scheduledAssault(180, 1000, 'mixed'),
      { t: 240, spawn: 'mortar', count: 2 },
      ...[270, 360, 450, 540].map(time => scheduledAssault(time, 1500, 2)),
      ...[
        [100, 'charger', 4], [135, 'reaver', 3], [170, 'charger', 6], [215, 'reaver', 4], [250, 'charger', 7],
        [295, 'reaver', 5], [335, 'charger', 8], [380, 'reaver', 5], [420, 'charger', 8], [465, 'reaver', 6],
        [510, 'charger', 8], [555, 'reaver', 6]
      ].map(([time, spawn, count]) => ({ t: time, spawn, count })),
    ],
    reward: 70,
  },
  4: {
    // the dam: nobody ever thought of putting a gun there. Two colossi walk in, one on the left and the other on the right, somewhat behind it, and another for each that falls, with crowds of small ones and more and more of the others among them. At its hour the first giant anybody has seen wakes on the mountain, fires from up there and comes down (GIANT.when); no dawn before it falls, and nobody new after that
    ...LINES, recipe: DAM_RECIPE, duration: 330, lift: 'now', worth: 0.25, fresh: { ...BREACH.squads.squad, mode: 'hold' as const },
    pack: [180, 250],
    phases: timedPacks([0, 'mixed'], [45, 'mixed'], [110, 'mixed'], [180, 'mixed'], [235, 'mixed']),
    colossi: {
      t: 22, abreast: 2, flanks: { out: 2600, behind: 650, aside: 550 }, most: { story: 5, normal: 7, hard: 9 },
      after: { story: 30, normal: 30, hard: 20 }
    }, // flanks: one walks in on the left, the other on the right, so far beyond the border, so far behind it and to the side of the middle of the valley (director/colossi.ts); after: s from the fall of one to the next, by level
    events: [
      scheduledAssault(18, 1500, 'mixed'),
      scheduledAssault(55, 1500, 'mixed'),
      scheduledAssault(92, 1550, 'mixed'),
      scheduledAssault(130, 1600, 'mixed'),
      scheduledAssault(168, 1700, 'mixed'),
      scheduledAssault(208, 1800, 'mixed'),
      ...[285, 325, 365, 405, 445, 485].map((time) => ({ t: time, spawn: 'charger', count: { story: 3, normal: 4, hard: 8 } })), // under the eyes of the giant
    ],
    reward: 50,
  },
  5: { // what comes: by the stretch of the road the column is on (CONVOY.stages)
    arena: CONVOY.arena, duration: 0, objective: 'convoy', lift: 'now', worth: 0.13, trucks: 6,
    phases: [], events: [],
    reward: 180,
  },
  6: {
    ...BREAKTHROUGH, lift: 'clear', worth: 0.075,
    stages: SIEGE,
    horde: LAST_ASSAULT,
    reward: 130, // on top of what the bases themselves pay (BASES)
  },
  7: {
    // stage after stage up to the fleet (FINALE, director/finale.ts): the night is won as day breaks over its bombardment
    arena: [5400, 7200], duration: 0, objective: 'finale', tide: true, worth: 0.05, noAllies: true, slots: 5, fleet: true, lift: 'clear', liftAfter: 4, sweeps: true,
    wrecks: { colossus: { most: 4, least: 8, longest: 30, goes: 5 }, massif: { most: 2, least: 8, longest: 30, goes: 8 } },
    phases: [], events: [], reward: 0,
  },
  // free play: a generated map from the skirmish options, waves without end (ENDLESS drives the pacing)
  skirmish: {
    arena: [4800, 4800], duration: 0, objective: 'endless',
    phases: [], events: [], reward: 0,
  },
  // the three-line defence: every pack and assault comes down the ways to the gates that are held (DEFENCE, director/defence.ts)
  defence: {
    ...LINES, duration: 635, worth: 0.47, relief: { force: { trooper: 6, launcher: 2 }, pods: 2, mode: 'hold' as const },
    pack: [140, 200],
    phases: timedPacks([0, 'mixed'], [45, 'mixed'], [110, 'mixed'], [200, 'mixed'], [300, 'mixed'], [420, 'mixed']),
    events: [
      scheduledAssault(35, 650, 'mixed'),
      scheduledAssault(75, 850, 'mixed'),
      { t: 100, spawn: 'charger', count: 3 },
      scheduledAssault(115, 900, 'mixed'),
      scheduledAssault(155, 1000, 'mixed'),
      { t: 180, spawn: 'brood', count: 2 },
      scheduledAssault(195, 1100, 'mixed'),
      scheduledAssault(235, 1200, 'mixed'),
      { t: 260, spawn: 'reaver', count: 3 },
      scheduledAssault(275, 1300, 'mixed'),
      scheduledAssault(315, 1300, 'mixed'),
      { t: 340, spawn: 'charger', count: 6 },
      scheduledAssault(355, 1400, 'mixed'),
      scheduledAssault(395, 1400, 'mixed'),
      { t: 470, spawn: 'colossus', count: 1, at: 'bossSpawn' },
      scheduledAssault(435, 1400, 'mixed'),
      scheduledAssault(475, 1500, 'mixed'),
      { t: 500, spawn: 'brood', count: 3 },
      scheduledAssault(515, 1500, 'mixed'),
    ],
    horde: { budget: 12000, formation: 2 as const },
    reward: 0,
  },
  // the same turned round: the swarm holds the lines, and what stands at the end of them is its large base (BREACH, director/breach.ts)
  breach: {
    ...BREAKTHROUGH, worth: 0.04,
    stages: SIEGE,
    horde: LAST_ASSAULT,
    reward: 0,
  },
}, () => T.missions);
export const MISSIONS = missionsData as Catalog<typeof missionsData>;
export type MissionConfig = typeof MISSIONS[string];

/** The nights in the order of the story, by id: the dam (4) is the third night and the valley of the nests (3) the fourth. Asked through core/campaign/progress.ts. */
export const NIGHT_ORDER = [1, 2, 4, 3, 5, 6, 7];

/**
 * What the story's choices and results change on the nights after them (story/consequences.ts): multipliers and counts of
 * world.mods. The forces that join are STORY_ALLIES.
 */
export const STORY_EFFECTS = {
  stationLost: { trucks: 10 }, // those who missed the trains on night 2 ride in the convoy of night 5: carriers in it, instead of the night's own
  salvagedPerTruck: 4, // stopped guard machines the people of one saved truck get running again; story.ink names the same number
  powerHeld: { walkers: 4 }, // heavy mechs that Reedwater can send along on the last night with the power complex running; its gates get TOWN_SENTRY too
  /** What can be picked for a night from the menu, beside the player's own record and what is usual (story/results.ts): how many carriers came through, and what many machines are that come back from the breakthrough. */
  again: { trucks: [0, 3, 6, 10], many: { tank: 5, walker: 15, launcher: 28, trooper: 112 } },
};
