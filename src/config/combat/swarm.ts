import type { Catalog, Tuning } from '../records.ts';
// How the swarm comes: in packs, in one-sided assaults, from its bases, now and then with a giant, in the horde before dawn, and
// what is left of it then. Who comes on which night is in config/missions/campaign.ts and endless.ts, what each machine does in enemies.ts.
import { T, worded } from '../../text/index.ts';

/**
 * What a crowd is made of (sim/kinds.ts). points: what each kind costs, by how much it asks of the player; colossi and massifs come by a clock of their own. always: shares of what is not spent on mites that go
 * to these in every crowd. How much the mites get is DIFFICULTY.mites and, night by night, MISSIONS.special.
 */
export const CROWDS = {
  points: { mite: 1, flyer: 1, leaper: 3, bomber: 4, spitter: 5, beetle: 10, charger: 30, reaver: 40, brood: 60 },
  always: { beetle: 0.2, flyer: 0.1 },
};

/**
 * Packs (sim/director/packs.ts): the night's steady stream (`rate` of the phases) is saved up and let loose as a crowd that
 * marches in together from the side the swarm leans on.
 */
export const PACKS = {
  stray: 0.08, // share of the stream that still turns up alone, anywhere around the player
  head: 0.6, // the first pack of a night is this far saved up already
  dist: [900, 1200], // from the player (or the carrier it is after) to the middle of a pack
  spacing: 17, // a pack's radius: spacing × √bodies
  jitter: 0.3, // rad a pack may stand off the swarm's side
  over: 1.8, // s a pack needs to climb out
  emerge: 0.6,
  perSide: [2, 4], // packs before the swarm changes sides
} satisfies Tuning;

/**
 * One-sided assaults (sim/director/assault.ts): after `warn` s of announcement the whole crowd climbs out over `pour` s along a
 * line on one side of the player.
 */
export const ASSAULT = {
  warn: 5,
  pour: 6,
  emerge: 0.6, // s each machine needs to climb out
  max: 1900, // bodies in one assault, after difficulty
  mix: { mite: 1 },
  // the line: distance from the player, half-angle; after `strict` blocked tries the angle opens by `fan` × per try
  line: { dist: [780, 1080], spread: 0.36, strict: 5, fan: 0.4 },
  headSpread: 280, // where the mission fixes the places it comes from (world.heads): radius of the crowd at each
  front: { sides: 16, turn: 1.2 }, // the side: picked out of `sides` directions, at least `turn` rad from the last
};

/**
 * The horde (sim/director/horde.ts): the last thing every night sends, and free play's every few waves. An assault in the form below (fields as in ASSAULT) of `horde.count` machines (config/missions/campaign.ts,
 * endless.ts); everything else pauses for it. `each` of them climb out at every place, as many places at once as the difficulty has `mouths`, and until all are out new ones follow as others
 * fall, at least `batch` at a time: no more than `deep` × as many as one set of places holds are on the field, and never more than ENEMY_AI.maxAlive.
 */
export const HORDE = {
  lead: 80, // s before dawn that it is announced: long enough for all of it
  each: 1000, deep: 1.5, batch: 90,
  headSpread: 430, // radius of the crowd at each place: shoulder to shoulder
  ahead: 1150, apart: 0.8, turn: 0.55, // where the mission fixes no places: so far from the player, so many rad apart, and every other set of them turned by so much
  refresh: 0.15, // share of every strike's cooldown the ship makes up for as the next places open (all of it when it is announced)
  rest: 4, // s of quiet before that on a night that ends with its objective
  warn: 15,
  pour: 6,
  emerge: 0.8,
  max: 12000,
  mix: { mite: 1 },
  line: { dist: [850, 1650], spread: 0.75, strict: 8, fan: 0.06 },
  march: true, // in step until it is close
  waits: true, // who finds no room on the field comes as soon as there is some
  pay: 0.4, // × what each is worth: there are so many
};

/** Bosses that walk in together (sim/director/bosses.ts): each on a side of its own, far enough off to be seen coming. Fields as in ASSAULT. */
export const BOSS_GROUP = {
  line: { dist: [1200, 1600], spread: 0.3, strict: 2, fan: 0.4 },
  headSpread: 200, apart: 1300, // around one of world.heads, and between two that have to share one
};

