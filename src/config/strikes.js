// Called-in support (strike codes) and the rules shared by every strike.
// Codes use U/D/L/R; no code is a prefix of another.
// Two families share the list. What helps steadily hits softer at once but stays for a good part of its own cooldown or is back in no time:
// strafe, napalm, both turrets, the shield, all of control and support. What bursts (cluster, barrage, airstrike, railgun, sunlance) pours
// everything out within seconds and is a long time coming back. In the time that a burst takes to return, a steady one should have done as much.
// Each strike has one job (JOBS) and something it is plainly bad at, so that every slot of a loadout is a different answer:
// role: its job in a word or two, desc: what it does, weak: what it is no good for, only where that decides the pick (cards draw the rest as pips).
// color: from STRIKE_COLORS below.
// Salvo kinds (barrage, carpet, strafe, airstrike, fire; planned in sim/salvo.js) drop `count` impacts, one every `interval` s. Two sorts:
// - All that falls from the ship covers the circle `spread` around the beacon.
// - What aircraft fly in to deliver (`jet`) runs from the beacon ahead along the throw, `length` far. jet: { lead: from how far before the beacon
//   they fly straight, past: how far beyond the lane they still do, craft: which plane (FX.strike.jet.craft) }. Their `delay` is most of the way in from the ship. rows: { n, gap, lag }: so many planes side by side, `gap` units apart, each dropping
//   `count` in a row of its own; every rank out from the middle comes `lag` s later (all ranks within one `interval`). width: how far a plane
//   scatters to the sides.
// stray: how far an impact strays from its place along the lane (steps); in a circle without it they fall anywhere, with it from the middle outward.
// fire: every canister bursts and leaves the ground within its `splash` burning, one sea of fire of `radius` in the end; where they overlap it burns no hotter.
// passes: { n, gap }: how often they go over it, and the seconds between two passes.
// split: { n, gap, fall, height, clear }: the rounds come packed, about `n` to a carrier, which opens over the middle of where they land, `height` units above the
//   ground and at least `clear` above a roof or a giant there, `fall` s before the first of them lands; the others follow every `gap` s. Each pass is one blow: its
//   rounds cover the whole area by themselves, within count × interval s.
import { T, worded } from '../text/index.js';

/** What a strike is for, in the order of the headings. Without a colour: on a card that is always the strike's own (STRIKE_COLORS). */
export const JOBS = worded({ sweep: {}, hold: {}, hunt: {}, control: {}, support: {} }, () => T.jobs);

/**
 * The colour of each strike: of its beacon, its mark on the ground, what falls, flies and shines for it, and its place in the HUD. The hue says
 * what it does, the shade which one it is; a new strike takes a shade within its group. Fire, smoke and blasts look like themselves whatever
 * called them (FX.explosion.tint). Saturated and not too light, because the film-like tone mapping pales whatever glows.
 * The orange-red of the swarm's lights stays theirs. Napalm alone is red: deeper than their danger marks, and drawn as a dashed line with
 * posts where those are filled and striped.
 */
export const STRIKE_COLORS = {
  // shells, bombs and rounds: yellow to orange, and red for the sea of fire
  strafe: '#ebdd04', cluster: '#a2da01', airstrike: '#ebb806', barrage: '#f29a05', napalm: '#dc0a16',
  // beams and precision shots: white to pale violet
  railgun: '#cfbbef', sunlance: '#ece5cc',
  // what stuns, slows or weakens: violet-blue to orchid
  emp: '#3436f9', stasis: '#7857f7', resonance: '#aa44e7',
  // what lands on our side: the sky blue of the allies, supplies leaning to green
  sentry: '#78e1ca', rocketSentry: '#2696f4', shield: '#50bdf1', squad: '#69a9f2', wing: '#10d6f0', mechdrop: '#a6e1ed', resupply: '#37ee8c',
};

