import type { Tuning } from '../records.ts';
// The last night (sim/director/finale.ts) around the village: what is left of the swarm, the colossi, the flood that cannot be held, and the ark that comes
// back after all with its fleet (sim/fleet.ts). Places are shares of the arena; the enemy comes from the north, the shelters lie in the south.

const NORTH = [[0.4, 0.28], [0.6, 0.28]];
const CROWD = { mite: 82, beetle: 3.2, spitter: 1.6, bomber: 2.8, leaper: 4, flyer: 2, charger: 2.4, brood: 0.1, reaver: 0.25 };

const DUG_IN = [{ from: -1.9, to: 1.9, build: ['wall', 'container', 'wall', 'truck'] }];

/**
 * What the people of the village have dug in behind: one ring around its shelters inside the other, open to the south (sim/worldgen/rings.ts). The outermost closes the
 * hole that the first night left in the town's rampart (RAMPART): it is the line that is held, and the guns farther in fire over it. rally: so far inside it a new mech comes down. A ring of radius `r` has `arcs`, `from` .. `to` rad from north: a stretch of something `long`, then `gap`
 * open, and so on, what a stretch is made of goes by `build`, in turn. Behind the low ones, over which one can fire, stand two guns of DEFENCE.turrets (`guns`, in turn),
 * `back` behind it and `beside` its middle (line by line, so that none stands in front of another), in so many `lines` `deep` apart, with `hp` hull; `stand`: how high
 * their stands are, line by line, put together in a day out of scrap, behind what they could not fire over from the ground. At one gun of the outermost in `manned` a crew [type, dx, dy]. The great guns (DEFENCE.turrets.siege)
 * stand where the place has them (sim/director/mounts.ts). tower: one stretch in so many of those one cannot see over has a watchtower behind it.
 */
export const RINGS = {
  middle: [0.5, 0.895], edge: 110, long: 216, gap: 124, tower: 4, back: 66, beside: [58, 100], deep: 104, hp: 500, manned: 3, rally: 350,
  crew: [['trooper', -40, 55], ['launcher', 40, 55]],
  rows: [
    { // on the edge of the slope of rubble that is left of the outer wall (RAMPART)
      r: 2312, guns: ['gun', 'rocket', 'gun', 'gun', 'heavy', 'gun', 'heavy', 'gun'] satisfies ('gun' | 'rocket' | 'heavy')[],
      arcs: [{ from: -0.3, to: 0.3, build: ['patch'], gap: 100, lines: 2, stand: [64, 84] }],
    },
    { r: 1640, guns: ['gun', 'heavy', 'gun', 'rocket'] satisfies ('gun' | 'rocket' | 'heavy')[] }, // up on the inner wall, two on every piece (RAMPART.turrets)
    { r: 1000, guns: ['gun', 'heavy', 'rocket'] satisfies ('gun' | 'rocket' | 'heavy')[], arcs: DUG_IN },
  ],
  shelters: { at: [[0.34, 0.92], [0.345, 0.95], [0.66, 0.92], [0.655, 0.95]], clear: 90 }, // where the people are
} satisfies Tuning;

