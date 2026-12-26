// Called-in support (strike codes) and the rules shared by every strike.
// Codes use U/D/L/R; no code is a prefix of another.
// Each strike has one job (JOBS) and something it is plainly bad at, so that every slot of a loadout is a different answer:
// role: its job in a word or two, desc: what it does, weak: what it is no good for, only where that decides the pick (cards draw the rest as pips).
// color: a strike's own, in the air (shells, bombs, tracers, trails, beams), in its flashes and sparks, on the ground and in the HUD. Told apart
// at a glance and never the swarm's red or orange-red; saturated, because the film-like tone mapping pales whatever glows.
// Salvo kinds (barrage, carpet, strafe, airstrike) drop `count` impacts, one every `interval` s: `spread` scatters them in a circle,
// otherwise they run `length` along the throw direction, each straying from its place in the row by up to half of `stray` steps.
// passes: { n, gap }: how often they go over it, and the seconds between two passes.

/** What a strike is for. The colour is that of its heading and its pill. */
export const JOBS = {
  sweep: { name: '쓸어버리기', color: '#ffd05a' },
  hold: { name: '길목 막기', color: '#ff9a3c' },
  hunt: { name: '큰 적 잡기', color: '#c8a4ff' },
  control: { name: '발 묶기', color: '#5cb4ff' },
  support: { name: '돕기', color: '#8cf59a' },
};