export const STRIKES = worded({
  // ---- sweep: many small machines at once; the wider, the longer the wait
  strafe: {
    job: 'sweep', color: STRIKE_COLORS.strafe, code: ['R', 'R', 'D'],
    cooldown: 30, delay: 3, kind: 'strafe', count: 24, passes: { n: 3, gap: 0.55 }, length: 1100, width: 280, interval: 0.041, stray: 0.8,
    // ap: light shells only (levels 0 and 1), which a run clears on any difficulty; off all others it bounces
    damage: 110, ap: 2, splash: 100, friendlyFrac: 0.05, jet: { lead: 900, past: 450, craft: 'fighter' }, unlocked: true,
  },
  cluster: {
    job: 'sweep', color: STRIKE_COLORS.cluster, code: ['D', 'R', 'R', 'U'],
    cooldown: 48, delay: 1.8, kind: 'carpet', count: 26, passes: { n: 4, gap: 1.05 }, spread: 470, interval: 0.012, stray: 0.5,
    split: { n: 2, gap: 0.01, fall: 0.24, height: 520, clear: 200 },
    damage: 100, ap: 3, splash: 125, friendlyFrac: 0.03, unlocked: false, cost: 45,
  },
  barrage: {
    job: 'sweep', color: STRIKE_COLORS.barrage, code: ['D', 'U', 'R', 'D'],
    cooldown: 105, delay: 2.5, kind: 'barrage', count: 138, spread: 600, interval: 0.13,
    damage: 240, ap: 5, splash: 125, friendlyFrac: 0.06, unlocked: true,
  },
  // ---- hold: a place that stays shut for a long time
  napalm: {
    job: 'hold', color: STRIKE_COLORS.napalm, code: ['D', 'L', 'U', 'D'],
    cooldown: 95, delay: 1.5, kind: 'fire', count: 28, spread: 355, interval: 0.08, stray: 0.5,
    damage: 180, ap: 4, splash: 105, friendlyFrac: 0.03, radius: 460, life: 25, dps: 40, wreck: 0.43, // burns trees, hay and fences down
    unlocked: false, cost: 65,
  },
  sentry: {
    job: 'hold', color: STRIKE_COLORS.sentry, code: ['D', 'U', 'R', 'R'],
    cooldown: 70, delay: 2.0, kind: 'sentry', gun: 'gun', ammo: 2700, hp: 6000, rate: 36, damage: 13, pierce: 0, ap: 3, range: 660,
    dropDamage: 250, dropRadius: 90, unlocked: true,
  },
  shield: {
    job: 'hold', color: STRIKE_COLORS.shield, code: ['D', 'U', 'U', 'D'],
    cooldown: 80, delay: 0.8, kind: 'shield', radius: 240, life: 60, guard: 0.5, // share of any hit that still reaches a machine inside
    unlocked: false, cost: 40,
  },
  // ---- hunt: few targets, thick armour
  airstrike: {
    job: 'hunt', color: STRIKE_COLORS.airstrike, code: ['U', 'R', 'D', 'D'],
    cooldown: 65, delay: 3.4, kind: 'airstrike', count: 7, rows: { n: 2, gap: 150, lag: 0.06 }, length: 900, interval: 0.17, stray: 0.2,
    damage: 1400, ap: 7, splash: 190, friendlyFrac: 0.08, jet: { lead: 1000, past: 450, craft: 'bomber' }, unlocked: false, cost: 60,
  },
  railgun: {
    job: 'hunt', color: STRIKE_COLORS.railgun, code: ['R', 'U', 'D', 'D', 'R'],
    cooldown: 60, delay: 1.4, kind: 'rail', shots: 3, gap: 0.5, radius: 70, seek: 450, damage: 2600, ap: 8, // damage: of each shot
    unlocked: false, cost: 70,
  },
  rocketSentry: {
    job: 'hunt', color: STRIKE_COLORS.rocketSentry, code: ['D', 'U', 'R', 'L'],
    cooldown: 85, delay: 2.2, kind: 'sentry', gun: 'rocket', ammo: 100, hp: 4500, rate: 1.4, damage: 280, splash: 80, ap: 5, prefers: 3,
    source: 'rocketSentry', rocketSpeed: 800, range: 1050, dropDamage: 250, dropRadius: 90, unlocked: false, cost: 55,
  },
  // seek: how far from where it stands it looks for the biggest machine, of the kinds with `least` hp or more; follow: how fast it moves;
  // shares of its dps: allyFrac on allies, wreck on buildings, wear on a shield
  sunlance: {
    job: 'hunt', color: STRIKE_COLORS.sunlance, code: ['D', 'D', 'U', 'L', 'R'],
    cooldown: 240, delay: 2.6, kind: 'lance', life: 14, radius: 90, seek: 600, least: 1000, follow: 220,
    dps: 2100, ap: 7, allyFrac: 0.11, wreck: 0.3, wear: 0.5,
    unlocked: false, story: true,
  },
  // ---- control: hardly a scratch, but the swarm stops, slows or opens up, long enough to be worth more than a bombardment on the same ground.
  // A boss is held for `bossHold` s and slowed to `bossSlow` × its speed only, so that nothing pins it down for good
  emp: {
    job: 'control', color: STRIKE_COLORS.emp, code: ['U', 'R', 'L', 'D'],
    cooldown: 40, delay: 0.6, kind: 'emp', radius: 540, life: 15, bossHold: 4, damage: 60, ap: 6,
    unlocked: false, cost: 40,
  },
  stasis: {
    job: 'control', color: STRIKE_COLORS.stasis, code: ['L', 'R', 'U', 'D'],
    cooldown: 75, delay: 1.0, kind: 'field', radius: 520, life: 60, slow: 0.15, bossSlow: 0.55, unlocked: false, cost: 45,
  },
  resonance: {
    job: 'control', color: STRIKE_COLORS.resonance, code: ['U', 'U', 'D', 'U'],
    cooldown: 90, delay: 0.8, kind: 'resonance', radius: 520, life: 35, slow: 0.45, bossSlow: 0.65, unlocked: false, story: true,
  },
  // ---- support
  resupply: {
    job: 'support', color: STRIKE_COLORS.resupply, code: ['D', 'D', 'U', 'R'],
    cooldown: 90, delay: 1.8, kind: 'resupply', radius: 210, life: 50,
    dropDamage: 250, dropRadius: 90, unlocked: true,
  },
  squad: {
    job: 'support', color: STRIKE_COLORS.squad, code: ['U', 'L', 'D', 'R'],
    cooldown: 120, delay: 2.2, kind: 'squad', force: { trooper: 16, launcher: 4, walker: 2 },
    // pods land podGap s apart, podSpread around the beacon;
    // machines step out onto a ring
    pods: 4, podGap: 0.3, podSpread: 130, ring: 40, friendlyFrac: 0.1,
    dropDamage: 250, dropRadius: 90, unlocked: true,
  },
  wing: {
    job: 'support', color: STRIKE_COLORS.wing, code: ['U', 'R', 'U', 'L'],
    cooldown: 60, delay: 0.6, kind: 'wing', craft: 6, life: 20, range: 560, rate: 14, damage: 20, ap: 1, pierce: 1, unlocked: false, cost: 45,
  },
  mechdrop: {
    job: 'support', color: STRIKE_COLORS.mechdrop, code: ['D', 'U', 'L', 'D', 'U'],
    cooldown: 0, delay: 2.6, kind: 'mechdrop', dropDamage: 600, dropRadius: 110, unlocked: true, special: true,
  },
}, () => T.strikes);

