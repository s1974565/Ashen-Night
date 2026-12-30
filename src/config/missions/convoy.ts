import type { Tuning } from '../records.ts';
// The evacuation (night 5; sim/director/convoy.ts): a column of home-made carriers, buses and trucks with whatever armour people could weld on, drives
// over the whole map on a road that has been shut for days: at five blocks heaps of wrecks lie across it, grown over by the swarm, and beside it the
// swarm has its bases. The column follows the player, who has to be ahead of it to break the blocks, and stops well short of the first that still
// stands. The bases along a stretch send what comes at it: whoever breaks them makes that stretch quiet, at the price of the time it takes.
// Units: 10 cm, s. In the code a carrier is a `truck` (saves and the story know it by that name; `carriers` are the ship's transports).
import { T, worded } from '../../text/index.ts';

const WIDTH = 12400, HEIGHT = 3600;

/** What comes: at a halt, on the road (the quick ones; LATE: from the third stretch on) and all at once (LAST: at the last block and beyond). The further they drive, the more chargers. */
const CROWD = { mite: 0.92, beetle: 0.02, spitter: 0.006, bomber: 0.014, leaper: 0.012, flyer: 0.02, charger: 0.003 };
const CHASE = { mite: 0.9, leaper: 0.02, bomber: 0.02, flyer: 0.055, spitter: 0.005, charger: 0.0015 }, LATE = { ...CHASE, leaper: 0.024, bomber: 0.024, flyer: 0.035, charger: 0.0033 };
const WAVE = { mite: 34, leaper: 1, bomber: 1, charger: 0.04 }, LAST = { ...WAVE, charger: 0.09 };

