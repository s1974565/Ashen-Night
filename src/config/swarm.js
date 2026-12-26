// How the swarm comes: in packs, in one-sided assaults, from its bases, now and then with a giant, in the horde before dawn, and
// what is left of it then. Who comes on which night is in missions.js and endless.js, what each machine does in enemies.js.

/**
 * Packs (sim/director/packs.js): the night's steady stream (`rate` of the phases) is saved up and let loose as a crowd that
 * marches in together from the side the swarm leans on.
 */
export const PACKS = {
  stray: 0.08, // share of the stream that still turns up alone, anywhere around the player
  head: 0.6, // the first pack of a night is this far saved up already
  dist: [900, 1200], // from the player to the middle of a pack
  spacing: 17, // a pack's radius: spacing × √bodies
  jitter: 0.3, // rad a pack may stand off the swarm's side
  over: 1.8, // s a pack needs to climb out
  emerge: 0.6,
  perSide: [2, 4], // packs before the swarm changes sides
};

/**
 * One-sided assaults (sim/director/assault.js): after `warn` s of announcement the whole crowd climbs out over `pour` s along a
 * line on one side of the player.
 */
export const ASSAULT = {
  warn: 5,
  pour: 6,
  emerge: 0.6, // s each machine needs to climb out
  max: 1100, // bodies in one assault, after difficulty
  mix: { mite: 1 },
  // the line: distance from the player, half-angle; after `strict` blocked tries the angle opens by `fan` × per try
  line: { dist: [780, 1080], spread: 0.36, strict: 5, fan: 0.4 },
  headSpread: 280, // where the mission fixes the places it comes from (world.heads): radius of the crowd at each
  front: { sides: 16, turn: 1.2 }, // the side: picked out of `sides` directions, at least `turn` rad from the last
};

/**
 * The horde (sim/director/horde.js): the last thing every night sends, and free play's every few waves. An assault in the form
 * below (fields as in ASSAULT) that covers a whole side of the horizon in many ranks, then smaller waves (HORDE_WAVE) of the same
 * kind, each from a side of its own; everything else pauses for it. `horde.count` in missions.js and endless.js is what `mass` and
 * `waves` are shares of.
 */
export const HORDE = {
  lead: 80, // s before dawn that it is announced: long enough for all of its waves
  mass: 0.85,
  waves: [0.2, 0.25, 0.3], // after the mass, one every `every` s, counted from when it breaks loose
  every: 15,
  refresh: 0.35, // share of every strike's cooldown the ship makes up for as a wave is announced (all of it for the mass)
  rest: 4, // s of quiet before that on a night that ends with its objective
  warn: 15,
  pour: 9,
  emerge: 0.8,
  max: 4000,
  mix: { mite: 1 },
  line: { dist: [850, 1650], spread: 1.13, strict: 8, fan: 0.06 },
  headSpread: 400,
  march: true, // in step until it is close
  waits: true, // who finds no room on the field comes as soon as there is some
};

export const HORDE_WAVE = { ...HORDE, warn: 4, pour: 4 };

/**
 * Swarm bases (world.bases, sim/director/bases.js) at map.anchors.bases [[x, y, size]]: a hatchery with guards and dug-in guns.
 * While it stands it sends raids of its own at the player; breaking it is a bonus, except where it is the night's objective.
 *
 * What sets the three sizes apart is how they are taken:
 *   small   the core lies open and little guards it: rush in and shoot it
 *   medium  its towers and mines face the side the player starts on (`arc`): go round, or let strikes open the front
 *   large   the core is shut under a screen that three furnaces around it feed: put out the furnaces first
 *
 * r: the ground it covers; core {hp: share of a nest's, breed: how slowly it hatches, brood: what (null: as any nest)};
 * defences: a garrison (GARRISON); guard: who sleeps around it; raid {mix, size, every, perNight}: what it sends;
 * reward {salvage (campaign), cooldownCut, score and reinforce (free play)}.
 */
export const BASES = {
  sides: ['북쪽', '남쪽', '동쪽', '서쪽'], // by where it lies on the map (N, S, E, W); its name is that and the label of its size
  guardRing: [0.46, 0.94], // × r
  firstRaid: [40, 55], // s into the night
  alert: 440, // the player this close to its rim wakes the guards; so does any hit on the base
  sizes: {
    small: {
      label: '소규모 기지', r: 190, core: { hp: 0.45, breed: 3, brood: { mite: 26, leaper: 1 } },
      defences: { thorn: { n: 1 }, mine: { n: 6, ring: [230, 340] } }, guard: { mite: 55, leaper: 3 },
      raid: { mix: { mite: 22, leaper: 1 }, size: 55, every: [50, 70], perNight: 4 },
      reward: { salvage: 20, cooldownCut: 0.3, score: 300, reinforce: 0 },
    },
    medium: {
      label: '중규모 기지', r: 260, core: { hp: 0.75, breed: 2.5, brood: null },
      defences: { mortar: { n: 2 }, thorn: { n: 4, arc: 3.5 }, mine: { n: 20, arc: 3.7 } }, guard: { mite: 45, beetle: 5, spitter: 4 },
      raid: { mix: { mite: 22, beetle: 1, leaper: 1 }, size: 75, every: [45, 60], perNight: 5 },
      reward: { salvage: 40, cooldownCut: 0.5, score: 600, reinforce: 1 },
    },
    large: {
      label: '대규모 기지', r: 340, core: { hp: 1.4, breed: 2, brood: null },
      defences: { furnace: { n: 3 }, mortar: { n: 2 }, thorn: { n: 4, ring: [310, 350] }, mine: { n: 22, ring: [390, 540] } },
      guard: { mite: 80, beetle: 8, spitter: 6, charger: 2 },
      raid: { mix: { mite: 20, beetle: 2, leaper: 1, bomber: 1 }, size: 100, every: [45, 60], perNight: 6 },
      reward: { salvage: 80, cooldownCut: 0.8, score: 1500, reinforce: 2 },
    },
  },
};

export const GARRISON_FALL = 3; // how many of a garrison go out in one step once what they guard has fallen

/**
 * What the swarm digs in around a nest (sim/director/garrison.js), by type: spread evenly over a ring of [least, most] from its
 * middle, or over an `arc` of it (rad) toward the player's start; gap: how far apart the mines lie at least. A garrison names
 * how many (`n`) and what it wants otherwise. It all dies with the nest. `nest`: what stands around those of the third night.
 */
export const GARRISON = {
  furnace: { ring: [238, 244] },
  mortar: { ring: [170, 190] },
  thorn: { ring: [200, 270] },
  mine: { ring: [270, 430], gap: 60 },
  nest: { thorn: { n: 3 }, mine: { n: 14 } },
};

/**
 * The giant (sim/director/giant.js), a massif: at most once a campaign, on the night its seed picks (`nights`: chance per night),
 * and now and then in free play: from `first` s on, a chance every `every` s that grows by `step`, then `rest` s of peace.
 */
export const GIANT = {
  enemy: 'massif',
  nights: { 2: 0.26, 3: 0.3, 5: 0.3 },
  at: [60, 95], // s into the night when the ground starts to shake
  warn: 12, // s from the first tremor until it walks in from the border
  minDist: 1500, // it comes in at least this far from the player
  free: { first: 300, every: 45, chance: 0.2, step: 0.15, rest: 360 },
};

/** The end of a night (sim/director/dawn.js): nothing new comes, what is left hunts the player, and withers after `limit` s. */
export const DAWN = {
  limit: 60,
  few: { count: 4, after: 25 }, // the last few give up sooner, so nobody has to search for them
};