/** What a level of an upgrade costs (parts). */
export const STRIKE_LEVELS = { costs: [15, 25, 40] };

const percent = (per) => `${per > 0 ? '+' : ''}${Math.round(per * 100)}%`;
/** Each level adds the share `per` of the starting value; at(def, k) gives the fields that change at k times that value. */
const growth = (trait, per, at) => ({ trait, step: percent(per), at: (def, level) => at(def, 1 + per * level) });
const widens = (per) => growth('radius', per, ({ radius }, k) => ({ radius: radius * k }));
const lasts = (per) => growth('life', per, ({ life }, k) => ({ life: life * k }));
const hits = (per) => growth('power', per, ({ damage }, k) => ({ damage: damage * k }));

/**
 * What upgrades do to each strike: one trait, the one it is picked for. Its job, its penetration and what it is bad at stay, so that
 * none becomes the answer to everything. {trait (its words: T.growth), step (what the card says a level adds, as its words take it), at(def, level): the fields that change}.
 */
export const STRIKE_GROWTH = {
  strafe: growth('wait', -0.15, ({ cooldown }, k) => ({ cooldown: Math.round(cooldown * k) })),
  cluster: growth('area', 0.2, ({ spread, count, interval }, k) => ({ spread: spread * Math.sqrt(k), count: Math.round(count * k), interval: interval / k })), // of the area: as dense, as long
  barrage: growth('life', 0.2, ({ count }, k) => ({ count: Math.round(count * k) })),
  napalm: lasts(0.2),
  sentry: growth('power', 0.25, ({ rate, ammo }, k) => ({ rate: rate * k, ammo: Math.round(ammo * k) })), // of the rate: it shoots faster for as long
  shield: widens(0.2),
  airstrike: { trait: 'rows', step: '+1', at: ({ rows }, level) => ({ rows: { ...rows, n: rows.n + level } }) },
  railgun: hits(0.25),
  rocketSentry: hits(0.2),
  sunlance: lasts(0.2),
  emp: widens(0.15),
  stasis: widens(0.15),
  resonance: widens(0.15),
  resupply: widens(0.2),
  squad: { trait: 'squad', step: '+6', at: ({ force: { trooper, launcher, walker } }, level) => ({ force: { trooper: trooper + 4 * level, launcher: launcher + level, walker: walker + level } }) },
  wing: { trait: 'craft', step: ['+2', '+4'], at: ({ craft, life }, level) => ({ craft: craft + 2 * level, life: life + 4 * level }) }, // more of them soon run short of targets, so they also stay longer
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
  allyFieldFrac: 0.35, // share of a field's dps that allies take, where the strike has no allyFrac
  stunRefresh: 0.25, // stun kept on enemies while inside an EMP (a boss only for the strike's bossHold)
  bare: { levels: 3, time: 0.4 }, // inside a resonance area: armour levels lost; lasts `time` s after leaving
  scorchEvery: 0.1, // s between scorch decals under the lance
  // Turrets: barrels take spinUp / spinDown s, fire once past fireAt of full speed and reach the full rate with it. They swing at
  // turnRate rad/s and shoot at what is within aimTol of the barrels; the next target is the nearest, one behind them counting
  // `swing` × farther, one with less armour than a turret `prefers` `beneath` × farther. muzzle: how far ahead and how high the rounds leave; cover lower than `over` is no cover. radius: how near a machine
  // comes to hit it. maxCalled: turrets of the player's that stand at once, the oldest makes room. idle: s between looks of a town's gun. tilt: how far down and up a gun goes (radians).
  sentry: {
    spinUp: 0.7, spinDown: 1.8, fireAt: 0.35, turnRate: 5, aimTol: 0.14, swing: 0.9, beneath: 4, retarget: 0.35, look: 0.1, idle: 0.4, over: 18,
    radius: 16, maxCalled: 4, tilt: [-0.6, 1.1],
    gun: { ahead: 36, height: 25, bulletSpeed: 1500, spread: 0.05, knock: 30, radius: 4 },
    rocket: { ahead: 11, height: 24, spread: 0.05, knock: 200, radius: 6 },
    light: { ahead: 25, height: 22, bulletSpeed: 1400, spread: 0.07, knock: 20, radius: 4 }, // the town's
  },
  // Flying escorts. They come `gap` s apart, take `arrive` s from the ship and `leave` s back. Around the player each keeps its slot:
  // [angle off the view, distance, height above the eyes], out of the middle of the view; the ring turns after the view at `swing` (1/s)
  // and comes nearer in `tries` steps where a tower is in its place, `clear` over it at last. spring, damp: how tightly they hold it, at
  // most `fastest`; drift: share of the player's own speed they take over, eased by `ease` (1/s). radius: room around one, `room`: around
  // the player's eyes. Targets: the nearest to the player, one in the air counting `airborne` × as far, one that another escort is on
  // `taken` ×, one within `steep` of right below, whose back is plated, `plated` ×; one that the rounds in the air will see to is left alone
  // for `passed` s.
  wing: {
    gap: 0.35, arrive: 2.8, leave: 4.5, swing: 1.6, clear: 14, tries: 4, radius: 16, room: 55,
    spring: 9, damp: 5.5, fastest: 1100, drift: 0.8, ease: 5,
    // one slot for each that upgrades can bring
    slots: [[0.75, 125, 42], [-0.75, 125, 42], [2.7, 95, 62], [-2.7, 95, 62], [1.6, 120, 78], [-1.6, 120, 78], [1.1, 185, 100], [-1.1, 185, 100], [2.2, 180, 105], [-2.2, 180, 105], [1.65, 215, 130], [-1.65, 215, 130]],
    airborne: 0.35, taken: 1.7, passed: 0.5, steep: 45, plated: 4, look: 0.12, retarget: 0.4, turnRate: 6, aimTol: 0.16, over: 24,
    gun: { ahead: 14, below: 11, bulletSpeed: 1500, spread: 0.045, knock: 25, radius: 4 },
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