export const CONVOY = worded({
  arena: [WIDTH, HEIGHT],
  /** The road from the western border to the eastern one, as shares of the arena; its corners are rounded off (`smooth` times). */
  way: [[0, 0.5], [0.1, 0.5], [0.17, 0.34], [0.28, 0.34], [0.36, 0.56], [0.5, 0.56], [0.585, 0.36], [0.665, 0.36], [0.745, 0.6], [0.83, 0.6], [0.9, 0.43], [1, 0.43]],
  smooth: 3,
  bridgeX: 0.44,
  start: 0.09, // where the player starts, x as a share of the arena; the first carrier stands `behind` it, or as far ahead as a long column needs to have its last one `inside` the border
  behind: 210, inside: 70,
  company: 0.015, // so much more of the swarm (share) for every carrier beyond the night's own number
  many: { story: 1, normal: 1, hard: 0.8 }, // × what comes, by difficulty: over so long a road the crowds of a hard night pile up
  first: 6, // s until the engines pull

  /**
   * Where the road is shut, from west to east: `at` (x of the first heap as a share of the arena), `heaps` on the road, `apart` one behind the other;
   * tough: × their hull; look: what lies around each of them (ROADBLOCK.looks).
   */
  apart: 235,
  blocks: [
    { at: 0.22, heaps: 1, tough: 1, look: 'wrecks' }, // a street of burnt-out cars
    { at: 0.385, heaps: 2, tough: 0.9, look: 'grown' }, // before the bridge: more growth than road
    { at: 0.5, heaps: 2, tough: 1, look: 'barrier' }, // on the far bank, where somebody once tried to hold them
    { at: 0.655, heaps: 2, tough: 1.1, look: 'column' }, // a column like this one that did not get through
    { at: 0.85, heaps: 3, tough: 1, look: 'thick' },
  ],
  /**
   * The bases beside the road (BASES.sizes) and the stretches each of them feeds: 0 up to the first block, 5 from the last one to the border. What comes on a stretch
   * (`stages`) climbs out at those that stand. alone: the share of it that comes from the open country beside the column and does not stop when they are all broken; then nothing
   * large comes any more and no assault. wild: how far beside the middle of the column that is and how far before it, at least `edge` inside the arena; turn: s between its two sides; told: s into the drive until the radio speaks of the first.
   */
  bases: [
    { at: [0.145, 0.17], size: 'brood', feeds: [0] },
    { at: [0.275, 0.58], size: 'brood', feeds: [0, 1] },
    { at: [0.395, 0.3], size: 'plated', feeds: [1] },
    { at: [0.475, 0.8], size: 'brood', feeds: [1, 2] },
    { at: [0.53, 0.26], size: 'brood', feeds: [2] },
    { at: [0.66, 0.63], size: 'plated', feeds: [2, 3] },
    { at: [0.7, 0.2], size: 'brood', feeds: [3, 4] },
    { at: [0.79, 0.33], size: 'brood', feeds: [4] },
    { at: [0.845, 0.86], size: 'plated', feeds: [4] },
    { at: [0.93, 0.68], size: 'brood', feeds: [5] },
  ],
  alone: 0.3, wild: { off: 900, ahead: 360, edge: 60, turn: 9 }, told: 9,
  burst: { radius: 430, damage: 300, ap: 3, knock: 620 }, // a heap or a carrier that goes up takes the swarm around it along
  halt: 920, // the first carrier stops this far before the middle of a heap: outside of a barrage on it (what falls beyond its spread is 725 from the beacon), with room for a throw that misses
  near: 160, // this far from that place the column counts as halted

  /**
   * How they drive. speed: on a free, level road, as much as a bus engine gets out of all that plate; climb: share of it lost per unit of slope, down to `least`;
   * swarm: slower with more than `count` machines within `reach`; accel, brake: units/s².
   * One behind the other down the middle of the road, `gap` from one to the next (a carrier is some 98 long) and `headway` s more at speed; weave: so far beside the middle, by turns.
   * follow: the first one keeps behind the player: at full speed only while they are `far` ahead of it along the road, slower the less that is, at `near` and with the player beside the
   * column or gone from the road for a base, no more than a crawl (`least`; `home` once nothing lies on the road any more); with the player `lost` behind the last one the crawl all but stops (`wait`). close: the first one
   * slows down as well while the gaps are on average [from, to] times what they should be, down to `slack`, so that the column does not come apart.
   */
  drive: {
    speed: 79, climb: 3.2, least: 0.6, accel: 26, brake: 60, swarm: { reach: 75, count: 12, slow: 0.6 },
    gap: 144, headway: 0.35, weave: 4,
    follow: { near: 550, far: 1450, least: 0.34, home: 0.75, lost: [350, 900], wait: 0.08 }, close: [1.1, 1.7], slack: 0.4,
  },
  /** As with a gate (DEFENCE): each loses at most `guard` of its hull a second. */
  care: { guard: 0.008, warnAt: [0.5, 0.25] },
  hull: { half: 55, wide: 17, top: 36 }, // the body of a carrier, which nobody gets through (sim/vehicles.ts): half its length, blade included, half its breadth, its roof
  /**
   * People from the villages ride in them, so no strike is flown onto one, all night (ward.ts): the ground kept shut around each, half as long and wide as this. A strike on the road before the column holds it up: the drivers stop
   * `off` short of the ground it marks and wait until it is over, looking `ahead` along the road in steps of `step`; who is in there already drives on.
   */
  shut: { hw: 58, hh: 32 }, heed: { off: 95, ahead: 1500, step: 24 },
  /**
   * One that finds itself on such ground, or less than `within` beside it, gets off it as best it can (sim/director/flight.ts), until it is `clear` of it: along the road, off to a side or backwards. They are heavy: `faster` × what they
   * drive at anyway, with the same slow engine; reverse: units/s backwards; turn: the smallest circle (radius). It weighs its ways every `think` s by driving each of them ahead of time (`trial`: steps of dt, up to `most` s, `back` on the way to the road, of which the first `lead` s are a turn of the wheel or a bit in reverse):
   * sides, backing: rad off its nose, forwards and in reverse; dear: s that a rad off the road counts for, up to `askew`; keep: s that another way has to be better by. body: how much room it needs, half: beside obstacles, long and wide: to the middle of
   * another, hull: half its length and breadth. steep, wade: the slope and the footing it does not drive onto. Then it comes back, aiming `look` ahead along the road: on its rails again within `railed` of its middle and `inLine` rad of its direction; off: so near the
   * middle it is on the road's own ground; patience: s on the way back after which it no longer minds what is in its way; near: how far along the road it is looked for around where it was; straighten: rad/s the nose swings in;
   * again: s before the horn and the call come again.
   */
  flee: {
    faster: 1.25, reverse: 38, turn: 78, within: 88, clear: 104, think: 0.5, trial: { dt: 0.25, most: 7, back: 9 }, lead: 0.75, sides: [0.35, 0.7, 1.05, 1.4], backing: [0.4, 0.85], dear: 0.5, askew: 1.5, keep: 0.6,
    body: { half: 24, long: 104, wide: 34, hull: [51, 16] }, steep: 0.45, wade: 0.6, look: 130, railed: 10, inLine: 0.22, off: 42, patience: 10, near: 420, straighten: 0.5, again: 12,
  },
  /** The bumper: light machines (mass) in front of one that drives at least at `from` go under it. */
  plough: { from: 30, ahead: 40, reach: 20, maxMass: 1.5, damage: 40, ap: 2, knock: 260 },
  /** One that is lost rolls out of the column, slowing down, `off` the middle of the road, and burns there. */
  wreck: { off: 86, brake: 34, shift: 60 },
  /** The machine gun on every roof (a turret, sim/sentries.ts): never runs dry, falls with its carrier. height: of its barrel. */
  gun: { gun: 'light', rate: 9, damage: 9, pierce: 1, ap: 2, range: 560, radius: 0, height: 46 },

  /** What comes from orbit as the column stops, or as the block falls if it never had to: machines that go on with it, in `pods`. Few: they guard the carriers, and sweeping the road is the player's work. No supplies: a station is what the player brings along. */
  help: [
    { force: { trooper: 3, launcher: 1 }, pods: 1 },
    { force: { trooper: 5, launcher: 1 }, pods: 2 },
    { force: { trooper: 5, launcher: 1, walker: 1 }, pods: 2 },
    { force: { trooper: 5, launcher: 1, walker: 1 }, pods: 2 },
    { force: { trooper: 6, launcher: 2, walker: 1 }, pods: 3 },
  ],
  reward: { cooldownCut: 0.3, reinforce: 1 }, // for each block: share of every cooldown made up for, and mechs in reserve
  lull: 5, // s after a block has fallen without anything new

  /** What comes on each stretch as the column drives (`drive`) and stands before its block (`halt`), with all of its bases standing: as a breakthrough's stages (config/missions/campaign.ts siege). waves: so many assaults of that kind come whether the block stands that long or not; those that have not set off when it falls come after the column on the road. */
  stages: [
    {
      drive: { rate: 41, size: [110, 150], mix: { mite: 0.97, beetle: 0.01, flyer: 0.02 } },
      halt: { waves: 1, rate: 47, size: [110, 150], mix: CROWD, assault: { every: 18, count: 700, mix: WAVE } },
    },
    {
      drive: { rate: 56, size: [130, 170], mix: CHASE },
      halt: { waves: 1, rate: 57, size: [140, 180], mix: CROWD, assault: { every: 18, count: 950, mix: WAVE }, big: { every: 24, groups: [['reaver', 1], ['charger', 3]] } },
    },
    {
      drive: { rate: 62, size: [130, 170], mix: LATE },
      halt: { waves: 2, rate: 62, size: [150, 190], mix: CROWD, assault: { every: 18, count: 1050, mix: WAVE }, big: { every: 22, groups: [['brood', 1], ['reaver', 2], ['charger', 3]] } },
    },
    {
      drive: { rate: 64, size: [140, 180], mix: LATE },
      halt: { waves: 3, rate: 64, size: [150, 200], mix: CROWD, assault: { every: 18, count: 1100, mix: WAVE }, big: { every: 20, groups: [['charger', 5], ['reaver', 2], ['brood', 1]] } },
    },
    {
      drive: { rate: 66, size: [140, 190], mix: LATE },
      halt: { waves: 4, rate: 64, size: [160, 210], mix: CROWD, assault: { every: 18, count: 1150, mix: LAST }, big: { every: 18, groups: [['reaver', 3], ['charger', 5], ['brood', 2]] } },
    },
    { drive: { rate: 66, size: [150, 200], mix: LATE, assault: { every: 14, count: 800, mix: LAST } } },
  ],
} satisfies Tuning, () => ({ blocks: T.convoyBlocks }));

