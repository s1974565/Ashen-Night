// Core game constants: player, fairness rules, difficulty, free-play perks.

export const GAME = {
  title: '잿빛 밤',
  subtitle: 'ASHEN NIGHT',
  version: '0.13.0',
  saveKey: 'ashen-night-save-v2',
  fixedDt: 1 / 60, // simulation step (s)
  maxStepsPerFrame: 5,
  maxFrame: 0.1, // s of real time one frame may stand for
  endDelay: 2.2, // s the scene goes on after the last moment of a mission
};

export const DIFFICULTY = {
  story: { label: '이야기', enemyHp: 0.7, enemyDmg: 0.5, count: 0.75, cooldown: 0.8, reinforce: 4 },
  normal: { label: '보통', enemyHp: 1, enemyDmg: 1, count: 1, cooldown: 1, reinforce: 2 },
  hard: { label: '고난', enemyHp: 1.25, enemyDmg: 1.35, count: 1.25, cooldown: 1.1, reinforce: 1 },
};

/** Fair-death rules: no single hit takes more than a share of max HP. */
export const FAIRNESS = {
  maxHitFracMech: 0.28,
  maxHitFracPilot: 0.4,
  contactIFrames: 0.3, // seconds of immunity after taking contact damage
  hitIFrames: 0.12, // and after any other hit
  ejectIFrames: 2.2,
  dropIFrames: 1.5,
  minTelegraph: 0.7, // no enemy area attack lands sooner than this after it is shown
  friendlyFireFrac: 0.2, // own strikes deal at most this share of max HP per hit to the player (a strike of many shells sets its own friendlyFrac)
};

/** How hurt the player is, by the share of health left, mech and pilot alike (core/health.js): the edge of the view, the bar and the alarm follow. */
export const HEALTH_STAGES = {
  below: [0.55, 0.35, 0.18], // damaged, low, critical
  spare: 0.03, // a stage ends only this far above its limit, so it does not flicker there
};

export const PLAYER = {
  mech: {
    radius: 26,
    speed: 235,
    accel: 1600,
    hp: 600,
    regenDelay: 4, // s without damage before armour regenerates
    regenRate: 12, // hp/s
    // units/s off the ground; gravity on the way up and down (units/s²); air: share of the ground's grip in the air; crush: tier of
    // obstacle a landing breaks (config/maps.js). Rises 41, a second in the air: over everything up to 45, not onto a shop
    jump: { speed: 160, gravity: 300, fall: 420, air: 0.6, crush: 1 },
    pushed: 0.35, // share of a blow's knock it is moved by
    // a dash through light machines (mass <= shove.maxMass) bowls them over; a heavier body stops the dash dead
    dash: { speed: 760, time: 0.22, cooldown: 2.4, iFrames: 0.3,
      shove: { maxMass: 3.2, reach: 10, damage: 45, ap: 4, knock: 520, stun: 0.55, maxHits: 24, blockKnock: 160 } },
    // scatter: width of the square they land in
    rockets: { count: 8, damage: 110, ap: 5, splash: 125, scatter: 170, speed: 760, cooldown: 5, interval: 0.07, knock: 160, radius: 6 },
  },
  pilot: {
    radius: 12,
    speed: 290,
    accel: 2200,
    hp: 130,
    regenDelay: 5,
    regenRate: 6,
    jump: { speed: 165, gravity: 420, fall: 560, air: 0.6, crush: 0 }, // rises 31: over everything up to 35
    pushed: 1,
    dash: { speed: 820, time: 0.2, cooldown: 1.6, iFrames: 0.35 },
    gun: { rate: 18, damage: 9, ap: 1, speed: 1000, spread: 0.09, range: 560, radius: 3, knock: 7 },
  },
  // what both share. step: how far above the feet a top still counts as footing; tallest: nothing higher ever does; climb: units/s
  // up or down such a step; buffer: s a press counts before the feet are down; tread: share of the radius that breaks what is
  // under it; low: a dash shoves and crushes only with the feet below this
  jump: { step: 4, tallest: 64, climb: 120, buffer: 0.12, tread: 0.95, low: 16 },
  mechRecall: { base: 22, perKill: 0.25 }, // seconds to refill, seconds removed per kill
  // when the pilot falls, a fresh mech is dropped from orbit while reinforcements last (shared per night)
  reinforce: { delay: 3, damage: 500, ap: 7, radius: 150, knock: 700 },
  eject: { radius: 220, damage: 48, ap: 4, knock: 420 }, // the charge that throws the pilot clear shoves the swarm away for a moment
  stride: { mech: 78, pilot: 46 }, // walk distance per footstep event
  // first-person sight: the camera eye (renderer) and the gun muzzles sit this high above the ground; shots fly from the
  // muzzles to whatever the crosshair ray from the eye meets first (enemy, cover or ground), so they land where you look
  eye: { mech: 44, pilot: 17 },
  muzzle: { mech: 34, pilot: 14, side: 12, ahead: 32 }, // height, sideways offset of the twin guns, distance ahead of the hull
  aim: { step: 20, refine: 6, lean: 6, flyerLean: 14 }, // ray march step / refinement; vertical hit slack (flyers get more)
  // a thrown beacon: how far, how fast over the ground and never quicker than minFlight s; its arc peaks at `rise` of the distance, within `apex`
  beacon: { range: 900, speed: 950, minFlight: 0.45, rise: 0.2, apex: [36, 170] },
};

