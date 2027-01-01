// Sound tuning: mix, spatial model, acoustic spaces, voices, ducking, per-domain levels and the adaptive score.
// Sound-design recipes (frequencies, decays of each generated sample) live next to their code in src/audio/.

/** A furnace that bursts. */
const IRON_FALLS = [['metalCrash', 0, 0.45, 0.8], ['crunchBig', 0, 0.35, 0.6], ['subThump', 0.02, 0.4, 0.7]] as const;

const LARGE_NEST = { sample: 'nestThrob', level: 0.8, range: 'large', prio: 3, er: 0.5, fade: 1, max: 1 } as const;

import { ARMADA } from '../missions/finale.ts';

export const SOUND = {
  // default fader levels (settings keys). weapons: the mech's own guns and rockets, their reload and what they blow up; strikes: all that is
  // called in, from the throw to the last echo; sfx: every other effect
  volume: { master: 0.8, music: 0.5, weapons: 0.85, strikes: 0.85, sfx: 0.85, ambience: 0.7 },
  // what a volume of the settings lets hear at its new level: a shot of this gun, a shell of this strike so far away (units) and with this radius
  trial: { gun: 'autocannon', strike: 'barrage', away: 500, radius: 125 },
  mix: {
    // note: Web Audio compressors add their own makeup gain (about 0.6 × the full-scale reduction); makeup cancels it
    glue: { threshold: -16, knee: 10, ratio: 2, attack: 0.012, release: 0.25 },
    makeup: 0.6,
    limiter: { threshold: -2, knee: 0, ratio: 20, attack: 0.0015, release: 0.12 },
    ceiling: 0.97, // soft clip never exceeds this
    ui: 0.9, // UI bus trim relative to the sfx fader
    musicVerb: 0.22, // music send into the place's reverb
    envFade: 1.6, // s cross-fade between acoustic spaces
    cabCut: 3800, // Hz: the mech cockpit muffles outside ambience
    cabGain: 0.72,
    hold: { out: 0.05, back: 0.15 }, // a paused game: time constants (s) of the world going silent and coming back
  },
  voices: {
    max: 48, // simultaneous voices (one-shots and positional loops), lowest score stolen first
    loudWeight: 4, // score = prio + loudness at the listener × this
    minGain: 0.004, // voices quieter than this at the listener never start
    stealFade: 0.025, // s fade on a stolen voice
    clearFade: 0.5, // s fade of what still sounds when its world is left
    trackFrom: 2.5, // s: a placed sound longer than this stays where it is in the world while the player turns and moves
    leadIn: 0.004, // s scheduling margin
  },
  vary: { rate: 0.035, gain: 0.12, filter: 0.12 }, // per-play random jitter (fraction)
  // hearing distance by loudness class (sim units, 10 per metre)
  ranges: { tiny: 650, small: 1300, medium: 2400, large: 4200, huge: 7500, sky: 12000 },
  space: {
    panWidth: 0.92,
    near: 40, // units: closer than this pans toward the centre
    refFrac: 0.05, // inverse-distance reference = range × this
    fadeFrom: 0.62, // fraction of range where the last fade to silence begins
    air: { full: 20000, len: 1100, floor: 220 }, // lowpass (Hz) = full · e^(−d/len), never below floor
    rear: 0.55, // cutoff multiplier for sounds right behind
    occlusion: { cut: 1000, gain: 0.5, wet: 1.8, minDist: 70 },
    wet: { near: 0.25, far: 1.15, half: 650, flat: 0.35 }, // reverb send: near/far share, half distance, the listener's own sounds
    erRange: 2600, // reflections fade out for sources farther than this
    speed: 3430, // sim units/s (343 m/s)
    lagFrom: 260, // no propagation delay closer than this
    maxLag: 0.9, // s cap for ordinary sounds (far shells pass a larger lagMax)
    retrack: 0.05, // s between re-spatializing long or moving voices
  },
  reflections: { taps: 6, closeBoost: 1.6, closeDelay: 0.7 },
  // acoustic spaces: reverb IR, reverb level, reflection level, reflection taps [delay s, gain], reflection lowpass
  envs: {
    open: { ir: 'irOpen', wet: 0.3, er: 0.12, erCut: 1800, taps: [[0.38, 0.2], [0.71, 0.14], [1.12, 0.09], [0.52, 0.11], [0.9, 0.07], [1.45, 0.05]] },
    forest: { ir: 'irForest', wet: 0.34, er: 0.3, erCut: 5000, taps: [[0.018, 0.3], [0.031, 0.24], [0.047, 0.2], [0.066, 0.16], [0.09, 0.12], [0.12, 0.08]] },
    town: { ir: 'irTown', wet: 0.36, er: 0.5, erCut: 4500, taps: [[0.034, 0.5], [0.052, 0.4], [0.078, 0.32], [0.118, 0.24], [0.172, 0.16], [0.26, 0.1]] },
    city: { ir: 'irCity', wet: 0.44, er: 0.68, erCut: 4200, taps: [[0.041, 0.55], [0.069, 0.46], [0.104, 0.38], [0.157, 0.3], [0.236, 0.22], [0.35, 0.15]] },
    hall: { ir: 'irHall', wet: 0.5, er: 0.55, erCut: 3200, taps: [[0.048, 0.45], [0.093, 0.38], [0.141, 0.3], [0.208, 0.24], [0.31, 0.18], [0.45, 0.12]] },
    frost: { ir: 'irFrost', wet: 0.36, er: 0.2, erCut: 6500, taps: [[0.22, 0.24], [0.43, 0.18], [0.77, 0.12], [0.31, 0.14], [0.6, 0.1], [1.0, 0.06]] },
  },
  // how the listener's surroundings are read (space.ts)
  acoustics: {
    every: 0.35, // s between classifications
    cell: 100, margin: 200, radius: 380, // grid cell, padding, sampling radius around the listener
    tall: 120, // height that counts as one full storey of mass
    denseFrac: 0.35, // built mass share of the circle that reads as fully dense
    townFrom: 0.22, cityFrom: 0.62, hallFrom: 0.15, // density thresholds
    forestTrees: 14, forestFrom: 0.45,
    waterRadius: 380,
    occlusionCache: 0.25, occlusionCell: 40,
  },
  // gunRelease: s for gunfire to come back after E.dip
  duck: { hold: 0.12, attack: 0.012, release: 0.55, ambience: 0.8, big: 0.38, huge: 0.22, rail: 0.25, boss: 0.25, gunRelease: 0.16, hush: { out: 0.15, back: 0.7 } },
  // deaf: after the greatest blow of all everything is below `cut` Hz for `hold` s and opens up again over `back` s; ring: [Hz, gain] of two tones close together, so that they breathe, s until they are there and until nothing is left of them (a third of that for the ear)
  muffle: {
    dur: 1.6, minCut: 650, ring: 3900, ringGain: 0.022, ringFrom: 0.45, reduced: 0.35,
    deaf: { cut: 380, hold: 1.4, back: 3, ring: { tones: [[3560, 0.27], [3561.1, 0.095]], attack: 0.7, falls: 12 } },
  },
  // minimum gap (s) between two plays of the same event type (`explosion:source`: of that source, apart from the other explosions)
  throttle: {
    roofHit: 0.3,
    enemyShot: 0.05, hit: 0.03, footstep: 0.08,
    domeHit: 0.07, shieldWear: 0.07, telegraph: 0.06, allyHit: 0.12, allySpawn: 0.6, allyDown: 0.2, allyReload: 0.3, spawn: 0.18, strafe: 0.025,
    structureHit: 0.25, explosion: 0.02,
    impact: 0.04, ui: 0.03, hover: 0.05, charge: 0.12, leap: 0.1, obstacleHit: 0.035, shove: 0.07, nestStirs: 0.3, nestPours: 0.3, 'shove:blocked': 0.15, chainBlast: 0.05, summon: 0.3,
    'explosion:mine': 0.08, 'explosion:autocannon': 0.05, 'explosion:stomp': 0.1, 'explosion:fleet': 0.06, 'explosion:fleetBomb': 0.1,
    'hit:crit': 0.02, 'hit:bounce': 0.05, 'hit:part': 0.03, 'hit:ground': 0.05, 'hit:wall': 0.04, 'hit:other': 0.09, allyCallout: 0.4, picksOffer: 0.5,
  },
  // events throttled per sub-kind: the first truthy flag names the key (`hit:crit`...)
  throttleBy: { hit: ['crit', 'bounce', 'part', 'ground', 'wall'], shove: ['blocked'] },
  idleAfter: 0.8, // s without update() before world loops and ambience fade (menus)
  idleCheck: 500, // ms between looks for that
  // render workers: at most `max`, leaving cores for the page; ms their source URL stays valid, and a silent one is waited for
  workers: { max: 4, spareCores: 2, urlLife: 10000, patience: 8000 },
  // rendering in the page where there is no worker: ms per slice, stopping `reserve` before the end of the browser's idle time;
  // ms after which a slice runs without idle time, and between slices of a browser that does not report it
  slices: { budget: 8, reserve: 3, timeout: 250, every: 16 },
  // rendered first in the background warm-up (menus, then the sounds of the first seconds of a night)
  warmFirst: ['whiteNoise', 'pinkNoise', 'brownNoise', 'uiClick', 'uiHover', 'uiChoice', 'bell', 'pluck', 'string', 'irOpen',
    'cannonRound', 'subThump', 'cannonRoar', 'cannonTail', 'spinLoop', 'spinDown', 'casing', 'mechStep', 'stepAsh', 'stepEarth', 'stepHard', 'servoLoop',
    'reactorHum', 'arcBuzz', 'skitterBed', 'windBed', 'hitTick', 'chitinHit', 'critTick', 'critCrack', 'impactDirt', 'impactHard', 'trooperShot', 'gunFar',
    'gunTail', 'walkerShot', 'servoStep', 'radioSquelch', 'radioChirp'],

  weapons: {
    prio: 6, rocketPan: 0.35, ricochetChance: 0.35, wallHit: 0.35, hitTick: 0.18, hit: 0.3,
    tickGap: 0.075, // s: least time between two hit confirms, or a held trigger would make them a buzz of their own
    // the mech's gatling (cannon.ts)
    cannon: {
      hold: 0.12, rest: 2.6, fade: 0.3, // s without a round: until the trigger counts as released, until the voices are given back, their fade
      cut: 6500, er: 0.28, wet: 0.45, // Hz lowpass that keeps minutes of fire easy on the ear; reflections and reverb
      round: 0.46, vary: 0.06, gainVary: 0.22, pan: 0.13,
      settle: { to: 0.74, time: 0.5 }, // the first rounds hit hardest, then the burst settles to this share within `time` s
      // spacing: rounds keep at least `squeeze` of their usual gap, land up to `jitter` of it late, and are dropped once `backlog` s
      // behind; `follow`: how fast the usual gap is learnt
      squeeze: 0.97, jitter: 0.16, backlog: 0.09, follow: 0.05,
      sub: { gain: 0.2, every: [4, 9], rate: [0.72, 1.15], dur: 0.2 }, // a deeper blow every few rounds
      casing: { gain: 0.05, every: [5, 12], delay: [0.3, 0.55], pan: 4 },
      roar: { gain: 0.085, rise: 0.09, fall: 0.05 },
      spin: { gain: 0.045, down: 0.075, rise: 0.12, fall: 0.06, top: 1.3 },
      tail: { gain: 0.42, full: 1, least: 0.35 }, // full weight after `full` s of fire
      hot: { cut: 12000, rate: 1.06, gain: 1.08, spark: 0.13 }, // overcharged
    },
    // its other main guns (mainguns.ts): score of a shot [[sample, after s, gain, rate], ...] and of a reload [[sample, share of it, gain, rate], ...]
    // (open and home as the barrel is seen to move: VISUALS.viewModel.reload), lowpass Hz, reflections, reverb, spark of an overcharged shot
    guns: {
      scatter: {
        score: [['scatterBoom', 0, 0.5, 0.93], ['subThump', 0, 0.2, 0.68], ['cannonTail', 0.03, 0.091, 0.85]],
        reload: [['cannonTail', 0, 0.4, 0.75], ['breechOpen', 0.16, 0.5, 1.12], ['casing', 0.34, 0.16, 0.7], ['casing', 0.46, 0.14, 0.78], ['casing', 0.58, 0.16, 0.66],
          ['breechHome', 0.84, 0.62, 1.1]],
        cut: 9000, er: 0.8, wet: 1, spark: 0.2,
      },
      piercing: {
        // sharp where the autocannon is heavy: what it has is above 1 kHz, and its two shots stand apart
        score: [['pierceCut', 0, 1.25, 1], ['subThump', 0.003, 0.3, 0.8], ['cannonTail', 0.03, 0.14, 0.9]],
        reload: [['cannonTail', 0, 0.4, 0.9], ['pierceRing', 0, 0.3, 0.7], ['breechOpen', 0.16, 0.36, 1.1], ['pierceCharge', 0.2, 0.24, 0.8], ['breechHome', 0.84, 0.55, 1.05]],
        cut: 9500, er: 0.7, wet: 0.9, spark: 0.16,
      },
      autocannon: {
        // each a blow with its weight below 250 Hz, hardly gone when the next one comes 0.3 s later; its four cases fall, four shells go in
        score: [['heavyCrack', 0, 0.5, 0.8], ['autoBoom', 0, 1.5, 1], ['subThump', 0.004, 0.5, 0.62], ['cannonTail', 0.04, 0.16, 0.7]],
        reload: [['cannonTail', 0, 0.5, 0.72], ['breechOpen', 0.15, 0.5, 0.9], ['casing', 0.24, 0.14, 0.5], ['casing', 0.29, 0.12, 0.56], ['casing', 0.34, 0.13, 0.48], ['casing', 0.39, 0.12, 0.53],
          ['pumpClack', 0.45, 0.2, 0.72], ['pumpClack', 0.54, 0.2, 0.76], ['pumpClack', 0.63, 0.2, 0.73], ['pumpClack', 0.72, 0.22, 0.77], ['breechHome', 0.84, 0.66, 0.82]],
        cut: 6600, er: 0.7, wet: 0.9, spark: 0.18,
      },
    },
    pilot: { crack: 0.26, body: 0.14, sub: 0.1 },
    rocket: { ignite: 0.3, whoosh: 0.32 },
    crit: { tick: 0.24, crack: 0.42, kill: 0.45, gap: 0.07 }, // weak-point layers on top of the normal hit
    part: { tick: 0.75, tickRate: 0.68, body: 0.7 }, // half through the armour: duller
    bounce: { tick: 0.5, tickRate: 0.45, ring: 0.3, others: 0.1, rate: 1.15 }, // off it: a dead tick in the helmet, a ricochet out there
    // aimed rounds into the ground: surface -> [sample, rate]; the pilot's sidearm is smaller and higher
    ground: {
      gain: 0.3, sub: 0.05, pilot: 0.55, pilotRate: 1.3,
      surfaces: {
        dirt: ['impactDirt', 1], grass: ['impactDirt', 1.08], field: ['impactDirt', 0.95], ash: ['impactDirt', 1.2], mud: ['stepWet', 1.6],
        sand: ['chipSand', 1], asphalt: ['impactHard', 1], concrete: ['impactHard', 1.1], gravel: ['impactHard', 0.85], rock: ['chipStone', 0.9],
        snow: ['impactSnow', 1], ice: ['chipIce', 1], shallow: ['impactWater', 1.2], water: ['impactWater', 1], bridge: ['chipMetal', 1.2],
      },
    },
  },
  // gatling turrets (turret.ts): one voice each, for the nearest `max` that spin
  turret: {
    rate: 45, pace: [0.8, 1.1], // rounds/s of the generated burst; how far a turret of another rate bends it
    range: 'large', prio: 3, max: 4, ease: 0.4, er: 0.8, wet: 1, // n turrets sound at n^-ease of their level each
    hold: 0.1, still: 0.03, attack: 0.012, release: 0.035, fade: 0.4, // s without a round until the burst ends; spin that counts as none
    gain: 0.5, slow: 0.78, // pitch of the burst at the start of the spin-up
    far: { from: 200, full: 1300, gain: 2.4 }, // units: the close burst gives way to the distant one
    whine: 0.12, whineLow: 0.3, tail: 0.5, tailRate: 0.9,
  },
  // the supply station (station.ts)
  // dome: the one over it: how loud it goes up, is hit (the lightest hit, one of `full` hp) and bursts
  station: { dome: { up: 0.4, hit: [0.12, 0.45], full: 400, down: 0.6 }, hum: 0.3, busyRate: 1.12, busyTime: 0.4, fadeIn: 1.2, fadeOut: 0.8, powerUp: 0.34, powerDown: 0.4, turretDown: 0.3, turretRate: 1.3,
    wake: {
      main: [['frameClank', 0, 0.9, 0.7], ['powerUp', 0.15, 0.6, 0.62]],
      gun: [['frameClank', 0, 0.45, 1.25], ['powerUp', 0.05, 0.34, 1.2]],
      machine: [['hydraulic', 0, 0.5, 0.9], ['powerUp', 0.05, 0.26, 0.85]]
    } },
  // the flying escorts (escorts.ts): rate of the rotors up by `rise` at `fast` units/s, each `apart` from the next
  escorts: { level: 0.17, fade: 0.5, fast: 900, rise: 0.35, apart: 0.06, ease: 0.15 },
  // the trains of the station (railway.ts): from: how far down the line the first horn is; full: speed at which they are loudest, pace: pitch of the wheels standing and then, brakeAt: speed at
  // which the brakes bite
  railway: { horn: 0.55, from: 900, roll: 0.75, full: 500, pace: [0.45, 1.7], brake: 0.3, brakeAt: 170 },
  // the calls out of the canyon under the ash (signals.ts): gain of the wave they come in on, from afar and close by, `first`: in the ship's own channel; the hiss that grows toward the
  // house they come from, from `reach` on, by the power `bend`; cut: how it breaks off as who calls is found; a scute that cracks off as a score
  signals: {
    wave: [0.1, 0.5], first: 0.4, cut: 0.6, hiss: { level: 0.34, reach: 4200, bend: 2.2 },
    scute: [['scuteCrack', 0, 1], ['crunchBig', 0.04, 0.5, 0.8]],
  },
  // the settlement of the first night (evacuation.ts): engines of the `most` nearest buses, their revs
  // standing and at `full` speed; brakes: air let go as one leaves
  evacuation: { most: 3, engine: 0.45, revs: [0.72, 1.15], full: 170, brakes: 0.6 },
  // the building sites of the power complex (works.ts), the work itself heard only while it is still (SOUND.still); step: [sample, s after, gain, rate] as something is finished
  works: { hear: 900, hammer: { every: 0.9, level: 0.24 }, weld: { most: 2, level: 0.34 }, dozer: { engine: 0.6, rate: 0.62, tracks: 0.4, beep: 0.22, beepEvery: 1.05 }, siren: 0.7,
    step: [['frameClank', 0, 0.8, 0.6], ['hydraulic', 0.2, 0.5, 0.8], ['hammerSteel', 0.75, 0.4, 0.8], ['hammerSteel', 1.1, 0.34, 0.86]] },
  /**
   * Echo's song on the last night (song.ts). file: the recording, a path from the root of the project that the build packs in (build.mjs); all of it is sung (LULLABY.song), its first
   * `rise` s coming up and the last `fade` s fading. lean: how far to the side it comes from; band: Hz that the speaker leaves of it; echo: `after` s, `again` of it comes back each time, `cut` Hz, heard for `tail` s. left: the share
   * of the battle that is still heard at the first note and at the last, in so many `steps`; the score is silent meanwhile. back: s (time constant) until they return.
   */
  song: {
    file: 'src/audio/files/echo-song.mp3', rise: 0.4, fade: 0.7, gain: 1.7, lean: 0.4, band: [120, 8000],
    echo: { after: 0.68, again: 0.3, cut: 1700 }, tail: 4, left: [0.065, 0.26], steps: 24, back: 1.2
  },
  // the thunder after the far flashes of a storm (thunder.ts): how far away and how many s late the nearest and the farthest, their pitch from the farthest to the nearest
  thunder: { dist: [3000, 5500], late: [5, 9], len: 12, gain: 3, rate: [0.65, 0.9], prio: 0.3, wet: 1.4 },
  siren: { level: 0.2, broken: 14, strike: 9 }, // of the station (siren.ts): s that it goes on
  /**
   * The air-raid sirens of Reedwater (raid.ts). mass, breach: [sample, s], when the swarm comes as a mass and when the wall gives way for the first time; height: of their masts. from: where one
   * hears them: the two sirens, then what the hills give back of either: at: [rad off the north, distance from the middle of the walls], after: s later than the first, rate: how fast it runs, cut: Hz.
   */
  raid: {
    mass: ['raidWave', 20.5], breach: ['raidShort', 9.5], gain: 0.55, range: 12000, prio: 8, height: 60,
    from: [
      { at: [0.37, 1440], after: 0, rate: 1, level: 1 }, { at: [-0.62, 1700], after: 1.1, rate: 0.991, level: 0.8 },
      { at: [1.15, 4600], after: 2.3, rate: 1, level: 0.5, cut: 900 }, { at: [-1.25, 5200], after: 3.7, rate: 0.991, level: 0.4, cut: 650 },
    ],
  },
  // carriers (carriers.ts): their engines, the thunder under them, and [sample, gain, rate, s after] as they set down what they bring; waits: share of it from one that hangs over
  // its place for the player; fetches: from each of those that fetch machines, as there may be four; ramp: as one opens or shuts
  carrier: {
    engine: 0.8, rate: 0.6, fade: 0.8, doppler: [0.85, 1.2], rumble: { sample: 'jetRoar', level: 0.5, rate: 0.38, cut: 420 }, waits: 0.5, fetches: 0.55,
    ramp: [['hydraulic', 0.5, 0.6, 0], ['ironSettle', 0.25, 0.9, 0.5], ['frameClank', 0.4, 0.7, 1.6]],
    down: [['subThump', 1, 0.5, 0], ['frameClank', 0.8, 0.5, 0.05], ['hydraulic', 0.6, 0.55, 0.3], ['dropshipRoar', 0.8, 0.8, 0.5]],
  },
  // the way home (lift.ts), [[sample, s after, gain, rate], ...]: the beacon's call from where the carrier waits, every so many s until the player is near; its cables come
  // down, take hold, and it lifts off with them
  lift: {
    call: { sample: 'notify', every: 5, gain: 0.5, rate: 0.62, second: 0.32, near: 260 },
    grab: [['hydraulic', 0, 0.45, 0.7], ['ironSettle', 0.14, 0.3, 0.9], ['frameClank', 0.62, 0.35, 0.9]],
    latch: [['podClang', 0, 0.7, 0.7], ['subThump', 0, 0.7, 0.8], ['frameClank', 0.04, 0.6, 0.75], ['hydraulic', 0.12, 0.5, 0.6]],
    away: [['dropshipRoar', 0, 0.55, 0.62], ['subThump', 0.05, 0.6, 0.6], ['ironSettle', 0.4, 0.5, 0.6]],
  },
  // allied machines (squad.ts, guns.ts): footsteps of the nearest few, guns (the rocket turret's too), hits, shutdowns, radio callouts
  squad: {
    hear: 700, maxSteps: 5, forgetAfter: 64,
    hit: [['plateHit', 0.26, 1.1]], // [sample, gain, rate]
    down: { gain: 0.4, rate: { trooper: 1.15, launcher: 1, walker: 0.75, tank: 0.55 } },
    hush: { level: 0.5, reach: 900, hold: 1.2 }, // allied guns' share left for `hold` s after an attack is announced within `reach` units of the player
    // stride: units per step at speed (cadence clamps steps/s); ground: share and rate of the surface's own sound; weight: share of the mech's tread
    steps: {
      trooper: { range: 'tiny', gain: 0.17, rate: 1.15, stride: 42, cadence: [2, 4.2], minSpeed: 12, ground: 0.8, groundRate: 1.8 },
      launcher: { range: 'tiny', gain: 0.2, rate: 0.95, stride: 50, cadence: [1.7, 3.2], minSpeed: 12, ground: 0.9, groundRate: 1.5 },
      walker: { range: 'small', gain: 0.24, rate: 0.6, stride: 84, cadence: [1, 1.9], minSpeed: 10, ground: 1, groundRate: 1.2, weight: 0.5, weightRate: 1.6 },
      tank: { range: 'small', gain: 0.3, rate: 0.45, stride: 40, cadence: [2, 3.2], minSpeed: 8, ground: 1.2, groundRate: 0.7, weight: 0.45, weightRate: 1.1 },
    },
    // every allied gun (guns.ts)
    fire: {
      prio: 2, er: 0.7, earshot: 0.95, // no shot from beyond this share of its range
      // guns of a kind within `join` units share a voice, at most `max` voices in all; its place drifts to each new shooter by `drift`;
      // `rest`: s of silence until the voice is given back
      groups: { join: 260, perKind: 2, max: 7, drift: 0.15, rest: 1.6, fade: 0.3 },
      gap: 0.034, jitter: 0.4, vary: 0.06, // least s between two shots of a group, share of it a shot may come late
      dip: { level: 0.5, hold: 0.35 }, // how far the small arms step back for a big gun, and for how many s
      far: { from: 250, full: 1100, gain: 1.3 }, // units: the close sample gives way to the distant one
      tail: { gap: 0.55, far: 0.6 }, // s: guns of a group share one tail per burst; louder against the shot from afar
      crowd: { window: 0.5, free: 0.7, ease: 0.42 }, // loudness of the last `window` s above `free` turns shots down by this power
      whoosh: { gap: 0.2, delay: 0.05, cut: [7500, 900], away: 1.1 }, // s between two heard of a group, after the thump, lowpass Hz near and gone, s until gone
    },
    // per ally type, the rocket turret and the town's guns: hearing class, level, sample and rate, rate of the shared distant and tail samples (lower: a
    // bigger gun), tail share, own least gap, share of the rocket's whoosh
    guns: {
      trooper: { range: 'medium', level: 0.54, shot: 'trooperShot', rate: 1, farRate: 1.15, tail: 0.3 },
      walker: { range: 'large', level: 0.62, shot: 'walkerShot', rate: 1, farRate: 0.72, tail: 0.36, gap: 0.042 },
      wing: { range: 'medium', level: 0.34, shot: 'trooperShot', rate: 1.35, farRate: 1.3, tail: 0.16, gap: 0.03 },
      launcher: { range: 'large', level: 0.5, shot: 'launcherShot', rate: 1, farRate: 0.7, tail: 0.36, gap: 0.06, whoosh: 0.55 },
      tank: { range: 'huge', level: 2.8, shot: 'tankShot', rate: 1, wet: 0.6, prio: 7, dip: 1400 }, // a cannon: prio of the voice each shot has to itself; dip: this near the small arms make room for it
      turretRocket: { range: 'large', level: 0.55, shot: 'launcherShot', rate: 1.22, farRate: 0.8, tail: 0.36, gap: 0.06, whoosh: 0.55 },
      townGun: { range: 'medium', level: 0.55, shot: 'trooperShot', rate: 0.72, farRate: 0.9, tail: 0.32, gap: 0.05 },
    },
    // allyReload: [sample, gain, rate] layers
    reloads: {
      trooper: [['drumSwap', 0.2, 1.15]], launcher: [['tubeLoad', 0.3, 1]], tank: [['tubeLoad', 0.4, 0.7], ['hydraulic', 0.16, 0.7]],
      walker: [['drumSwap', 0.3, 0.65], ['hydraulic', 0.12, 0.8]],
    },
    radio: { gain: 0.11, squelch: 0.8, hiss: 0.05, lead: 0.07, tail: 0.08, lean: 0.35, over: { siege: 0.35, alarm: 0.15 } },
    // over: how far a great bombardment and the air-raid sirens step back while somebody speaks
    // allyCallout kinds: chirps [[rate (× 1 kHz), at s]...]
    callouts: {
      contact: { chirps: [[1.5, 0], [1.5, 0.09], [1.78, 0.18]] },
      moving: { chirps: [[1, 0], [1.19, 0.12]] },
      reloading: { chirps: [[0.84, 0], [0.84, 0.14]], gain: 0.8 },
      'man down': { chirps: [[0.75, 0], [0.63, 0.16], [0.75, 0.32], [0.63, 0.48]], gain: 1.2 },
      thanks: { chirps: [[1, 0], [1.26, 0.1], [1.5, 0.2]], gain: 0.8 },
      'big one': { chirps: [[0.67, 0], [0.67, 0.1], [0.67, 0.2], [1, 0.32]], gain: 1.2 },
    },
  },
  /**
   * Gates, the player's and the swarm's (gates.ts). Scores [[sample, after s, gain, rate (1)], ...]: a curtain dying (theirsDown: how one of the
   * swarm's differs), the frame bursting, the fall-back horn, the next line standing; alarm: from the share of hp `below` which a row counts,
   * heard `there` and in the helmet (`lean`: how far to the side). broken, lastBroken: a gate of the swarm's comes down and its wall is broken, heard `there`, then the
   * horn everywhere (`hold`: s the rest stays back).
   */
  gates: {
    hum: { // level, pitch and lowpass (Hz); how far the pitch sinks as the gate fails, and its trembling
      ours: { level: 0.16, rate: 0.5 }, theirs: { level: 0.24, rate: 0.33, cut: 420 },
      range: 'small', sag: 0.16, waver: 0.35, waverRate: 9, fade: 0.6,
    },
    // s between zaps of a gate; share for one blow, more for each one since the last zap
    zap: { gain: 0.7, range: 'medium', gap: [0.11, 0.2], least: 0.45, each: 0.06 },
    closing: { groan: [0.8, 0.8], slam: [0.7, 1.15] }, struck: { gain: 0.75, rate: 1.35, gap: 0.8 }, // [gain, rate]: a door that comes down behind the player; a giant's blow on one, gap: s from one ring of a beam that burns on it to the next
    lean: 0.6, fallHold: 3.5,
    alarm: [
      {
        below: 0.3, there: [['gateAlarm', 0, 1.1, 1.26], ['gateAlarm', 1.35, 1.1, 1.26]],
        helmet: [['gateAlarm', 0, 0.13, 1.26], ['notify', 1.3, 0.16, 1.2], ['notify', 1.6, 0.16, 1.2]],
      },
      { below: 1, there: [['gateAlarm', 0, 0.8]], helmet: [['notify', 0, 0.16, 0.9], ['notify', 0.3, 0.16, 0.9]] },
    ],
    down: [['gateDown', 0, 0.8]], theirsDown: { rate: 0.7 },
    break: [['blastSub', 0, 0.8, 0.8], ['metalCrash', 0.05, 0.8, 0.7], ['debrisRain', 0.4, 0.5, 0.8]],
    fall: [['fallHorn', 0.35, 0.75]],
    // the great leaf of a flood door that is lost: it tears loose, and lands so far before the opening (PROPS.gate.door.fall says when); dip: how far everybody's guns step back for it, for so many s
    leaf: { groan: 1.05, slam: 3.2, ahead: 130, dip: { guns: 0.3, cannon: 0.5 }, hold: 0.7 },
    ready: [['lineUp', 0, 0.3]],
    broken: {
      there: [
        ['blastSub', 0, 0.9, 0.65], ['gateDown', 0.05, 0.9, 0.5], ['metalCrash', 0.35, 0.6, 0.55], ['blastTail', 0.5, 0.7, 0.75],
        ['debrisRain', 0.7, 0.7, 0.6],
      ],
      horn: [['riseHorn', 1.3, 0.55]], hold: 1.6,
    },
    lastBroken: {
      there: [
        ['blastSub', 0, 1.1, 0.55], ['gateDown', 0.05, 1.1, 0.42], ['metalCrash', 0.3, 0.8, 0.45], ['blastTail', 0.4, 1, 0.6],
        ['blastSub', 0.9, 0.9, 0.5], ['debrisRain', 0.8, 0.9, 0.5],
      ],
      horn: [['riseHorn', 1.6, 0.65], ['gong', 2.7, 0.25], ['riseHorn', 4.3, 0.75, 1.335]], hold: 2.4,
    },
    // each push while leaning on it × ease, down to `least`; s away from it until it is felt in full again
    push: { gain: 0.42, ease: 0.8, least: 0.35, forget: 1.5 },
  },
  // side objectives and perk picks (mission.ts, helmet bus)
  objectives: { ping: 0.22, lean: 0.5, done: 0.2, fail: 0.18, offer: 0.18, pick: 0.2 },
  // free-play extraction (mission.ts): the dropship flies in from `from` units out, `height` up, slowing (ease) to a hover
  extract: {
    eta: 45, from: 7000, height: 900, hover: 120, ease: 2.2, doppler: [0.75, 1.35],
    engine: 0.5, hoverBoost: 1.5, hoverRate: 0.88, idle: 0.65, idleRate: 0.8, leaveRate: 1.25, leaveTime: 9,
    roar: 0.7, gear: 0.5, ping: 0.2, pingGap: 1.4, duckFrom: 0.15,
    boardPing: 0.14, boardGap: [0.5, 0.14], boardRise: 1.6, // helmet pings while holding the pad, by boarding progress
    radio: 1.1, callChirps: [[1, 0], [1.33, 0.1], [1, 0.22], [1.5, 0.36]],
  },
  explosions: {
    // by source: overall level, voice priority on top, pitch, crack, sub, `body` (the roar), `floor`: Hz below which the roar is
    // left out, as hardly a speaker plays it and it only takes the room of the rest, the extra close punch, `slam` [level, pitch] (the blow itself, deep and first), `quake` (how hard the ground shudders, whatever the crowd), `after`: s that sub and quake
    // hold back, so that the blow is heard before the rumble, muffled hearing, own ringing `length` and level when
    // `dense` (see crowd),
    // own `layers` [sample, gain, rate] in place of the shrapnel; `support`: rockets of allies and turrets, `stomp`: the mech coming down on the swarm
    kinds: {
      any: { level: 1, prio: 0, rate: 1, crack: 1, sub: 1, muffle: 1 },
      roof: {
        level: 1.05, prio: 1, rate: 0.62, crack: 0.16, slam: [1.7, 0.62], sub: 0.9, body: 0.8, quake: 1.1,
        muffle: 0.3, length: [2, 1.1], dense: 0.42
      }, // whatever bursts on the back of the swarm's roof: a dull blow, felt more than heard
      rocket: { level: 1, prio: 1, rate: 1.1, crack: 1.1, sub: 1.1, punch: 0.75, muffle: 0.4 },
      support: { level: 0.7, prio: -1, rate: 1.15, crack: 0.9, sub: 0.8, muffle: 0.4 },
      // what is called in, each as heavy as what it does: the bomblets of a cluster round crack, dry and short, but each wave of them is one blow that the ground feels; a bomb booms; under a heavy shell the ground shakes
      cluster: { level: 0.8, prio: 0, rate: 1.25, crack: 1.15, sub: 0.35, punch: 0.8, body: 1.15, quake: 1, muffle: 0.3, length: [1, 0.7], dense: 0.7 },
      turretRocket: { level: 0.9, prio: 0, rate: 0.95, crack: 1, sub: 1.3, punch: 0.5, muffle: 0.4 },
      barrage: {
        level: 1.4, prio: 3, rate: 0.8, crack: 0.8, slam: [3.4, 0.9], sub: 0.1, punch: 0.7, body: 0.6, floor: 60,
        quake: 2.6, after: 0.09, muffle: 0.7, length: [3.4, 1.3], dense: 0.34
      },
      napalm: {
        level: 1.4, prio: 2, rate: 0.8, crack: 0.5, slam: [1.9, 1], sub: 0.35, punch: 0.5, body: 1, floor: 50,
        quake: 0.9, after: 0.07, muffle: 0.4, length: [2.4, 1.4], layers: [], dense: 0.55
      }, // and its ball of fire on top
      railgun: { level: 1.3, prio: 2, rate: 0.76, crack: 1.1, sub: 1.6, punch: 0.8, quake: 1, muffle: 0.8, length: [2.8, 2] },
      airstrike: {
        level: 1.6, prio: 2, rate: 0.82, crack: 0.9, slam: [3.6, 0.78], sub: 0.2, punch: 0.7, body: 0.7,
        floor: 60, quake: 3, after: 0.1, muffle: 1, length: [3.2, 1.9], dense: 0.65
      },
      // the fleet: shells like the ship's own, a dozen guns at once, each heard by itself only within `reach` (the roll of a wave carries the others: SOUND.fleet); its rail
      // guns, the heaviest single shot there is; the small ships' rounds
      fleet: {
        reach: 1300, level: 1.35, prio: 2, rate: 0.8, crack: 0.8, slam: [4.4, 0.95], sub: 0.1, punch: 0.7,
        body: 0.75, floor: 80, quake: 1.6, after: 0.1, muffle: 0.7, length: [3.4, 1.3], dense: 0.4
      },
      fleetRail: { level: 1, prio: 4, rate: 0.66, crack: 0.7, slam: [4, 0.66], sub: 0.3, punch: 0.8, body: 1, floor: 55, quake: 2.4, after: 0.08, muffle: 0.9, length: [3.2, 2.4] },
      fleetBomb: { level: 0.9, prio: -1, rate: 1.1, crack: 0.5, slam: [1.6, 1.3], sub: 0.2, punch: 0.6, muffle: 0.3, length: [0.9, 0.6], dense: 0.5 },
      siege: {
        level: 1, prio: 1, rate: 0.8, crack: 0.4, slam: [2.6, 0.8], sub: 0.15, punch: 0.5, body: 0.8, floor: 70,
        quake: 1, muffle: 0.4, length: [2.8, 1.6]
      }, // a shell of the great guns that lands nearby
      autocannon: {
        level: 1.05, prio: 1, rate: 0.85, crack: 0.6, slam: [2.6, 0.95], sub: 0.35, punch: 0.7, body: 0.8,
        floor: 60, quake: 0.9, after: 0.06, muffle: 0.3, length: [1.5, 1], dense: 0.75
      },
      mine: { level: 0.75, prio: 0, rate: 1.3, crack: 1.1, sub: 0.75, muffle: 0.5, length: [1.3, 0.7], layers: [['boltSplash', 0.5, 0.7]] },
      rampart: {
        level: 1.7, prio: 9, rate: 0.6, crack: 0.25, slam: [2.8, 0.7], sub: 0.9, body: 1.1, floor: 45, quake: 3,
        after: 0.1, muffle: 0.6, length: [4, 2.6], dense: 0.9,
        layers: [['crumble', 1.6, 0.55], ['debrisRain', 1, 0.7]]
      },
      stomp: { level: 0.7, prio: 2, rate: 0.75, crack: 0.2, sub: 1.1, muffle: 0, length: [1.4, 1], layers: [['mechStep', 1, 0.65], ['hullHit', 0.55, 0.5]] },
    },
    // bombardment: blasts of the last `window` s (`full` of them: a dense one), then the level of each and how long it rings alone and in the crowd;
    // slam: how much more of its blow a blast keeps there; falls: share of what flies about and comes down
    crowd: { window: 0.8, full: 4, level: 0.66, length: [2.6, 1.3], slam: 1.9, falls: 0.55 },
    guns: { from: 0.12, full: 0.6, allies: 0.4, cannon: 0.62, hold: 0.09 }, // loudness from which gunfire makes room, to which share
    apart: ['ark', 'siege'], // sources whose blasts are sounded elsewhere
    ref: 120, bigFrom: 100, rateFrom: 1.2, rateK: 0.28,
    crack: 0.85, body: 1.15, sub: 1.05, debris: 0.42, tail: 0.75, shrapnel: 0.2, fire: 0.8,
    debrisFrom: 0.5, farFrom: 1400, shrapnelFrom: 0.8, tailGap: 0.8, quakeGap: 0.42, // s: salvo blasts share one tail/debris layer, and one shudder of the ground
    quake: { range: 'sky', prio: 7, er: 0.5, wet: 0.7, vary: 0.24 }, // its voice, how far apart in pitch two of them are
    duckFrom: 0.25, duckFull: 0.8, muffleReach: 1.7,
    slamSub: 0.8, thud: 0.6, bolt: 0.35, spit: 0.45,
  },
  creatures: {
    hearRadius: 900, threatRadius: 1000, threatRef: 14, threatFull: 50,
    bedPrio: 3, skitter: 0.07, buzz: 0.06, skitterSoft: 0.2,
    callGap: 0.25, callSpread: 3, call: 0.6, clearFade: 0.5,
    // what hums where it stands (hums.ts), by type: the nearest `max` within hearRadius; s until one that got no voice, or lost it, tries again
    humRetry: 1,
    hums: {
      nest: { sample: 'nestThrob', level: 0.45, range: 'medium', prio: 2, er: 0.4, fade: 0.8, max: 2 },
      greatnest: { sample: 'nestThrob', level: 0.55, range: 'medium', prio: 2, er: 0.4, fade: 0.8, max: 1 },
      mothernest: LARGE_NEST, fortnest: LARGE_NEST,
      gland: { sample: 'nestThrob', level: 0.3, range: 'medium', prio: 1, er: 0.3, fade: 0.5, max: 2 },
      furnace: { sample: 'furnaceRoar', level: 0.5, range: 'medium', prio: 2, er: 0.4, fade: 0.5, max: 3 },
      greatfurnace: { sample: 'furnaceRoar', level: 0.7, range: 'large', prio: 3, er: 0.4, fade: 0.5, max: 3 },
    },
    deaths: { furnace: IRON_FALLS, greatfurnace: IRON_FALLS }, // scores of types that do not simply crunch
    // what falls out of the sky, by hazard source: Hz from and to, level × whistle
    incoming: {
      shell: {}, barrage: { f0: 900, f1: 260, color: 'triangle', level: 1.2 }, spit: { f0: 700, f1: 380, color: 'triangle', level: 0.7 },
      spore: { f0: 2600, f1: 1100, level: 0.7 }, trail: { f0: 1100, f1: 240, color: 'triangle', level: 1.3 },
      resin: { f0: 520, f1: 170, color: 'triangle', level: 1.4 }, husk: { f0: 420, f1: 210, color: 'sawtooth', level: 0.5 },
    },
    whistle: 0.2, bigKill: 40, midKill: 20, killRate: 1.15, kill: 0.42,
    killPool: 128, killGap: 0.1, killFlush: 0.25, killVoices: 2, killMass: 0.3, killWave: 8, // pooled small deaths per frame
    spawn: 0.25, summon: 0.45, leap: 0.7, spit: 0.6, mortar: 0.9, bolt: 0.6, fuseTicks: 8, fuse: 0.3,
    thorn: { charge: 0.8, shot: 0.5 }, mineFuse: { gain: 0.45, pairs: 6, rate: [0.9, 1.5] }, // pairs of clacks, their pitch from first to last
    bellow: 0.9, stampede: 0.55, assaultRumble: { loud: 1.3, rate: 0.6 }, hordeRumble: { loud: 2, rate: 0.48 }, assaultBreak: 1, beam: 0.35,
    /**
     * The giants. Scores [[sample, after s, gain, rate (1), dur (whole)], ...]: step (every `stride` units walked), arrive, summon, death, warn (it shows on the horizon), hurt (a slab of its hull is gone);
     * slam [sample, gain, rate] fills the windup; hum: Hz under the beam; lobRate: pitch of its mortars; quakeNear: a step ducks the mix
     * this near; creak: gap s and rate at random.
     */
    giants: {
      colossus: {
        stride: 150, stepLen: 3, range: 'huge', quakeNear: 900, lobRate: 0.8, hum: 55, arriveLen: 4.5, deathLen: 6,
        creak: { gain: 0.35, gap: [2.5, 5.5], rate: [0.5, 0.7] },
        step: [['colossusStep', 0, 0.9]],
        arrive: [['colossusRoar', 0, 1.4], ['colossusStep', 0.2, 1.12]],
        summon: [['colossusRoar', 0, 0.45, 1.3, 1.6]],
        slam: ['colossusRoar', 0.7, 1.1],
        death: [['colossusRoar', 0, 1.2, 0.8], ['colossusStep', 0.6, 1.2, 0.7], ['blastTail', 0.7, 1.2], ['debrisRain', 0.9, 1.2, 0.6]],
      },
      massif: { // the blows of its death fall with the picture: knees at 2 s, down at 6.5 s (VISUALS.enemies.massif.corpse)
        stride: 190, stepLen: 5, range: 'sky', quakeNear: 1700, lobRate: 0.62, hum: 36, arriveLen: 9, deathLen: 15,
        creak: { gain: 0.55, gap: [1.6, 4], rate: [0.28, 0.42] },
        step: [['massifStep', 0, 1.15]],
        arrive: [['massifHorn', 0, 1.5], ['massifStep', 1.4, 1], ['massifStep', 4.4, 1.2]],
        summon: [['creak', 0, 0.7, 0.32], ['massifHorn', 0.2, 0.4, 1.5, 1.9]],
        slam: ['massifHorn', 0.75, 1.35],
        death: [
          ['blastTail', 0, 0.9, 1.1], ['creak', 0.4, 0.9, 0.25], ['massifHorn', 0.7, 1.2, 0.68], ['massifStep', 2, 1.1, 0.9],
          ['creak', 3.4, 1, 0.22], ['blastTail', 4.4, 0.8, 0.9],
          ['massifStep', 6.4, 1.5, 0.72], ['blastTail', 6.5, 1.3, 0.7], ['debrisRain', 6.7, 1.3, 0.5], ['debrisRain', 9, 0.8, 0.42]],
        warn: [['massifHorn', 0, 1.3, 0.74], ['massifHorn', 5.5, 1, 0.68]], warnLen: 12,
        hurt: [['blastTail', 0, 1.1, 0.95], ['massifHorn', 0.25, 0.8, 1.25, 2.6], ['creak', 0.5, 0.9, 0.26], ['debrisRain', 0.8, 1.2, 0.55], ['massifStep', 1.3, 1, 0.85]],
      },
    },
  },
  /**
   * The swarm's bases and their furnaces (bases.ts): scores as for the giants, with hearing class, voice priority and length. sizes: gain and
   * rate of alert, raid and end (a lower rate stretches them too); lastFurnace: the same for the one that lets the screen go; shieldBlow: on top of furnaceDown, as it costs a shield.
   */
  bases: {
    sizes: { small: { gain: 0.75, rate: 1.2 }, medium: { gain: 1, rate: 1 }, large: { gain: 1.25, rate: 0.82 }, brood: { gain: 0.8, rate: 1.15 }, plated: { gain: 1.1, rate: 0.9 } },
    alert: { range: 'huge', prio: 5, len: 3, score: [['broodGurgle', 0, 0.8, 0.6], ['creak', 0.15, 0.5, 0.45], ['chargerBellow', 0.5, 0.5, 0.6]] },
    raid: {
      range: 'huge', prio: 4, len: 3.5,
      score: [['chargerBellow', 0, 0.45, 0.7], ['stampede', 0.5, 0.45, 0.75], ['stampede', 1.6, 0.35, 0.72], ['stampede', 2.7, 0.2, 0.7]],
    },
    // a nest that is attacked: it screams, then they pour out
    stirs: { range: 'huge', prio: 5, len: 2, score: [['colossusRoar', 0, 0.85, 1.9, 1.3], ['chargerBellow', 0.05, 0.7, 1.7], ['broodGurgle', 0.1, 0.9, 1.4]] },
    pours: {
      range: 'huge', prio: 4, len: 2.4,
      score: [['burrow', 0, 0.9, 0.7], ['debrisRain', 0.05, 0.5, 0.9], ['stampede', 0.1, 0.6, 1.05], ['burrow', 0.35, 0.8, 0.8], ['stampede', 0.9, 0.35, 1]]
    },
    down: {
      range: 'huge', prio: 6, len: 6,
      score: [
        ['blastTail', 0, 1, 0.9], ['crunchBig', 0.1, 0.8, 0.5], ['creak', 0.4, 0.7, 0.4], ['debrisRain', 0.7, 1, 0.7],
        ['crunchBig', 1.1, 0.6, 0.42], ['colossusStep', 1.7, 1, 0.8], ['debrisRain', 2.1, 0.8, 0.5],
      ],
    },
    furnaceDown: { range: 'huge', prio: 6, len: 4, score: [['furnaceChoke', 0.08, 0.7]] },
    lastFurnace: { gain: 1.5, rate: 0.88 },
    // the share that a great furnace takes of the shield along as it goes out: the dome cracks, all of it
    shieldBlow: {
      range: 'huge', prio: 7, len: 4,
      score: [['blastSub', 0.1, 0.9, 0.8], ['gateDown', 0.1, 0.8, 0.75], ['glassShatter', 0.13, 0.9, 0.6], ['glassShatter', 0.42, 0.55, 0.85], ['blastTail', 0.2, 0.5, 0.9]]
    },
    coreBared: { range: 'huge', prio: 7, len: 4, score: [['screenTear', 0.35, 1], ['blastSub', 0.95, 0.6, 0.8]] },
    // level of a zap from the lightest hit to one of `full` hp, × those of others than the player; it sinks with the shield's strength
    shieldWear: { range: 'large', prio: 2, len: 0.6, gain: [0.3, 0.8], full: 1500, others: 0.6, score: [['gateZap', 0, 1, 0.8]] },
    shieldTouch: { range: 'tiny', prio: 2.5, len: 0.45, score: [['screenPush', 0, 0.5, 0.9]] },
    shieldDown: {
      range: 'huge', prio: 7, len: 5,
      score: [
        ['blastSub', 0, 1, 0.7], ['gateDown', 0, 1, 0.6], ['glassShatter', 0.03, 1, 0.55], ['glassShatter', 0.3, 0.8, 0.75], ['screenTear', 0.1, 0.8, 0.8],
        ['glassShatter', 0.65, 0.5, 0.9], ['blastTail', 0.2, 0.7, 0.8],
      ],
    },
  },
  // the end of the breakthrough (audio/scream.ts). hit: what trickles from the ceiling under a strike on the roof; crack: as it is about to give way, groan: again and again until it does, from one level to the other; roof: what breaks beside the open gate and farther in, each a score there; cry: what is heard at the mine and
  // through the ground, how far the music steps back, s it stays there and takes to come back; answer: s until the first and between two, sides they come from (rad), levels
  scream: {
    hit: { range: 'large', score: [['crumble', 0.18, 0.32, 1.35], ['debrisRain', 0.5, 0.42, 1.2], ['creak', 0.1, 0.25, 0.34]] },
    crack: { range: 'sky', score: [['ribSnap', 0, 1.1, 0.9], ['creak', 0.15, 1.2, 0.45], ['crumble', 0.4, 0.8, 0.9], ['ribSnap', 1.1, 0.9, 1.1], ['debrisRain', 1.2, 0.6, 1.1]] },
    groan: { range: 'sky', gain: [0.45, 1], score: [['creak', 0, 1.1, 0.4], ['ribSnap', 0.35, 0.8, 1], ['crumble', 0.5, 0.6, 1], ['debrisRain', 0.6, 0.5, 1.15]] },
    roof: [
      {
        dx: 0, dy: -200, range: 'sky',
        score: [['creak', 0.1, 1.1, 0.4], ['ribSnap', 0.75, 1.2], ['creak', 1.3, 0.8, 0.32], ['crunchBig', 3, 1.1, 0.38], ['colossusStep', 3.05, 0.9, 0.7], ['debrisRain', 3.3, 1.1, 0.6], ['blastTail', 3.1, 0.8, 0.7]]
      },
      { dx: -900, dy: -500, range: 'sky', score: [['ribSnap', 1.7, 1, 0.85], ['crunchBig', 3.9, 0.9, 0.38], ['debrisRain', 4.2, 0.9, 0.5]] },
      { dx: 1000, dy: -800, range: 'sky', score: [['ribSnap', 2.2, 1, 0.75], ['colossusStep', 4.3, 1, 0.7], ['crunchBig', 4.6, 0.8, 0.4], ['debrisRain', 5, 0.9, 0.55]] },
    ],
    cry: { score: [['deepCry', 0, 0.5]], body: [['deepCry', 0.12, 0.14, 0.995], ['deepSwell', 0, 0.34]], duck: 0.12, hold: 11, release: 4 },
    answer: { first: 0.2, gap: 2.3, from: [-2.5, 0.35, -0.6, 2.4], gain: [0.12, 0.09, 0.07, 0.055], lp: 520, duck: 0.3, hold: 10 },
  },
  strikes: {
    whistle: 1.5, whistleEvery: 2.2, whistles: { barrage: {}, carpet: { f0: 2600, f1: 900 }, fire: { f0: 1500, f1: 400 } }, // s a shell is heard falling at most, s between two of a salvo
    // 등대, heard from its direction: how far away (sim units, which sets how muted it is), most seconds its sound takes, what falls is heard
    // this far from its impact toward the ship, seconds between two gun thumps of a salvo, levels
    // leap: it gathers itself and is off to another place (s as in SHIP.jump), arrive: in at the other, from there
    ship: {
      far: 4200, lagMax: 0.35, lean: 260, gunEvery: 0.4, guns: 2.2, body: 0.7, release: 1.1, launch: 1.5,
      leap: [['podFall', 0, 0.8, 1.7, 1], ['jetRoar', 0.3, 0.7, 0.55, 1.1], ['blastBody', 0.68, 0.9, 0.5], ['subThump', 0.68, 1.2, 0.55]],
      arrive: [['blastBody', 0.2, 1.4, 0.42], ['subThump', 0.2, 1.7, 0.5], ['blastTail', 0.26, 0.8, 0.7]],
    },
    throwing: { arm: 0.22, air: 0.3 },
    // a beacon in the air (its beeps, the whine under them: Hz and how far it climbs, s between beeps, their pitch from first to last), and landed
    flight: { range: 'huge', gain: 0.3, whine: 0.1, freq: 760, slide: 2.4, every: 0.11, rate: [0.75, 1.5] },
    beacon: { range: 'huge', land: 0.6, motif: 0.34, after: 0.3 },
    packOpen: [['blastCrack', 0.75, 0.7], ['boltSplash', 0.6, 1.1]], // a carrier of a salvo that comes packed bursts open: [sample, level, pitch]
    packEvery: 2, // of the carriers that open almost together, one in so many is heard
    // a whole pass of such rounds landing, as one heavy blow in two or three beats: [sample, after s, level, pitch], and how far the guns step back for how many s
    packBlow: {
      score: [['blastSlam', 0, 4.6, 0.8], ['blastPunch', 0, 1, 0.7], ['blastBody', 0.02, 1.6, 0.75], ['blastSlam', 0.08, 3.4, 0.95], ['blastSlam', 0.18, 3, 0.7]],
      dip: { levels: { guns: 0.45, cannon: 0.6 }, hold: 0.3 },
    },
    packRush: { peak: 0.5, freq: 2600, sweep: 0.3, over: 0.12 }, // the rounds of a pass racing down: level, Hz, how far it sinks, s it fades within
    carpetRoll: 0.8, railCharge: 0.35, empHum: 0.18, lanceCharge: 0.25,
    podFall: 0.5, podClang: 0.4, jet: 0.8, dopplerMin: 0.7, dopplerMax: 1.45, gatling: 0.75,
    // s between two points at which a plane is heard, how high over its lane it flies (units), s it is heard after its run, s it takes to fall silent
    flyby: { step: 0.1, after: 3, fade: 0.8 },
    planes: { strafe: { gain: 1.6, rate: 1.1 }, airstrike: { gain: 3.6, rate: 0.62 } }, // × the jets' level and pitch, per strike: a bomber drones deep, a fighter whistles past
    strafeHit: 0.45, railMuffle: 500,
    // a shot of the rail gun: [sample, level, pitch], and how much lower each of the three is than the one before
    rail: {
      gain: 0.95, deeper: 0.08,
      layers: [['railCrack', 1.1, 0.9], ['blastCrack', 0.9, 0.6], ['blastSlam', 1.8, 0.8], ['blastBody', 0.8, 0.6], ['blastSub', 1.1, 0.7], ['subThump', 0.9, 0.6]]
    },
    emp: 0.6, napalm: 0.7,
    // persistent loop per active field kind: [sample, level, range class]
    fieldLoops: {
      fire: ['fireLoop', 0.5, 'medium'], emp: ['arcBuzz', 0.3, 'medium'],
      lance: ['lanceLoop', 0.6, 'large'],
    },
  },
  /**
   * The great guns of a fortress (siegeguns.ts). report: a shot, and landing: what one hears of its shell where that lands more than `far` units away (nearer it is a blast like others).
   * After a pause of `ease` s one has its full level, right after another only `least` of it, and within `gap` s none is heard but a gun nearer than `near`; lagMax: s that thunder is late at most.
   */
  siegeGuns: {
    report: { range: 'large', gain: 2.5, prio: 5, er: 0.5, wet: 0.7, vary: 0.05, ease: 1.1, least: 0.55, gap: 0.16, near: 700 },
    landing: { far: 1600, range: 'sky', gain: 1, prio: 1, wet: 1.4, vary: 0.12, ease: 2, least: 0.4, gap: 0.6, lagMax: 2.8 },
    loading: {
      near: 900, range: 'small', prio: 2, len: 0.8, open: { gain: 1.1, rate: 0.62 },
      ram: { gain: 0.9, rate: 0.7 }, shut: { gain: 1.4, rate: 0.52 }
    }, // heard no farther than `near`
    plate: { great: { range: 'large', prio: 5, len: 2.8, gain: 1.3, rate: 0.7 }, small: { range: 'medium', prio: 3, len: 2.2, gain: 0.8, rate: 1.15 } },
    end: { siege: { radius: 300, big: true, kind: 'siege' }, turret: { radius: 110, big: false } }, // the blast of one that is lost
    struck: { range: 'huge', prio: 5, len: 2.8, gain: 1.6, rate: 0.5 }, // a shell on the hide of a giant
  },
  /** The falls of the great dam (dam.ts), `ahead` of its foot and so high up: as loud as `level` close by, over a range in units that is wider than any class of sounds; in the opening drop it comes in near the ground. */
  dam: {
    ahead: 250, height: 200, range: 15000, prio: 6, level: 0.42, wet: 1.2, fade: 3,
    // as it gives way: its voice, a blow [s, note], and noises [s after, s, how]: the crack, the weight of the water, its crash
    breaks: {
      voice: { prio: 9, len: 8, er: 1, wet: 1 }, blow: [1.2, { freq: 48, type: 'sine', peak: 1, attack: 0.01, slide: 0.5 }],
      noises: [
        [0, 0.6, { freq: 900, peak: 0.8, sweep: 0.2 }],
        [0.5, 4, { color: 'brown', freq: 420, peak: 1, attack: 2.2, sweep: 0.6 }],
        [0.9, 4, { color: 'pink', freq: 1500, peak: 0.45, attack: 2, sweep: 0.5 }]
      ],
    },
  },
  /**
   * The wall of the first night as it gives way (wall.ts), over the `lead` s of RAMPART. strain: its groaning, from the first level to the second; crack: concrete snapping, `every` so many s at first and at
   * last, gain and pitch likewise, `spread` units along the stretch; both end `rest` s after the last thing that wore it; down: what comes down `after` the blow; dip: how far everybody's guns step back for it, for `hold` s.
   */
  wall: {
    strain: { range: 'huge', prio: 7, level: [0.5, 1.4], rate: 0.9, fade: 1.5 },
    crack: { range: 'huge', prio: 6, every: [2.2, 0.35], gain: [1, 1.9], rate: [1, 0.72], spread: 220 },
    rest: 4,
    ram: { range: 'huge', prio: 6, gain: 1.7, rate: 0.55 }, // a charger that runs into it
    plate: { range: 'huge', prio: 5, gain: 1.2, rate: 0.8 }, // armour that comes off it
    down: { range: 'sky', prio: 9, gain: 3.6, after: 0.12, dip: { guns: 0.3, cannon: 0.5 }, hold: 1.2 },
  },
  // the fleet of the last night (strikes/fleet.ts), its ark among them; distances: how far away in their direction the ships are heard (sim units), whatever the map;
  // hush: [how far the whole fight steps back, for how many s]
  fleet: {
    // jump: how each comes in (strikes.arrive), × level and pitch, at a distance of `near`: the ark's low and vast, from behind and above; horns: [ship (0 our own), s after the ark shows, pitch, level]; far: distance of the first and the last; echo: [after s, level, lowpass Hz]
    jump: { ark: { gain: 1.6, rate: 0.5, near: 900 }, ship: { gain: 1.1, rate: 0.85, near: 1200 } },
    horns: {
      gain: 0.9, far: [1500, 1500], len: 7,
      calls: [[1, 4.6, 1, 0.8], [2, 5.2, 1.498, 0.6], [0, 6.4, 0.749, 0.7]],
      echo: [[1.1, 0.4, 700], [2.3, 0.22, 420]], hush: [0.32, 3.6], duck: 0.5,
    },
    // engines: loudest at share `peak` of their way ahead, which begins with the beacon; far: distance at first and there; rate: pitch of each
    drive: { gain: 0.65, far: [2200, 1100], peak: 0.45, rate: [0.8, 1.05], fade: 1.2 },
    /**
     * The ark (world.fleet.ark), on its way in core/flight/ark.ts: near: distance at which it is heard; horn: [[pitch, level], ...], `after` s from when it shows; drive: until `rest` s at its loudest, then dying away as it comes to a stand; launch: what a wave of small ships
     * leaving it sounds like, for `len` s; shot: the air its beam tears open from end to end of the sky (skyRent, that low, for `len` s), and how far to its side such a thing is heard.
     * gun and blow, as it fires and as it lands: the loudest there is in the game, so everything else makes way for it, down to `least` (engine/faders.ts part()), for the blow
     * `quiet` s before it is heard. The light of that is there first: the blow comes after it with the front that the picture shows (ARK.shot.front), at `speed` (units/s), with a `lag` of so many s at least and at most.
     */
    ark: {
      near: 1100,
      horn: { after: 2.6, gain: 1.5, len: 7, layers: [[0.5, 1], [0.749, 0.45], [1, 0.5]], hush: [0.22, 5] }, drive: { gain: 0.6, rate: 0.6, rest: 20 },
      launch: { gain: 0.8, rate: 0.7, len: 5, clamp: 0.9, clamps: 4, gap: 0.22 },
      shot: { rent: 1.7, rate: 0.5, len: 5, lean: 0.5 },
      gun: { gain: 0.52, rate: 1.2, dur: 3, least: 0.4, way: { out: 0.05, hold: 0.8, back: 0.6 } },
      blow: { gain: 1.22, prio: 12, len: 10, speed: ARMADA.ark.front, lag: [0.5, 9], quiet: 1.2, least: 0.08, way: { out: 0.4, hold: 4, back: 1.4 } },
    },
    // the planes of the ark: the wing by a few of its planes (share of the line from left to right), after it one at a time: level and pitch as strikes.planes; from `before` s before their first bomb until `after` s after the last; whistles: of so many bombs
    planes: { wing: { gain: 1.5, rate: 0.62, voices: [0.15, 0.42, 0.6, 0.88] }, one: { gain: 2.4, rate: 0.72 }, before: 3, after: 3.5, whistles: 3 },
    // the guns of the ships: far off, `every` s between two rolls of one ship at least
    guns: { gain: 0.9, far: 2200, every: 0.6, rate: [0.85, 1.1] },
    // a shot of a rail gun: the crack at the ship, then the air it leaves open from there to what it hits, within `cross` s
    rail: { gain: 0.85, far: 1500, cross: 0.4, len: 2.8, duck: 0.4 },
    /**
     * The great bombardment. salute: the guns of the two ships, one after another, before anything lands: [ship, after s, level]; rush: the air pressed down by what falls;
     * level: of its waves; front: each rolls over its band in `parts`, `apart` from one another, with `rate` blows a second: gain, pitch, one in `heavy` of them a great
     * one, `more` as loud, `body` of fire with nothing below `floor` Hz; full level while it is `near`, down to `least` of it once `far` away; bed: the roll of the ground under it all, s it takes to rise and to die away; whistle: s between two shells heard coming down.
     */
    bombard: {
      salute: [[1, 0, 1], [2, 0.4, 1.2]], rush: { peak: 0.5, freq: 900, sweep: 0.25, over: 0.3 },
      level: 0.85, front: {
        parts: [-1, 0, 1], apart: 900, rate: 3.4, gain: 4.5, pitch: [0.8, 1.15], heavy: 5, more: 1.7, body: 0.36,
        floor: 90, range: 'huge', near: 500, far: 2200, least: 0.2
      },
      bed: { gain: 0.4, rise: 1.6, fall: 4 }, whistle: 0.6, hush: [0.6, 3], duck: 0.3,
    },
  },
  destruction: {
    sizeRef: 900, chip: 0.45, chipRef: 40, alarmChance: 0.35, maxAlarms: 2, alarmLen: 9, alarm: 0.12,
    rateFrom: 1.15, rateK: 0.2, groanLead: 0.35, groan: 0.5, crumble: 0.7, sub: 0.7, glass: 0.45, dust: 0.3,
    dustFrom: 0.5, debrisFrom: 0.7, debris: 0.35, duckFrom: 0.4, fallK: 120, topple: 0.55, swish: 0.4,
    tankHiss: 0.6, chainFire: 0.8, chainSub: 0.8, chainPop: 0.35,
    maxTrucks: 4, truck: 0.45, revs: [0.62, 1.12], horn: 0.5,
    cache: { salvage: 0.5, ammo: 0.66, medkit: 0.46 },
  },
  // the chip each material gives off (OBSTACLE_MATERIAL in catalog.ts says what is made of what), and the kinds with a sound beside it
  materials: {
    chip: {
      stone: 'chipStone', rock: 'chipStone', brick: 'chipBrick', concrete: 'chipStone', wood: 'chipWood', metal: 'chipMetal',
      glass: 'chipGlass', foliage: 'chipFoliage', hay: 'chipFoliage', ice: 'chipIce', sand: 'chipSand',
      chitin: 'chipWood', ichor: 'chipFoliage',
    },
    glassy: ['house', 'shop', 'apartment', 'highrise', 'building', 'church', 'kiosk', 'gasstation', 'greenhouse', 'car', 'bus', 'truck'],
    vehicles: ['car', 'bus', 'truck', 'wreck'],
    fuel: ['tank', 'gasstation', 'truck', 'car', 'bus', 'rig', 'wagon'],
  },
  mech: {
    surfaces: {
      ash: 'stepAsh', grass: 'stepEarth', dirt: 'stepEarth', field: 'stepEarth', asphalt: 'stepHard', concrete: 'stepHard', sand: 'stepAsh',
      rock: 'stepHard', snow: 'stepSnow', mud: 'stepWet', gravel: 'stepCrunch', shallow: 'stepSplash', water: 'stepSplash', ice: 'stepIce', bridge: 'stepMetal',
    },
    step: 0.4, material: 0.35, clank: 0.12, hydraulicChance: 0.5, hydraulic: 0.1, stepPan: 0.18,
    pilotStep: 0.22, pilotRate: 1.75, pilotDash: 0.15,
    hum: 0.05, servo: 0.07, servoFull: 3.5, // rad/s of turning for a full servo whine
    alarm: 0.18, alarmHit: 0.08, // the beep of a heavy hit (share of the health it takes) and of the ejection
    // a hurt player, by HEALTH_STAGES (null: silent): gain, and s from one sound to the next; a stage that lasts fades to a share of its gain
    warning: {
      mech: { sample: 'alarmBeep', stages: [null, { gain: 0.15, every: 2.6 }, { gain: 0.22, every: 1.2 }] },
      pilot: { sample: 'heartbeat', stages: [{ gain: 0.16, every: 0.86 }, { gain: 0.28, every: 0.66 }, { gain: 0.4, every: 0.48 }] },
      settle: { after: 4, over: 3, to: 0.4 },
    },
    hull: 0.55, flesh: 0.5, hurtRef: 0.12, hitPan: 0.75, muffleHit: 0.18,
    dash: 0.5, eject: 0.6, embark: 0.45,
    // a jump and its landing, [sample, gain, rate] layers over the sound of the ground (`perch`: of what the player stands on)
    jump: { mech: [['hydraulic', 0.3, 0.8], ['dashBurst', 0.16, 0.8], ['frameClank', 0.12, 1]], pilot: [] },
    // thrusters: of a mech that shoots up once more in mid-air, and of a pilot's leap
    boost: { mech: [['dashBurst', 0.55, 1.05], ['seatRocket', 0.44, 1.15], ['subThump', 0.3, 0.9]], pilot: [['dashBurst', 0.26, 1.4], ['seatRocket', 0.16, 1.7]] },
    land: { mech: [['mechStep', 0.6, 0.85], ['subThump', 0.45, 0.8], ['frameClank', 0.24, 0.85], ['hydraulic', 0.16, 0.9]], pilot: [['subThump', 0.12, 1.8]] },
    perch: 'stepHard',
    // the dash runs into a machine, [sample, gain, rate] layers: it is bowled over, or stops the mech dead
    shove: { light: [['hullHit', 0.2, 1.3], ['subThump', 0.3, 1.2]], blocked: [['hullHit', 0.5, 0.7], ['stepMetal', 0.3, 0.7], ['subThump', 0.6, 0.65]] },
  },
  // the opening drop (audio/opening.ts): the air's level, pitch and lowpass (Hz) from hanging to full speed; [[sample, after s, gain, rate], ...]
  opening: {
    wind: { sample: 'jetRoar', level: [0.05, 0.55], rate: [0.45, 1], cut: 2400, fade: 0.35 },
    release: [['podClang', 0, 0.5, 0.8], ['subThump', 0, 0.6, 0.9], ['hydraulic', 0.02, 0.35, 0.8]],
    clouds: [['dustHiss', 0, 0.4, 0.8], ['blastTail', 0, 0.22, 0.6]],
    brake: [['blastBody', 0, 0.55, 0.6], ['dashBurst', 0, 0.55, 0.55], ['dropshipRoar', 0, 0.9, 1.05], ['seatRocket', 0.02, 0.5, 0.6], ['seatRocket', 1.1, 0.4, 0.55]],
    free: [['podClang', 0, 0.5, 0.65], ['hydraulic', 0, 0.5, 0.7], ['frameClank', 0.08, 0.45, 0.8], ['steamBurst', 0.05, 0.3, 1.2]],
    // the ship gathering itself, off, and in at its place, from its direction: s after the landing as in OPENING.jump
    jump: [['podFall', 0.1, 0.3, 1.9], ['blastBody', 1.55, 0.4, 0.55], ['subThump', 1.55, 0.5, 0.6], ['jetRoar', 1.2, 0.3, 0.6, 1.6]],
    arrive: [['blastBody', 2.3, 0.6, 0.45], ['subThump', 2.3, 0.7, 0.5], ['blastTail', 2.35, 0.3, 0.7]],
    land: [['subThump', 0, 1, 0.65], ['mechStep', 0, 0.8, 0.7], ['blastBody', 0, 0.45, 0.7], ['podClang', 0.02, 0.5, 0.55], ['frameClank', 0.1, 0.5, 0.6], ['hydraulic', 0.3, 0.4, 0.7]],
  },
  /**
   * When it is still enough for the sounds that tell the player nothing (still.ts). of: what breaks the silence, and how near (units); all of them are gone within `stop` s of it, and come back over
   * `back` s once there has been none of it for `quiet` s.
   */
  still: {
    of: { shot: 2000, allyShot: 2600, sentryShot: 2600, wingShot: 2600, enemyShot: 2000, strafe: 6000, explosion: 6000, chainBlast: 6000 },
    stop: 0.5, quiet: 18, back: 8,
  },
  ambience: {
    beds: {
      wind: 'windBed', howl: 'windHowl', rain: 'rainBed', rainMetal: 'rainMetal', canopy: 'canopyRain', city: 'cityHum',
      industrial: 'industrialDrone', crickets: 'crickets', ash: 'ashCrackle', forest: 'forestBed', water: 'waterBed',
    },
    biome: {
      ashplain: { wind: 0.5, ash: 0.45, howl: 0.08 },
      township: { wind: 0.35, city: 0.18, crickets: 0.25 },
      badlands: { wind: 0.6, howl: 0.25, ash: 0.1 },
      farmland: { wind: 0.3, crickets: 0.6, forest: 0.1 },
      industrial: { wind: 0.25, industrial: 0.55, city: 0.1 },
      metro: { wind: 0.25, city: 0.5, howl: 0.1 },
      frost: { wind: 0.45, howl: 0.55 },
      hive: { wind: 0.4, howl: 0.35, ash: 0.15 },
    },
    zone: {
      forest: { forest: 0.6, crickets: 0.15 }, lake: { water: 0.5 }, river: { water: 0.6 },
      field: { crickets: 0.35 }, farmstead: { crickets: 0.3 }, village: { crickets: 0.15 }, town: { city: 0.15 },
      city: { city: 0.35 }, industrial: { industrial: 0.4 }, mining: { industrial: 0.35, howl: 0.1 }, canyon: { howl: 0.35 },
      hill: { wind: 0.25 }, wasteland: { ash: 0.25, wind: 0.15 }, ruins: { ash: 0.2, howl: 0.1 },
    },
    weather: {
      ash: { add: { ash: 0.35 }, mul: { crickets: 0.5 } },
      rain: { add: { rain: 0.7 }, mul: { crickets: 0.3, ash: 0.2 } },
      storm: { add: { rain: 1, wind: 0.4, howl: 0.2 }, mul: { crickets: 0, ash: 0 } },
      snow: { add: { wind: 0.1 }, mul: { crickets: 0, ash: 0.3, water: 0.6 } },
      fog: { add: {}, mul: { wind: 0.6, howl: 0.5, crickets: 0.6 } },
    },
    /**
     * High up, in the opening drop and on the ride home. gone: from so high on (units: from, to) nothing of the ground is heard, but of the beds in `high` that share of what they are down there: the drop has an air of its own, and the
     * carrier its engines. The `wet` ones are at that share from `rests` on, and gone in the clouds (OPENING.clouds.low).
     */
    above: { gone: [200, 2600], high: { wind: 0.5, rain: 0.25, canopy: 0.2 }, wet: ['rain', 'rainMetal', 'canopy'], rests: [50, 400] },
    idle: ['crickets', 'city', 'industrial', 'ash'], // beds that are heard only while it is still, like all spots (SOUND.still)
    after: { wind: 0.3, howl: 0.12, ash: 0.4 }, // once a battle is over: the wind, and what still burns
    time: { dusk: { crickets: 0.5 }, night: {}, predawn: { crickets: 0.45, city: 0.8 } },
    roofGain: 1.2, rainMetalBase: 0.15, canopy: 0.6, waterNear: 0.7, treesGain: 0.4, densityHum: 0.3,
    windFloor: 0.6, windRef: 40, exposed: 1.3, // on foot the wind is louder
    gain: 0.3, minGain: 0.002, fade: 1.2, dropAfter: 6, every: 0.25,
    // distant one-shots: where/when they happen (lists filter; absent = any; after: true: only once all is quiet after a battle, false: only until that is won), rate per minute, distance band (units)
    spots: {
      siren: {
        sample: 'siren', biomes: ['metro', 'township'], zones: ['city', 'town'], perMin: 1.2, dist: [2600, 5000], gain: 0.35, dur: 6,
        fadeIn: 1.5, rate: [0.92, 1.08],
      },
      crow: { sample: 'crowCaw', times: ['dusk', 'predawn'], notWeathers: ['storm', 'rain'], perMin: 2, dist: [500, 1800], gain: 0.3 },
      owl: {
        sample: 'owlHoot', times: ['night'], biomes: ['farmland', 'township'], zones: ['forest', 'farmstead', 'village'], perMin: 1,
        dist: [600, 1800], gain: 0.25,
      },
      bird: { sample: 'birdChirp', times: ['predawn'], notWeathers: ['storm', 'snow'], perMin: 4, dist: [300, 1200], gain: 0.18 },
      bell: {
        sample: 'bellToll', biomes: ['township', 'farmland'], zones: ['village', 'town'], times: ['predawn', 'dusk'], perMin: 0.4,
        dist: [2000, 3500], gain: 0.25, wet: 2,
      },
      smoulder: { sample: 'ironSettle', after: true, perMin: 6, dist: [250, 1200], gain: 0.3, rate: [0.7, 1.2] }, // iron that cools and settles
      war: { sample: ['blastTail', 'blastSub'], after: false, perMin: 1.5, dist: [5000, 9000], gain: 0.6, rate: [0.6, 0.9] },
      steam: { sample: 'steamBurst', biomes: ['industrial'], zones: ['industrial', 'mining'], perMin: 2.5, dist: [300, 1400], gain: 0.3 },
      plant: {
        sample: 'ironSettle', biomes: ['industrial', 'metro'], zones: ['industrial', 'ruins', 'mining'], perMin: 2, dist: [400, 1500], gain: 0.35,
        rate: [0.6, 1],
      },
    },
  },
  music: {
    bpm: 96, barsPerChord: 2, swing: 0.12,
    // D minor: i – VI – III – VII (midi: bass root, then pad tones); the colossus brings ♭II and the major V
    chords: [[38, 62, 65, 69], [34, 62, 65, 70], [41, 60, 65, 69], [36, 60, 64, 67]],
    bossChords: [[38, 62, 65, 69], [39, 63, 67, 70], [34, 62, 65, 70], [33, 61, 64, 69]],
    bells: [74, 77, 79, 81, 84, 86],
    layers: { pulse: 0.18, taiko: 0.3, hats: 0.45, fills: 0.55, drive: 0.62, snare: 0.68, strings: 0.72, horns: 0.82 },
    calm: 0.14,
    rise: 1.2, fall: 0.07, // intensity per s
    heat: {
      kill: 0.004, explosion: 0.03, hurt: 0.06, bossArrive: 0.6, wave: 0.3, surge: 0.15, assault: 0.3, chainBlast: 0.08, collapse: 0.03,
      extractArrive: 0.1, gateWarn: 0.12, lineFall: 0.6, lineBreak: 0.4, furnaceDown: 0.06, coreBared: 0.3, shieldDown: 0.3, baseAlert: 0.12, baseDown: 0.2,
    },
    stingGap: 3, // s: the same stinger twice within this plays once (extracted + missionWon)
    heatDecay: 0.1,
    horde: 0.8, // least threat while a horde is announced and coming
    fallBack: 0.55, // least threat while everybody falls back: hardly a machine is near, but this is no breather
    bossAdd: 0.35, lowArmourAdd: 0.6, lowArmourFrom: 0.45, // armour share below which the score rises
    padCut: [320, 2600], pad: 0.024, sub: [0.025, 0.065], choir: 0.028,
    gain: {
      bell: 0.1, string: 0.07, pluck: 0.085, taiko: 0.28, kick: 0.16, hat: 0.055, snare: 0.13, horn: 0.1, anvil: 0.07, gong: 0.2, braam: 0.42,
      cluster: 0.28,
    },
    // After the battle: a slow piece for a piano with felt on its hammers and low strings, in the key of the fight, quiet enough for the wind and the fires to be heard. bars: one chord each
    // (bass root, then pad tones), tune: [sixteenth, midi, loudness] over it; every second time round only the left hand and the strings play. left: the sixteenths of the
    // left hand, which goes through root, fifth and tones; over: s in which one score goes into the other; gain by instrument, pad: share of the pad of the fight
    after: {
      bpm: 54, over: 5, pad: 0.5, gain: { felt: 0.17, left: 0.085, string: 0.03, bell: 0.028 }, left: [0, 4, 8, 11],
      bars: [
        { chord: [38, 62, 65, 69], tune: [[0, 69, 0.8], [6, 74, 0.9], [12, 76, 0.7]] },
        { chord: [34, 62, 65, 70], tune: [[0, 77, 1], [10, 74, 0.6]] },
        { chord: [41, 60, 65, 69], tune: [[0, 72, 0.8], [6, 69, 0.7]] },
        { chord: [36, 60, 64, 67], tune: [[0, 67, 0.7], [8, 69, 0.5], [12, 67, 0.4]] },
        { chord: [43, 58, 62, 67], tune: [[0, 70, 0.8], [6, 74, 0.8], [12, 72, 0.6]] },
        { chord: [38, 62, 65, 69], tune: [[0, 69, 0.8], [10, 65, 0.5]] },
        { chord: [34, 58, 62, 65], tune: [[0, 65, 0.7], [6, 67, 0.6], [12, 69, 0.7]] },
        { chord: [33, 57, 61, 64], tune: [[0, 64, 0.7], [9, 61, 0.45]] },
      ],
    },
    held: 0.5, holdEase: 0.3, // share left of the score while the game is paused, time constant (s) of the change
    fadeIn: 2.5, fadeOut: 1.5, lookahead: 0.2, tick: 50,
  },
  // surge: one short call of the klaxon
  ui: { click: 0.22, hover: 0.08, choice: 0.16, code: 0.3, notify: 0.16, klaxon: 0.16, surge: { gain: 0.07, rate: 1.15, dur: 0.35 }, won: 0.14 },
} as const;