/**
 * Which of several bosses the player fights, for the boss bar (foeOf, sim/director/bosses.ts): the one hit last. strike: a strike's hit counts
 * as one of the player's own weapons so many s ago; hold: s another has to be ahead by, so that a blast on two of them changes nothing.
 */
export const BOSS_FOE = { strike: 4, hold: 1 };

/**
 * Swarm bases (world.bases, sim/director/bases.ts) at map.anchors.bases [[x, y, size]]: a hatchery with guards and dug-in guns.
 * While it stands it sends raids of its own at the player; breaking it is a bonus, except where it is the night's objective.
 *
 * What sets the three sizes apart is how they are taken:
 *   small   the core lies open and little guards it: rush in and shoot it
 *   medium  its towers and mines face the side the player starts on (`arc`): go round, or let strikes open the front
 *   large   under an energy shield to shoot down first; then the core is still shut under a screen that three furnaces around it feed
 * and two more beside the convoy's road (CONVOY.bases), which send no raids of their own but feed what comes at the column:
 *   brood   a nest that lies open; it falls quickly
 *   plated  a great nest: its scutes have to come off first
 *
 * r: the ground it covers; core {type: what stands in its middle (none: a nest), hp: share of the hull of one, breed: how slowly it hatches, brood: what (null: as any nest)};
 * defences: a garrison (GARRISON); guard: who sleeps around it; raid {mix, size, every, perNight}: what it sends (null: nothing);
 * reward {salvage (campaign), cooldownCut, score and reinforce (free play)}.
 */
const basesConfig = worded({
  guardRing: [0.46, 0.94], // × r
  firstRaid: [40, 55], // s into the night
  alert: 440, // the player this close to its rim wakes the guards; so does any hit on the base
  /**
   * The dome over a size that has a `shield` {r at its foot, h, hp}: it has to be shot down before anything in it can be hurt. blast: the
   * share of its damage a strike's blast wears it by; push: how far a body found in it is moved in a step.
   */
  shield: { blast: 0.3, push: 40, clear: 45, touch: 0.5, fed: 0.7 }, // clear: how far off what is called down lands; touch: s between two sparks; fed: how high, as a share of its height, what feeds one meets it
  sizes: {
    small: {
      r: 190, core: { hp: 0.45, breed: 3, brood: { mite: 26, leaper: 1 } },
      defences: { thorn: { n: 1 }, mine: { n: 6, ring: [230, 340] } }, guard: { mite: 55, leaper: 3 },
      raid: { mix: { mite: 22, leaper: 1 }, size: 55, every: [50, 70], perNight: 4 },
      reward: { salvage: 20, cooldownCut: 0.3, score: 300, reinforce: 0 },
    },
    medium: {
      r: 260, core: { hp: 0.75, breed: 2.5, brood: null },
      defences: { mortar: { n: 2 }, thorn: { n: 4, arc: 3.5 }, mine: { n: 20, arc: 3.7 } }, guard: { mite: 45, beetle: 5, spitter: 4 },
      raid: { mix: { mite: 22, beetle: 1, leaper: 1 }, size: 75, every: [45, 60], perNight: 5 },
      reward: { salvage: 40, cooldownCut: 0.5, score: 600, reinforce: 1 },
    },
    large: {
      r: 340, core: { hp: 1.4, breed: 2, brood: null }, shield: { r: 440, h: 400, hp: 30000 },
      defences: { furnace: { n: 3 }, mortar: { n: 2 }, thorn: { n: 4, ring: [310, 350] }, mine: { n: 22, ring: [390, 540] } },
      guard: { mite: 80, beetle: 8, spitter: 6, charger: 2 },
      raid: { mix: { mite: 20, beetle: 2, leaper: 1, bomber: 1 }, size: 100, every: [45, 60], perNight: 6 },
      reward: { salvage: 80, cooldownCut: 0.8, score: 1500, reinforce: 2 },
    },
    brood: {
      r: 220, core: { hp: 2.4, breed: 3, brood: null },
      defences: { thorn: { n: 2 }, mine: { n: 8, ring: [260, 380] } }, guard: { mite: 40, leaper: 2, spitter: 2 },
      raid: null,
      reward: { salvage: 10, cooldownCut: 0.3, score: 300, reinforce: 0 },
    },
    plated: {
      r: 290, core: { type: 'greatnest', hp: 1.6, breed: 2.5, brood: null },
      defences: { thorn: { n: 4, ring: [240, 320] }, mortar: { n: 1, ring: [230, 260] }, mine: { n: 14, ring: [330, 500] } }, guard: { mite: 50, beetle: 4, spitter: 4 },
      raid: null,
      reward: { salvage: 25, cooldownCut: 0.6, score: 600, reinforce: 1 },
    },
  },
} satisfies Tuning, () => ({ sizes: T.bases }));
export const BASES = basesConfig as typeof basesConfig & { sizes: Catalog<typeof basesConfig.sizes> };