export const FINALE = {
  heads: NORTH, // where the swarm comes from, for whoever asks: shares of the arena
  /**
   * One stage after another. quiet: s before it begins, t is counted from its end. tide: {rate, arc, mix}: how many set off on the horizon each second meanwhile and from
   * where (rad off north; sim/tide.ts), who gets nearer comes from nowhere else. events: at `t` s, once `left` bosses or fewer walk: send (a pack of `n` over so
   * many s, `r` out), walk (`count` bosses from the horizon, in that order of TIDE.giants).
   * ends: how many s it lasts. waits: it counts only from the beacon for the fleet on. press: giants keep walking in, so that the fleet has something to bring down (as `press` below, `as` in TIDE.giants).
   * The tide and the giants of the last one go on by day, as long as the player is there.
   */
  stages: [
    { // hardly anybody is left after the total war: it is as quiet as they say
      id: 'remnants', quiet: 0,
      events: [{ t: 3, send: { n: 5, over: 9, r: 4600, arc: [-0.35, 0.35], mix: { mite: 1 } } }, { t: 15, send: { n: 4, over: 6, r: 4600, arc: [-0.5, 0.2], mix: { mite: 1 } } }],
      ends: 30,
    },
    { // the horizon begins to move, and what stood guard behind the base walks in it; the great guns open fire
      id: 'host', quiet: 0,
      tide: { rate: 650, arc: [-0.8, 0.8], mix: { mite: 92, beetle: 1.6, spitter: 0.4, bomber: 1.6, flyer: 2, leaper: 1.6, charger: 0.7 } },
      events: [ // colossi, and nothing larger yet: many at first, then the next as one falls
        { t: 2, walk: 'colossus', count: 4, as: 'van' as const }, { t: 16, walk: 'colossus', count: 2, as: 'herd' as const },
        { t: 42, walk: 'colossus', count: 2, as: 'van' as const, left: 4 },
      ],
      ends: 85,
    },
    { // everything the planet has, first of all two massifs with colossi around them (GIANT.when), and more and more (`press`): it ends when the fleet is there
      id: 'flood', quiet: 6,
      tide: { rate: 1600, arc: [-1.15, 1.15], mix: CROWD },
    },
    { // the fleet is there: it goes on as before until the beacon is thrown, from which this stage counts, and then the fleet tears it up
      id: 'relief', quiet: 0, waits: true,
      tide: { rate: 1300, arc: [-1.15, 1.15], mix: CROWD },
      press: { // as below; the clock runs from the coming of the fleet on, until day breaks
        atOnce: 26, walk: [{ enemy: 'colossus', from: 0, every: 3, count: [2, 2] }, { enemy: 'massif', from: 2, every: 9, count: [1, 1] }], as: 'late' as const,
      },
      ends: 70,
    },
  ],
  /**
   * The machines that lived through the breakthrough of the night before (world.mods.returned {type: n}) come down first of all, and what the ship has in reserve with them, all in the village behind the walls: as many as `each` in
   * `pods` pods every `every` s from `first` s on, the big ones before the small (`order`), at the places `at` [to the east, to the north] of its square (`square`, shares of the arena), in turn. The tanks come by carrier, one after the other from
   * `tanks.first` s on, each to a place of its own, and never past the one that rises again there. From there they go to their places on foot (`stands`), and it is all there is that night: nobody replaces one that falls.
   * reserve: the least the night begins with, two squads and a tank (core/campaign/reserve.ts). usual: how many came back where the story does not say (a night played by itself).
   */
  returned: { order: ['tank', 'walker', 'launcher', 'trooper'], carried: 'tank', square: [0.5, 0.81], tanks: {
    first: 6, at: [[0, 120], [-440, 100], [440, 100], [0, -300], [640, -20], [-640, -20], [0, -560]]
  }, first: 1.5, every: 2.5, each: 16, pods: 3, at: [[-240, -60], [240, -60], [0, -200], [-420, 60], [420, 60]],
    reserve: { tank: 1, walker: 4, launcher: 8, trooper: 32 }, usual: { tank: 4, walker: 14, launcher: 18, trooper: 64 } },
  /**
   * Where these stand, and whoever else is with the player but for the crews at the guns (sim/director/stands.ts): nobody goes with the player that night, they hold the line until they fall. Their first rank stands `front` from
   * the middle, as far as `span` rad to each side of the north, and nearer where the wall is gone (`hole`); `ways`: openings, rad off the north, that stay free, `lane` wide to each side. `deep` ranks, one `rank` behind the other, places `apart`, and `room` around
   * each machine. rows: the ranks a kind goes for, in that order. looks: a place is one only if a gun there clears what stands before it and hits something that is so far `out` and so high `up`, those that hunt for giants `far`. muzzle: the ground before a great
   * gun in the yard that nobody stands on. sector: rad that share one way there. tanks: so far apart places are kept for them, which count `reserved` nearer to a tank than any other. Every so many steps (`every`) each looks whether it can walk straight to its place, a look every `step`; `near` the end of the way it does so anyhow.
   */
  stands: {
    front: 2455, span: 0.63, hole: { within: 0.28, front: 2262 }, ways: [0],
    deep: 6, rank: 48, apart: 48, room: 5, lane: 110, sector: 0.21, rows: { tank: [1, 2, 3, 0, 4, 5], walker: [1, 0, 2, 3, 4, 5], launcher: [1, 2, 0, 3, 4, 5], trooper: [0, 2, 1, 3, 4, 5] },
    looks: { near: { out: 400, up: 15 }, far: { out: 2500, up: 150 } }, muzzle: { ahead: 700, beside: 110 }, tanks: 170, reserved: 1e4, every: 12, step: 12, near: 70,
  },
  /**
   * There is one line, the hole in the wall, and nothing behind it but the town and the city: nobody falls back from it, and every gun fires until it is destroyed. How it stands is for the game alone to know (sim/director/line.ts), and the
   * worse it stands the farther the story of the night goes, in three `steps`, one after the other: `song` (Echo sings, if Echo is there; once that is over the line counts as lost), `stand` (the radio says that there is nowhere to go) and `fleet` (it is called; ARMADA.lead + arrive until it is there).
   * Each comes when the row `ring` of RINGS gives way: giants that weigh `giants` stand `through` inside it (one of the largest counts for two), or less than the share `left` of its guns stands (a great one counts for `great` small ones). Never before `from` s and at the latest
   * after `latest` s, of the flood for the first and since the one before (its song too) for the others, so that the night goes on for somebody who holds everything. With the last mech of the reserve gone it comes after `spent` s, however the line stands.
   * host: `at` s after `stand` the whole horizon fills with these.
   */
  line: {
    giants: 2, left: 0.4, great: 4,
    steps: {
      song: { ring: 0, through: 300, from: 40, latest: 240, spent: 0 },
      stand: { ring: 1, through: 0, from: 25, latest: 120, spent: 0 },
      fleet: { ring: 2, through: 0, from: 40, latest: 100, spent: 30 },
    },
    host: { at: 24, giants: [{ enemy: 'colossus', count: 18 }, { enemy: 'massif', count: 6 }] },
  },
  reserve: 3, // from the flood on a pilot who falls always gets another mech (world.lifeline), so many of them out of the ship's last ones
  /**
   * After the great assault (GIANT.when) they go on coming until the fleet is there, and then as its stage says. walk: these set off again and again, `every` s from `from` s of the flood on, `count` of them [before, once the line is lost], never so
   * that more than `atOnce` giants are about; pack: with every one of the first of them those who are not many otherwise (as in `send`), `more` each time.
   */
  press: {
    atOnce: 9, walk: [{ enemy: 'colossus', from: 30, every: 15, count: [1, 2] }, { enemy: 'massif', from: 135, every: 55, count: [1, 1] }],
    pack: { n: 24, more: 6, over: 8, r: 6200, arc: [-0.7, 0.7], mix: { charger: 5, beetle: 4, spitter: 3, leaper: 6, bomber: 5, reaver: 0.6 } },
  },
} satisfies Tuning;