/**
 * What lies over the road around each heap (sim/worldgen/roadblocks.ts), all of it gone with the heap. arch: ribs (they reach over the road by 15 × r) that meet over it; hedge: spires and eggs out to `reach` on either side, plates
 * before them. looks: hedge: share of the spires that grow; arch: how many pairs of ribs; wrecks: what was driven or dragged there, [kind, beside the middle, before (−) or behind it, rad askew
 * from the way of the road, more]; nothing tall lies on the road right before a heap, which has to be seen, and every second heap has its list the other way round.
 */
export const ROADBLOCK = {
  arch: { off: 200, along: [-78, 66], height: 236, r: 15 },
  hedge: { from: 236, reach: 420, step: 46, wander: 26, spire: [[26, 34], [15, 22]], height: [[210, 280], [90, 130]], eggs: 0.5 }, // spire, height: ranges near the road and at the far end
  plates: { at: [250, 350], along: 62 },
  clear: 200, // open ground around each heap besides
  swept: 90, // what stood closer to the middle of the road than this is gone without a trace
  between: 130, // where another heap lies before it, wrecks only so far before this one
  askew: 0.16, // rad, more or less of it for every wreck
  looks: {
    wrecks: { hedge: 0.45, arch: 1, wrecks: [
      ['bus', -112, -148, 0.32], ['car', 78, -118, 0.6], ['car', -52, -112, 2.3], ['truck', 128, -34, 1.0, { style: 'cargo' }], ['car', -128, 30, 0.9], ['car', 26, -170, 0.3], ['car', -32, -214, 0.12],
      ['car', 40, -262, -0.1], ['wreck', -44, -318, 0.2, { hw: 38, hh: 14, height: 18 }], ['car', 116, -210, 1.9], ['car', 20, 128, 2.8], ['wreck', -40, 150, 1.2, { hw: 30, hh: 13, height: 20 }]] },
    grown: { hedge: 1, arch: 2, wrecks: [['truck', -110, -112, 0.7, { style: 'cargo' }], ['car', 84, -116, 0.7], ['wreck', 60, 120, 1.9, { hw: 34, hh: 14, height: 24 }]] },
    barrier: { hedge: 0.6, arch: 1, wrecks: [
      ['container', -112, -112, 1.25, { style: 'rust' }], ['container', 114, -100, 1.9, { style: 'green' }], ['truck', 130, 40, 0.6, { style: 'military' }], ['wreck', -136, 24, 0.7, { hw: 40, hh: 15, height: 30 }],
      ['sandbag', -36, -148, 1.45, { hw: 34 }], ['sandbag', 40, -156, 1.66, { hw: 34 }], ['truck', 10, 128, 1.3, { style: 'military' }]] },
    column: { hedge: 0.45, arch: 1, wrecks: [
      ['bus', 36, -156, 0.1], ['car', -44, -118, 0.7], ['truck', 118, -70, 0.5, { style: 'military' }], ['truck', 32, -268, -0.12, { style: 'cargo' }], ['bus', 40, -384, 0.06], ['car', -38, -196, 0.2],
      ['wreck', -48, -292, 0.1, { hw: 36, hh: 14, height: 18 }], ['truck', 40, -490, 0.05, { style: 'tanker' }], ['truck', -30, 132, 1.0, { style: 'cargo' }]] },
    thick: { hedge: 1, arch: 2, wrecks: [
      ['bus', 116, -128, 0.5], ['truck', -108, -98, 0.9, { style: 'cargo' }], ['car', 42, -122, 2.2], ['wreck', -30, 124, 1.4, { hw: 40, hh: 15, height: 28 }], ['car', 84, 104, 0.4]] },
  },
} satisfies Tuning;