/**
 * How a blast deals out its damage (sim/combat/explosions.js explode): full in the middle, `falloff` of it lost at the rim. `body`:
 * share of a machine's radius that has to be inside.
 */
export const EXPLOSION = {
  knock: 260, // of a blast that names none
  falloff: 0.5,
  body: 0.5, // it reaches a body this share of its radius deep
  touch: 12, // and any body, however large, that it goes off right beside
  reach: 90, // extra query radius so large enemies on the rim are found
  player: { knock: 300 }, // friendly fire
  ally: { knock: 200, reach: 10 },
  structureFrac: 0.5, // share that a building takes
  bigFrom: 100, // radius from which the effects treat it as a big one
  scorch: { from: 30, size: 0.8 }, // blasts wider than `from` leave a mark, `size` × their radius
};

/**
 * Free-play perks (world.perks), one picked from PICKS.count offers at each breather (sim/perks.js applyPerk).
 * Levels stack multiplicatively; `max` caps how often a perk can be offered.
 */
export const PERKS = {
  cannon: { name: '과급 포신', desc: '주무기 피해 +15%', max: 3, per: 0.15 },
  feeder: { name: '고속 급탄기', desc: '주무기 연사 +12%', max: 3, per: 0.12 },
  rockets: { name: '로켓 포드 증설', desc: '로켓 +2발', max: 3, per: 2 },
  uplink: { name: '궤도 우선권', desc: '폭격 대기 -12%', max: 3, per: 0.12 },
  plating: { name: '추가 장갑판', desc: '최대 장갑 +15%, 즉시 수리', max: 3, per: 0.15 },
  squad: { name: '경기갑 증편', desc: '경기갑 4대 합류, 기계 분대 +3대', max: 3, ally: 'trooper', join: 4, per: 3, ring: 60 },
  servo: { name: '서보 강화', desc: '이동 속도 +8%, 돌진 대기 -20%', max: 2, speed: 0.08, dash: 0.2 },
  scope: { name: '정밀 조준기', desc: '약점 피해 +35%', max: 2, per: 0.35 },
  reserve: { name: '예비 기갑', desc: '증원 +1', max: 2, per: 1 },
};
export const PICKS = { count: 3 };

export const LOADOUT_SLOTS = 4; // chosen strikes, plus mech drop which is always available

export const STRUCTURES = {
  generator: { name: '발전소', radius: 70, hp: 4500 },
  clinic: { name: '진료소', radius: 64, hp: 4500 },
  relay: { name: '중계탑', radius: 40, hp: 2000 },
  truck: { name: '피난 차량', radius: 30, hp: 800, speed: 46, swarm: { reach: 80, count: 4, slow: 0.5 } }, // slowed by more than count enemies within reach
  core: { name: '군체 핵', radius: 90, hp: 6000 },
};

/** Work between two yields of the simulation's step generators (core/tasks.js), about a millisecond each. */
export const SLICE = { rows: 4, nodes: 400, segments: 16, obstacles: 64, navCells: 1024 };
