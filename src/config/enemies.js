// The swarm '잿떼': feral self-replicating mining machines. Enemy types and swarm AI tuning.
// Shared keys: name, radius, height (3D size), hp, speed, damage (contact), mass, salvage (parts, added up over the night), color (emissive accent),
// body (hull colour), flying?, static?, flat? (nothing is pushed aside by it), guards? (goes for whoever comes near, never for a distant
// site), boss?, strides? (tall enough to step over cover: ignores obstacles and the flow field),
// turnRate? (rad/s; the body moves along its facing, so it can be flanked),
// facesTarget? (turret-like: the facing tracks the target at turnRate while the body moves freely),
// armor: level of its shell (config/armor.js), which every blast and field meets, and every shot that finds no softer part:
// plate? {arc, band: [lo, hi] (fraction of body height)}: the shell covers only this band within ±arc of the front, the rest is
// of level `soft`; unaimed shots have no height and meet the shell from anywhere in the arc,
// weak? {band, side 'front'|'back'|'any', mult, armor}: an aimed shot landing in the band, from that side (within
// ENEMY_AI.weakArc), meets this level instead, and the player's own crits for mult× damage.
// hull? [crown, rim]: only of large machines: how high it stands over its middle and over its edge (shares of `height`). What falls on one
// bursts up there and not on the ground under it (sim/hull.js); past the small ones a shell goes on to the ground.
// Every area attack is telegraphed for at least FAIRNESS.minTelegraph (addHazard enforces it).
//
// Scale (1 sim unit = 10 cm). The player mech is 5.2 m wide and ~6 m tall (radius 26, eye 44); a person is 1.8 m.
// Sizes are chosen for how they read from the cockpit: fodder reaches the mech's thigh, the bruisers its
// shoulder, the charger looks it in the eye and the colossus towers over the town. Radius = half the footprint.
//   type      what it is               real size (footprint × height)   radius  height
//   bomber    walking bomb             2.4 m × 1.6 m                       12      16
//   mite      fodder, by the hundred   2.6 m × 1.9 m                       13      19
//   leaper    pouncer                  3.0 m × 2.4 m                       15      24
//   flyer     diver, 3.2 m wings       3.2 m × 1.0 m (flies 5–11 m up)    16      10
//   spitter   spits from afar          3.8 m × 3.8 m                       19      38
//   beetle    armoured bruiser         4.8 m × 3.2 m                       24      32
//   charger   ram                      6.8 m × 5.4 m                       34      54
//   reaver    sniper on stilts         5.2 m × 14 m                        26     140
//   mortar    dug-in artillery         8.4 m × 6 m                         42      60
//   brood     walking hive             11 m × 8 m                          55      80
//   nest      hive mound               18 m × 11 m                         90     110
//   colossus  boss                     29 m × 37 m                        145     370
//   massif    walking mountain         44 m × 90 m                        220     900
// Fodder stays under 2.6 m so hordes still pour through 15 m streets six abreast. Only the mortar, brood, nest and
// colossus reach ENEMY_AI.bigRadius (tested directly, outside the spatial grid), and few of them are ever alive.
import { T, worded } from '../text/index.js';

const DEG = Math.PI / 180;