/**
 * What the fleet does: two more ships like the player's, and the ark with its planes and its great gun (sim/fleet.ts; how they look: FLEET, config/fleet/fleet.ts, and ARK). It comes, hangs
 * there and saves the player: planes and rail guns begin as it comes. Shells and the ark wait for the beacon, which is thrown once. All of it goes on as long as anybody is there. s, units.
 */
export const ARMADA = {
  ships: 2,
  lead: 6, arrive: 5, // from the call until the ark jumps in, and from there until all ships are there and ask for the beacon
  ask: { every: 18 }, // until the beacon is thrown they ask for it again and again
  reserve: 3, // mechs it brings along
  /** Once they are there each of the two ships drops `each` squads as the player calls them, upgraded to `level`, one every `every` s, `at` these places around the player [east, north]. They stay with the player instead of going to the line. */
  squads: { each: 2, level: 3, every: 0.9, at: [[340, 60], [-340, 60], [170, 330], [-170, 330]] },
  /**
   * Who strikes where: so far north of the player, who moves about, the planes near them (`planes`, [near, far edge]) and one now and then small and far off (`beyond`). The shells go where the enemy is (`focus`), and the lanes of the planes keep out of there. town: the line the bands are measured from stays so far north of its middle; forth: and how far it goes from there with a player who goes ahead; follow: how fast that goes with the player.
   */
  bands: { planes: [300, 2700], beyond: [6600, 7800], town: 640, forth: 800, follow: 90 },
  /**
   * The first strike, twice, one right after the other (`passes`): `n` planes, `apart`, the first leave the ark `leaves` s after it came, and from `first` s on each lays `each` bombs over `length`, from `from` ahead of the player on, wherever they have been driven back to; a giant that stands where a bomb would fall gets it. They fly in a V: from the leader in the middle on each is `back` behind the one before it. The bombs lie scattered along the way (share of the room each has) and to the
   * side (units). lead: how long before that they are on their way in; stray: how far their middle goes with the player off the middle of the field.
   */
  wing: {
    n: 13, apart: 480, back: 260, each: 10, length: 2700, speed: 2200, lead: 8, leaves: 0.2,
    passes: [{ first: 8.5, from: 400 }, { first: 12, from: 520 }], scatter: [0.9, 170], stray: 400
  },
  /** Then `n` at a time, `apart` and `back` as in the wing, the next after `every` s, each down a lane `lean` rad at most off straight across, over the thickest crowd (within `crowd`) it finds in `looks`, or, `hunts` of them, over a giant in the band, with all their bombs on so much of the way around it (`stick`). slip: how far the middle of a lane keeps from the edges of the band. */
  pass: {
    n: 3, apart: 240, back: 220, seeks: true, first: 9, every: [1.7, 2.4], length: 4800, speed: 2700, lead: 4.2,
    each: 14, scatter: [0.6, 60], lean: 0.08, hunts: 0.65, stick: 1500, slip: 250, looks: 12, crowd: 260
  },
  beyond: [6, 10], // s between two such flights beyond the shells
  bomb: { damage: 5000, ap: 8, blast: 700, apBlast: 7, splash: 230, knock: 420 }, // damage: to what it lands on, blast: around that, as for the shells
  /** The guns of the two ships from `first` s after the beacon on: waves that roll over a field (`focus`), one right after the other, each for `roll` s, a shell for every square `apart` wide, on the giant that walks there if there is one; ragged: share of that by which one may come out of turn. */
  shells: { first: 4, roll: 6.5, ragged: 0.35, apart: 340, damage: 11250, ap: 8, blast: 1125, apBlast: 6, splash: 230, fall: { full: 0.6, edge: 0.38 }, friendlyFrac: 0.03 },
  /**
   * That field, `wide` and `deep`: the first wave falls where most of the enemy stand, and with each wave it moves on toward where most of them are by then, `step` at most, but only for a crowd `stays` × as heavy as the one it lies on. weighs: for how many small ones a giant
   * counts; those within `near` of the player count in full, down to `least` of that `far` from them. cell: how finely it looks, `reach`: how far from the player.
   */
  focus: { wide: 3400, deep: 2000, step: 1200, stays: 1.25, weighs: { colossus: 60, massif: 200 }, near: 2500, far: 7000, least: 0.35, cell: 250, reach: 7800 },
  /** Their rail guns are the one the player calls (STRIKES.railgun): as many shots, `might` × as hard. The first of them `first` s after the ark, ship after ship, then again `every` s, the first ship at the greatest giant there is, the second at the greatest that one volley brings down. rush: as long as a giant stands within `near` of the player or of the middle of the town they fire so much faster, and at these alone, the nearest to the player first, each at another. */
  rail: { first: [3.6, 5.3], every: 7, reach: 4600, might: 1.25, rush: { every: 2, near: 2200 } }, // reach: how far beyond the border
  /**
   * The gun of the ark was made for asteroids: the first shot `first` s after the beacon, then one every `every` s, a beam that strikes `delay` s later, `far` [from, to] units from the player, kilometres beyond the horizon, one after
   * another at the `bearings` (rad off north, > 0 to the east, give or take `stray`), within reach of its barrel (ARK.barrel) and so far apart that cloud stands beside cloud, with a fireball of radius `r`. Its front runs over the plain at `front` units/s, some 3 s to the player, and takes with it whoever is still more than `spares` ahead of the player: those on the horizon, nobody near; a giant there loses `giants` of its hull.
   */
  ark: { first: 10, every: 30, delay: 0.25, r: 18000, damage: 250000, far: [38000, 42000], bearings: [0, -0.5, 0.36, -0.25, 0.18], stray: 0.04, front: 13500, spares: 3800, giants: 0.6 },
  /** What is fired at the field keeps `clear` from the player measured as it is fired, a bomb `bombs`; the shells keep `allies` from every machine at their side and leave what is nearer to the rail guns, a bomb `over` only. None of it harms these. */
  keep: { clear: 360, allies: 240, bombs: 300, over: 60 },
} satisfies Tuning;