/**
 * What pours out of a nest as it is attacked (sim/director/hives.ts). out: by grade of a nest and size of a base: how many, before difficulty, and s until it can again; warn: s it swells and
 * screams before, over: s they take to come out, emerge: s each needs to get going; mouth, ground: out of its openings (within `arc` of the side of the player) and, that `share` of them, out of the
 * ground around it, so far from its rim; clear: never nearer to the player than this, if `tries` places have any; grudge: s they go for the player, however far off; pay: × what they are worth.
 * guard: who sleeps around a nest (a base has its own, BASES.sizes) between so far and so far from its rim, until the player comes within `wakes` of it or hits any of them or the nest.
 */
const hivesConfig = {
  out: {
    nest: { n: 70, rest: 15 }, greatnest: { n: 100, rest: 18 }, mothernest: { n: 140, rest: 20 },
    small: { n: 55, rest: 15 }, medium: { n: 75, rest: 17 }, large: { n: 110, rest: 20 }, brood: { n: 60, rest: 15 }, plated: { n: 95, rest: 18 },
  },
  mix: { mite: 18, leaper: 1 },
  warn: 1, over: 1.3, emerge: 0.45, mouth: { arc: 1.4, gap: [12, 70] }, ground: { share: 0.4, gap: [70, 230] }, clear: 170, tries: 8, grudge: 25, pay: 0.4,
  guard: {
    nest: { of: { mite: 70, leaper: 2 }, gap: [60, 330] }, greatnest: { of: { mite: 100, leaper: 4, beetle: 4 }, gap: [70, 420] }, mothernest: { of: { mite: 130, leaper: 5, beetle: 6 }, gap: [90, 560] },
  },
  wakes: 700,
} satisfies Tuning;
export const HIVES = hivesConfig as typeof hivesConfig & { out: Catalog<typeof hivesConfig.out>; guard: Catalog<typeof hivesConfig.guard> };

export const GARRISON_FALL = 3; // how many of a garrison go out in one step once what they guard has fallen

/**
 * What the swarm digs in around a nest (sim/director/garrison.ts), by type: spread evenly over a ring of [least, most] from its
 * middle, or over an `arc` of it (rad) toward the player's start; gap: how far apart the mines lie at least. A garrison names
 * how many (`n`) and what it wants otherwise. It all dies with the nest. `nest`: what stands around those of the valley.
 */
const garrisonConfig = {
  furnace: { ring: [238, 244] },
  mortar: { ring: [170, 190] },
  thorn: { ring: [200, 270] },
  mine: { ring: [270, 430], gap: 60 },
  gland: { ring: [590, 680] },
  nest: { thorn: { n: 3 }, mine: { n: 14 } },
  greatnest: { thorn: { n: 4, ring: [240, 320] }, mortar: { n: 1, ring: [230, 260] }, mine: { n: 18, ring: [330, 520] } },
  mothernest: { gland: { n: 4 }, thorn: { n: 6, ring: [520, 600] }, mortar: { n: 2, ring: [330, 380] }, mine: { n: 22, ring: [720, 900] } },
} satisfies Tuning;
export const GARRISON = garrisonConfig as Catalog<typeof garrisonConfig>;

/** The end of a night (sim/director/dawn.ts): nothing new comes, what is left hunts the player and has to fall, giants too. */
export const DAWN = {
  reach: 2600, // what is farther from the player as the day breaks withers there and then: nobody walks back over a long map for it
  stuck: 45, // s without one of them falling, no giant among them: they cannot be reached, and wither
};