export const ENEMIES = worded({
  mite: {
    radius: 13, height: 19, hp: 12, armor: 0, speed: 155, damage: 8, mass: 0.5, salvage: 0.02,
    color: '#ff8a2a', body: '#38332f',
    weave: { amp: 0.45, freq: 3.2 }, // sideways skitter so a swarm reads as a swarm
    weak: { band: [0.5, 1], side: 'front', mult: 1.6, armor: 0 }, // the glowing sensor head
  },
  leaper: {
    radius: 15, height: 24, hp: 70, armor: 1, speed: 135, damage: 10, mass: 1.2, salvage: 0.12,
    color: '#ff5a3c', body: '#3b302c',
    stalkRange: 320, orbit: 3, cooldown: [2.5, 4.2], // circles at range (sideways weight) before pouncing
    windup: 0.5, air: 0.6, apex: 110, maxLeap: 380, lead: 0.35, // landing circle shows for windup + air
    splash: 78, leapDamage: 45, knock: 300, recover: 1.1, recoverSpeed: 0.15, // s it needs after landing, share of its speed meanwhile
    weak: { band: [0.45, 0.9], side: 'front', mult: 1.8, armor: 0 },
  },
  beetle: {
    radius: 24, height: 32, hp: 180, armor: 4, speed: 80, damage: 18, mass: 3, salvage: 0.18,
    color: '#ffb057', body: '#4a433d',
    turnRate: 1.5, plate: { arc: 105 * DEG, band: [0.25, 1.5] }, soft: 2, // the carapace turns gunfire from everywhere but behind: rockets, its feet or its back
    weak: { band: [0.3, 0.9], side: 'back', mult: 2.2, armor: 0 }, // soft abdomen behind the shell
  },
  spitter: {
    radius: 19, height: 38, hp: 60, armor: 1, speed: 92, damage: 0, mass: 1.4, salvage: 0.15,
    color: '#ff6f61', body: '#3d3438', facesTarget: true, turnRate: 4,
    range: 480, keep: 340, reload: 3.6, vary: [0.8, 1.2], holdSpeed: 0.2, // vary: × reload, by chance; holdSpeed: share of its speed between keep and range
    flight: 1.15, lead: 0.5, splash: 78, shotDamage: 55, fireAnim: 0.35,
    weak: { band: [0.55, 0.95], side: 'any', mult: 2, armor: 0 }, // the bloated acid sac on its back
    // lobs over buildings: some spitters hide behind cover that stands between them and their target
    // (vary: × every, by chance; within: such a spot lies inside this share of its range; giveUp: past this many ranges it comes out)
    cover: { chance: 0.6, every: 2.5, vary: [0.8, 1.2], search: 260, gap: 6, minHeight: 30, arrive: 14, within: 0.92, giveUp: 1.4 },
  },
  bomber: {
    radius: 12, height: 16, hp: 30, armor: 0, speed: 175, damage: 0, mass: 0.8, salvage: 0.06,
    color: '#ffe14a', body: '#3a2f22',
    fuseRange: 66, fuse: 1.0, // stops and glows; the blast circle shows for the whole fuse
    ap: 3, // of both blasts, to its own kind
    blast: { r: 105, damage: 90, enemyDamage: 140, knock: 420 },
    deathBlast: { r: 62, damage: 60, knock: 300 }, // shot before the fuse: pops, hurting only the swarm
    weak: { band: [0.3, 1], side: 'any', mult: 2, armor: 0 },
  },
  charger: {
    radius: 34, height: 54, hull: [0.98, 0.6], hp: 380, armor: 4, speed: 86, damage: 24, mass: 5, salvage: 0.5,
    color: '#ffd24a', body: '#463d33',
    turnRate: 2.4, triggerRange: 400, cooldown: [2, 4], windup: 0.95, dashSpeed: 640, dashTime: 0.62,
    dashDamage: 75, knock: 560, recover: 1.4, wallStun: 2.6, recoverSpeed: 0.2, // ramming a building leaves it dazed; share of its speed in either
    // a dash smashes through what its crush tier allows (OBSTACLE_RULES.crushTier); anything sturdier stops it dead
    crush: { while: 'dash' },
    plate: { arc: 80 * DEG, band: [-1, 2] }, soft: 3, // armoured all over, thickest ahead and down to the ground: a machine gun gets in at the heat sink only
    weak: { band: [0.25, 0.8], side: 'back', mult: 2.5, armor: 0 }, // glowing heat sink: dodge the charge, then shoot its back
  },
  flyer: {
    radius: 16, height: 10, hp: 16, armor: 0, speed: 210, damage: 10, mass: 0.3, salvage: 0.05,
    color: '#ff9e5e', body: '#2f2b2a', flying: true,
    altitude: [50, 110], bob: 1.6, swoop: { amp: 0.9, freq: 2.4 },
    diveRange: 230, cooldown: [1.5, 3], dive: 0.6, diveSpeed: 1.5, diveZ: 16, climb: 0.8, zRate: 5,
  },
  reaver: {
    radius: 26, height: 140, hull: [0.98, 0.8], hp: 460, armor: 3, speed: 72, damage: 0, mass: 6, salvage: 1.5,
    color: '#ff4040', body: '#3c3436',
    // strafeSpeed: share of its speed between the two ranges
    facesTarget: true, turnRate: 3, rangeMin: 380, rangeMax: 620, strafe: 1.5, strafeSpeed: 0.5, cooldown: [2.2, 3.4],
    aim: 0.6, // visible charge before every burst
    // bolts leave its head (muzzle × height) and descend onto the target over the flight
    burst: { count: 3, gap: 0.18, speed: 440, damage: 28, radius: 8, spread: 0.05, life: 2.2, muzzle: 0.85, knock: 120 },
    weak: { band: [0.78, 1], side: 'any', mult: 2.5, armor: 1 }, // the sensor head on its stilts: look up
  },
  mortar: {
    radius: 42, height: 60, hull: [0.78, 0.4], hp: 1000, armor: 4, speed: 0, damage: 0, mass: 999, salvage: 3,
    color: '#ff7a1f', body: '#433a33', static: true,
    facesTarget: true, turnRate: 1.2, range: [450, 1500], reload: 6.5, vary: [0.85, 1.15], shells: 3, scatter: 100, flight: 1.8, stagger: 0.25,
    splash: 88, shotDamage: 70, fireAnim: 0.5,
    weak: { band: [0.55, 1], side: 'back', mult: 2.2, armor: 1 }, // shell magazine behind the barrel: flank it
  },
  brood: {
    radius: 55, height: 80, hull: [0.93, 0.6], hp: 1100, armor: 3, speed: 38, damage: 25, mass: 12, salvage: 4,
    color: '#ff9b3d', body: '#4d4038', spawnEvery: 5, spawnCount: 4, spawnType: 'mite',
    weak: { band: [0.6, 0.95], side: 'any', mult: 1.6, armor: 1 }, // egg sacs along its back
  },
  nest: {
    radius: 90, height: 110, hull: [0.92, 0.1], hp: 3400, armor: 4, speed: 0, damage: 0, mass: 999, salvage: 10,
    color: '#ffa94d', body: '#3c332d', static: true, spawnEvery: 27, spawnCount: 28, sendsPacks: true, // its brood sets off together
    spawnMix: { mite: 26, beetle: 1, spitter: 1, leaper: 1 },
    weak: { band: [0.5, 1], side: 'any', mult: 1, armor: 1 }, // the vents and the furnace in its crater
  },
  // what the swarm grows around its nests (GARRISON): guns that keep the approach under fire, and embers buried in it
  thorn: {
    radius: 26, height: 78, hull: [0.9, 0.1], hp: 420, armor: 4, speed: 0, damage: 0, mass: 999, salvage: 1.5,
    color: '#ff4f8a', body: '#3d3038', static: true, guards: true,
    facesTarget: true, turnRate: 1.7, rangeMax: 680, cooldown: [1.6, 2.6],
    aim: 0.8, // the bulb swells and lights up before every burst
    burst: { count: 7, gap: 0.09, speed: 560, damage: 13, radius: 7, spread: 0.035, life: 1.5, muzzle: 0.86, knock: 60 },
    weak: { band: [0.64, 1], side: 'any', mult: 1.5, armor: 1 }, // the bulb on its stalk
  },
  // it burns for a screen that shuts something off (the core of a large base, a gate of the swarm's walls); with the last one the screen goes
  furnace: {
    radius: 36, height: 150, hull: [1, 0.7], hp: 2000, armor: 4, speed: 0, damage: 0, mass: 999, salvage: 2,
    color: '#ff8b3a', body: '#3a302b', static: true, guards: true,
    weak: { band: [0.22, 0.66], side: 'any', mult: 1.2, armor: 1 }, // the glowing mouths all around its belly, under the chimney
  },
  mine: {
    radius: 12, height: 8, hp: 14, armor: 0, speed: 0, damage: 0, mass: 999, salvage: 0.1,
    color: '#ff4f8a', body: '#33282d', static: true, guards: true, flat: true,
    fuseRange: 40, clears: 12, fuse: 0.8, // feet this near set it off, unless they pass higher than `clears`; the blast circle shows for the whole fuse
    ap: 3,
    blast: { r: 120, damage: 60, enemyDamage: 160, knock: 460 },
    deathBlast: { r: 100, damage: 60, knock: 300 }, // shot or bombed: goes off among the swarm, and sets off the next one
  },
  colossus: {
    radius: 145, height: 370, hull: [0.82, 0.57], hp: 26000, armor: 5, speed: 46, damage: 35, mass: 999, salvage: 40,
    color: '#ffcf70', body: '#544a40', boss: true, strides: true, turnRate: 0.9,
    slam: { range: 310, radius: 315, windup: 1.5, damage: 120, cooldown: 6 },
    beam: { minRange: 300, range: 1100, width: 72, windup: 1.3, time: 1.4, dps: 140, cooldown: 9 },
    // back-mounted spore launchers: a staggered rain of circles around the target
    barrage: { range: 1200, cooldown: 12, cast: 0.8, count: 7, scatter: 300, delay: 1.1, stagger: 0.2, splash: 84, damage: 60 },
    summon: { cooldown: 10, cast: 0.9, count: 6, mix: { mite: 3, bomber: 1 } },
    enrage: { below: 0.5, cooldownMult: 0.7 }, // below half armour it attacks more often
    // it wades through the town: crushable things flatten under its feet, sturdier ones are ground down at `grind` hp/s
    crush: { grind: 900 },
    takes: { player: 0.6, strike: 0.75, wing: 0.3 }, // share of a blow that counts, by who deals it: no gun and no single strike brings it down at once
    rockets: 3, // × for a rocket's blast, whoever sends it, and the player's own burst inside the eye on top (as with the massif)
    weak: { band: [0.8, 0.93], side: 'any', mult: 2.2, armor: 1 }, // the burning eye under its crown
  },
  // 산괴: more than twice the height of the colossus, which walks at its side on the last night. A mine that got up and walked: seen on the horizon long before it is here, and nothing the player
  // carries counts for much against it (takes). When it comes, its strikes and how it falls apart: config/giant.js
  massif: {
    radius: 220, height: 900, hull: [0.94, 0.69], hp: 52000, armor: 5, speed: 48, damage: 0, mass: 9999, salvage: 60,
    color: '#ff9a4a', body: '#4a4540', boss: true, strides: true, turnRate: 0.35, lobFrom: 0.8, // its launchers sit at this share of its height
    slam: { range: 420, radius: 230, at: [205, 225], windup: 1.9, damage: 130, cooldown: 7.5, batter: 0.09 }, // at: where the reared foot comes down, ahead and to its left; batter: share of its hp a gate under it loses
    beam: { minRange: 420, range: 1700, width: 96, windup: 2, time: 1.8, dps: 150, cooldown: 13 },
    summon: { cooldown: 18, cast: 1.4, count: 26, mix: { mite: 12, bomber: 1, leaper: 1 } }, // a flank opens and a pack pours out
    enrage: { below: 0.35, cooldownMult: 0.75 },
    crush: { grind: 4000 },
    takes: { player: 0.35, ally: 0.35, wing: 0.35, sentry: 0.5 }, // share of a blow that counts, by who deals it: strikes are what brings it down
    rockets: 4, // × on top of that for a rocket, whoever sends it: the one thing everybody carries that it feels; the player's own into the weak band counts once more, × its mult
    weak: { band: [0.4, 0.64], side: 'any', mult: 2.5, armor: 2 }, // the furnaces glowing through its belly: even a gatling gets in there, a rocket bursts inside
  },
}, () => T.enemies);