export const STRIKES = {
  // ---- sweep: many small machines at once; the wider, the longer the wait
  strafe: {
    job: 'sweep', color: '#ffe81a', name: '기총 소사', role: '빠른 청소', desc: '던진 방향으로 세 번 훑고 지나가요', weak: '두꺼운 껍데기', code: ['R', 'R', 'D'],
    cooldown: 16, delay: 0.6, kind: 'strafe', count: 24, passes: { n: 3, gap: 0.55 }, length: 1100, width: 230, interval: 0.041, stray: 0.8,
    damage: 50, ap: 2, splash: 65, friendlyFrac: 0.06, jet: { lead: 1300 }, unlocked: true,
  },
  cluster: {
    job: 'sweep', color: '#5cff1f', name: '집속탄', role: '무리 지우기', desc: '긴 띠를 네 번 거듭 뒤덮어요', weak: '두꺼운 껍데기', code: ['D', 'R', 'R', 'U'],
    cooldown: 55, delay: 1.8, kind: 'carpet', count: 26, passes: { n: 4, gap: 0.6 }, length: 1500, width: 440, interval: 0.055, stray: 0.8,
    damage: 100, ap: 3, splash: 125, friendlyFrac: 0.07, unlocked: false, cost: 45,
  },
  barrage: {
    job: 'sweep', color: '#ff9d00', name: '포화', role: '지역 포격', desc: '넓은 땅에 포탄을 쏟아부어요', code: ['D', 'U', 'R', 'D'],
    cooldown: 120, delay: 2.5, kind: 'barrage', count: 138, spread: 600, interval: 0.13,
    damage: 240, ap: 5, splash: 125, friendlyFrac: 0.06, unlocked: true,
  },
  // ---- hold: a place that stays shut for a long time
  napalm: {
    job: 'hold', color: '#ff7d66', name: '네이팜', role: '불바다', desc: '들어서는 무리를 태워요', weak: '돌격기', code: ['D', 'L', 'U', 'D'],
    cooldown: 110, delay: 2.0, kind: 'fire', radius: 270, life: 45, dps: 60, ap: 4, wreck: 0.2, // burns trees, hay and fences down
    unlocked: false, cost: 65,
  },
  sentry: {
    job: 'hold', color: '#8ff5c0', name: '개틀링 포탑', role: '작은 적 포탑', desc: '자리를 지키며 쉬지 않고 쏴요', weak: '두꺼운 껍데기', code: ['D', 'U', 'R', 'R'],
    cooldown: 80, delay: 2.0, kind: 'sentry', gun: 'gun', ammo: 2000, hp: 1600, rate: 45, damage: 9, pierce: 0, ap: 3, range: 660,
    dropDamage: 250, dropRadius: 90, unlocked: true,
  },
  shield: {
    job: 'hold', color: '#66ccff', name: '방어막', role: '포격 막기', desc: '날아오는 탄과 포격을 막아요', weak: '걸어 들어오는 적', code: ['D', 'U', 'U', 'D'],
    cooldown: 70, delay: 0.8, kind: 'shield', radius: 200, life: 30, unlocked: false, cost: 40,
  },
  // ---- hunt: few targets, thick armour
  airstrike: {
    job: 'hunt', color: '#a640ff', name: '폭격기', role: '장갑 깨기', desc: '세 대가 대형 폭탄을 줄지어 떨궈요', weak: '흩어진 무리', code: ['U', 'R', 'D', 'D'],
    cooldown: 75, delay: 1.2, kind: 'airstrike', count: 3, passes: { n: 3, gap: 1.1 }, length: 640, width: 0, interval: 0.224, stray: 0.4,
    damage: 780, ap: 7, splash: 180, friendlyFrac: 0.08, jet: { lead: 1500 }, unlocked: false, cost: 60,
  },
  railgun: {
    job: 'hunt', color: '#cff6ff', name: '레일포', role: '거물 저격', desc: '근처의 가장 큰 적을 찾아 꿰뚫어요', weak: '무리', code: ['R', 'U', 'D', 'D', 'R'],
    cooldown: 70, delay: 1.4, kind: 'rail', radius: 60, seek: 320, damage: 2600, ap: 8, bossMult: 2, bigRadius: 40, unlocked: false, cost: 70,
  },
  rocketSentry: {
    job: 'hunt', color: '#9db0ff', name: '로켓 포탑', role: '장갑 포탑', desc: '두꺼운 적부터 골라 로켓을 쏴요', weak: '작은 무리', code: ['D', 'U', 'R', 'L'],
    cooldown: 100, delay: 2.2, kind: 'sentry', gun: 'rocket', ammo: 70, hp: 1200, rate: 1.1, damage: 280, splash: 80, ap: 5, prefers: 3,
    rocketSpeed: 800, range: 1050, dropDamage: 250, dropRadius: 90, unlocked: false, cost: 55,
  },
  sunlance: {
    job: 'hunt', color: '#ffe9a8', name: '태양창', role: '궤도 광선', desc: '조준점을 따라가며 거상도 녹여요', weak: '흩어진 무리', code: ['D', 'D', 'U', 'L', 'R'],
    cooldown: 130, delay: 2.6, kind: 'lance', life: 14, radius: 90, dps: 650, ap: 7, follow: 220, wreck: 1, // carves through buildings
    unlocked: false, story: true,
  },
  // ---- control: hardly a scratch, but the swarm stops, slows or opens up
  emp: {
    job: 'control', color: '#2673ff', name: '전자기탄', role: '순간 정지', desc: '적도 가시탑도 멈추고 날벌레는 떨어져요', weak: '거상', code: ['U', 'R', 'L', 'D'],
    cooldown: 40, delay: 0.6, kind: 'emp', radius: 400, life: 5, damage: 60, ap: 6,
    bonus: { flyer: 4, reaver: 2.5 }, unlocked: false, cost: 40,
  },
  stasis: {
    job: 'control', color: '#00e0c6', name: '정지장', role: '오래 늦추기', desc: '안에 든 적이 기어가듯 느려져요', code: ['L', 'R', 'U', 'D'],
    cooldown: 75, delay: 1.0, kind: 'field', radius: 360, life: 30, slow: 0.22, unlocked: false, cost: 45,
  },
  resonance: {
    job: 'control', color: '#ff66e0', name: '공명', role: '껍데기 열기', desc: '장갑이 얇아져 피해를 더 받아요', code: ['U', 'U', 'D', 'U'],
    cooldown: 90, delay: 0.8, kind: 'resonance', radius: 520, life: 10, slow: 0.45, unlocked: false, story: true,
  },
  // ---- support
  resupply: {
    job: 'support', color: '#a6ffb8', name: '보급 기지', role: '수리와 충전', desc: '원 안에서 고치고 빨리 충전해요', code: ['D', 'D', 'U', 'R'],
    cooldown: 90, delay: 1.8, kind: 'resupply', radius: 190, life: 30,
    dropDamage: 250, dropRadius: 90, unlocked: true,
  },
  squad: {
    job: 'support', color: '#7ab8ff', name: '기계 분대', role: '아군 합류', desc: '경기갑과 포격 기갑이 함께 싸워요', weak: '큰 적', code: ['U', 'L', 'D', 'R'],
    cooldown: 140, delay: 2.2, kind: 'squad', force: { trooper: 6, launcher: 2 },
    pods: 2, podGap: 0.35, podSpread: 110, ring: 40, friendlyFrac: 0.1, // pods land podGap s apart, podSpread around the beacon; machines step out onto a ring
    dropDamage: 250, dropRadius: 90, unlocked: true,
  },
  mechdrop: {
    job: 'support', color: '#ffe066', name: '기갑 낙하', role: '새 기체', desc: '사출된 뒤 게이지가 차면 불러요', code: ['D', 'U', 'L', 'D', 'U'],
    cooldown: 0, delay: 2.6, kind: 'mechdrop', dropDamage: 600, dropRadius: 110, unlocked: true, special: true,
  },
};

/** What a level of an upgrade costs (parts), and how many levels the modes beside the story hand out for free. */
export const STRIKE_LEVELS = { costs: [15, 25, 40], free: 4 };

const percent = (per) => `${per > 0 ? '+' : ''}${Math.round(per * 100)}%`;
/** Each level adds the share `per` of the starting value; at(def, k) gives the fields that change at k times that value. */
const growth = (trait, per, at) => ({ trait, step: percent(per), at: (def, level) => at(def, 1 + per * level) });
const lasts = (per) => growth('지속', per, ({ life }, k) => ({ life: life * k }));
const hits = (per) => growth('화력', per, ({ damage }, k) => ({ damage: damage * k }));

/**
 * What upgrades do to each strike: one trait, the one it is picked for. Its job, its penetration and what it is bad at stay, so that
 * none becomes the answer to everything. {trait, step (what the card says a level adds), at(def, level): the fields that change}.
 */