export const ENEMY_AI = {
  separation: 0.72, // share of an overlap that goes in one step
  gridCell: 64,
  crowdCell: 40, // cells the crowd is pushed apart in: machines up to half as wide in radius go by cell, larger ones one by one
  bigRadius: 40, // enemies at least this large skip the grid and are tested directly (keep at most a handful alive)
  maxAlive: 2000, // performance budget (docs/ARCHITECTURE.md "Performance")
  maxSpitInAir: 4, // fairness: cap simultaneous spitter globs
  maxShellsInAir: 9, // fairness: cap simultaneous mortar shells
  firstAttack: [1, 3], // s before a machine that has just appeared may attack
  bossFirst: { slam: 3, beam: 6, barrage: 9, summon: 8 }, // the same for each attack of a boss
  bossGap: { beam: 3, barrage: 6 }, // s between two of these from different bosses: several at once leave a way out
  reachSpeed: 0.2, // share of its speed a runner keeps while it touches its target
  minSpawnDist: 620, // a lone machine turns up at least this far from the player, and at most `spawnBand` farther
  spawnBand: 260,
  underFoot: 520, // a crowd's machines never climb out closer to the player than this, wherever its middle is
  nearSpawn: [420, 560], // ring for mission events with at: 'near' (ambushes)
  knockDecay: 7,
  slowRecover: 2,
  steerRate: 6, // velocity smoothing toward the wanted heading
  bounds: 200, // how far outside the arena enemies may wander (the grid is offset by this)
  retarget: [1.5, 3], // s between target choices
  allyAggro: 320, // allies closer than this (and closer than the player) may draw enemies
  allyBias: 0.6,
  siteBias: 0.45, // chance to go for a defended structure
  siteNear: 420, // from here it goes straight at a site behind walls
  truckBias: 0.55, // cumulative with siteBias: chance to go for the nearest driving truck
  allyRadius: 6, // fallback when a target has no radius
  playerHitScale: 0.7, // area attacks and bolts use a slightly smaller player circle: near misses stay misses
  siteFrac: 0.6, // area damage share dealt to structures and trucks
  contactReach: 4,
  contactRate: 1, // s between contact hits on allies and structures
  contactKnock: 120,
  contactZ: 26, // fliers only touch when dived below this (over the player's feet)
  climbReach: 44, // machines at an obstacle the player stands on get this much further up to it
  areaKnock: 260,
  beamTick: 0.2,
  cancelDelay: 1, // s before an enemy whose attack was cancelled by a stun may try again
  pulseAnim: 0.5, // spawn / summon animation state length
  decalScale: 0.5,
  boltImpact: 12,
  spawnRingGap: 14,
  // height (z) a descending bolt aims at: the mech's chest, the pilot, a fraction of an ally's height, a structure
  aimZ: { mech: 40, pilot: 10, allyFrac: 0.6, site: 25 },
  crushReach: 6, // a crusher's feet reach this far past its body
  hatch: 0.5, // s what a seed pod held takes to climb out
  // landed area attacks also hit the map: obstacle damage per point of attack damage, by attack source
  wreck: { slam: 8, barrage: 2, shell: 1.5, leap: 0.5, spore: 1, trail: 2, resin: 1, husk: 1 },
  weakArc: 75 * DEG, // a 'front'/'back' weak point counts within this angle of the body's facing (or its back)
  // packs march in step at `speed` until they are `close` to their target, then every machine runs its own race
  march: { speed: 135, close: 620 },
  // flanking packs come from behind the player's view in two halves (±behind rad off straight back, `dist` away) and
  // arc around: heading turned by angle × how far beyond `close` they still are
  // (a pack of `split` or more comes in halves, a smaller one from one side)
  flank: { split: 6, angle: 1.05, close: 220, far: 700, behind: 0.8, dist: [620, 820], spread: 70 },
  // burrowers: dust and a red ring at a spot `dist` from the player for `warn` s, then the pack climbs out around it
  // (ring `spread`) and needs `emerge` s to get going (no contact damage meanwhile)
  burrow: { warn: 1.4, emerge: 0.6, dist: [280, 420], spread: 46, radius: 70 },
};