export const STRIKE_GROWTH = {
  strafe: growth('대기', -0.12, ({ cooldown }, k) => ({ cooldown: Math.round(cooldown * k) })),
  cluster: growth('폭', 0.2, ({ width, count, interval }, k) => ({ width: width * k, count: Math.round(count * k), interval: interval / k })), // as dense, as long
  barrage: growth('지속', 0.2, ({ count }, k) => ({ count: Math.round(count * k) })),
  napalm: lasts(0.2),
  sentry: growth('탄약', 0.25, ({ ammo }, k) => ({ ammo: Math.round(ammo * k) })),
  shield: lasts(0.25),
  airstrike: hits(0.2),
  railgun: hits(0.25),
  rocketSentry: hits(0.2),
  sunlance: lasts(0.2),
  emp: growth('반경', 0.12, ({ radius }, k) => ({ radius: radius * k })),
  stasis: lasts(0.25),
  resonance: lasts(0.3),
  resupply: lasts(0.25),
  squad: { trait: '경기갑', step: '+2대', at: ({ force }, level) => ({ force: { ...force, trooper: force.trooper + 2 * level } }) },
};

/** What the first night takes along; whatever else is unlocked waits for the next one. */
export const FIRST_LOADOUT = ['strafe', 'barrage', 'sentry', 'squad'];

/** Tuning shared by every strike (sim/calls.js). */
export const STRIKE_RULES = {
  // entering a code (s): time for the next arrow; the same after a wrong arrow that was taken as the first of a new try, short so that
  // a player who saw the mistake starts from nothing; how long the tray shows a mistake
  entry: { patience: 2.5, retry: 0.5, failFlash: 0.35 },
  edgeMargin: 20, // beacons land at least this far inside the arena
  fieldReach: 90, // extra query radius so large enemies on an area's rim are found
  salvoKnock: 320,
  railKnock: 700,
  podAp: 6, // of everything that drops from orbit
  podKnock: 300,
  bigPodKnock: 600,
  podSearch: { step: 20, reach: 700 }, // a pod steers to the nearest open ground this far around its beacon
  mechPickupRadius: 70,
  allyTick: 0.25, // s between damage ticks on allies standing in friendly fire or the lance
  allyFieldFrac: 0.35, // share of a field's dps that allies take
  stunRefresh: 0.25, // stun kept on enemies while inside an EMP
  bare: { levels: 3, mult: 1.5, time: 0.4 }, // inside a resonance area: armour levels lost, damage taken ×; lasts `time` s after leaving
  scorchEvery: 0.1, // s between scorch decals under the lance
  // Turrets: barrels take spinUp / spinDown s, fire once past fireAt of full speed and reach the full rate with it. They swing at
  // turnRate rad/s and shoot at what is within aimTol of the barrels; the next target is the nearest, one behind them counting
  // `swing` × farther, one with less armour than a turret `prefers` `beneath` × farther. muzzle: how far ahead and how high the rounds leave; cover lower than `over` is no cover. radius: how near a machine
  // comes to hit it. maxCalled: turrets of the player's that stand at once, the oldest makes room. idle: s between looks of a town's gun.
  sentry: {
    spinUp: 0.7, spinDown: 1.8, fireAt: 0.35, turnRate: 5, aimTol: 0.14, swing: 0.9, beneath: 4, retarget: 0.35, look: 0.1, idle: 0.4, over: 18,
    radius: 16, maxCalled: 4,
    gun: { ahead: 36, height: 25, bulletSpeed: 1500, spread: 0.05, knock: 30, radius: 4 },
    rocket: { ahead: 11, height: 24, spread: 0.05, knock: 200, radius: 6 },
    light: { ahead: 25, height: 22, bulletSpeed: 1400, spread: 0.07, knock: 20, radius: 4 }, // the town's
  },
  // What a supply station does each second to those inside. repair: share of full armour; rockets, strikes, recall: how many times
  // faster they recharge (its own cooldown does not); boost: cannon damage ×, for `afterglow` s after leaving too
  station: { repair: 0.1, allyRepair: 0.12, rockets: 4, strikes: 2.5, recall: 4, boost: 1.6, afterglow: 8 },
};

/**
 * How explosions and falling things wreck the map (sim/combat.js). Obstacle hp, bullet/blast factors, fuses and topple
 * lengths per kind are terrain's OBSTACLE_TUNING (config/maps.js); these are the sim-side reactions.
 */
export const DESTRUCTION = {
  hitEventGap: 0.15, // s between obstacleHit events for the same obstacle
  maxPending: 48, // chain reactions queued at once (more links just collapse)
  chainAp: 5, // fuel tanks and cars
  chainKnock: 420,
  topple: { time: 0.9, width: 30, damage: 260, ap: 6, knock: 380, obstacleDamage: 500, playerFrac: 0.6 },
  envOwner: 'env', // kill credit for chain blasts, falling towers and lightning
  dashCrush: 1, // a mech dash smashes obstacles up to this OBSTACLE_TUNING crush tier (fences, crates, cars, bushes)
};
