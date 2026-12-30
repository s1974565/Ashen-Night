import * as pigment from '../../theme/effects.ts';
import type { Catalog, Tuning } from '../records.ts';
// Allied machines, their squad AI tuning and the allied forces of each night. Nobody on the field is human: the light ones are
// old guard machines and unmanned mechs from orbit.
// Weapons: `rocket` units fire splash rockets at the target's position, the rest fire bullets. Every unit fires in bursts
// from a magazine (`mag`, `reload` s) at `rate` shots/s inside a burst, with `burstGap` s between bursts.
// Sizes: 1 unit = 10 cm (see config/combat/enemies.ts).
// Many weak rounds, those of the light ones at a shorter reach than the player's: one machine alone is soon overrun, a line of them holds a crowd
// off while the player's guns do the heavy work. Kill share is very sensitive to numbers: check test/dev-firepower.mjs.
// hunts: how much more a small machine is worth to it by its hull (hp to this power); one that has this takes giants first and then what is large (squad/perceive.ts), beside: but before them what is large and so near. second: guns that aim for themselves (squad/weapon.ts).
// role: 'line' stands in the firing line, 'rocket' behind it, 'heavy' abreast of the player and never stepping back.
// pushed: share of a blow's knock that moves it (all of it without).
// Movement and handling: aimRate / turnRate (rad/s, weapon and body), accel (units/s²), muzzleZ (shot height above the
// ground), walkFrac and sprint (× speed; the sprint beats PLAYER.mech.speed, or they never catch up; the tank does so once the others halt),
// reaction ([lo, hi] s before the first shot at a fresh sighting).
import { HORIZON } from './weapons.ts';
import { T, worded } from '../../text/index.ts';

const alliesData = worded({
  trooper: {
    radius: 8, height: 24, hp: 150, speed: 150, range: 700, role: 'line',
    rate: 12, damage: 2.33, ap: 2, spread: 0.13, bulletSpeed: 1150, knock: 18, pierce: 1, color: pigment.sky806,
    mag: 40, reload: [2.4, 3.2], burst: [10, 18], burstGap: [0.12, 0.35], reaction: [0.1, 0.3],
    aimRate: 6, turnRate: 6, accel: 700, muzzleZ: 18, walkFrac: 0.5, sprint: 1.75, keeps: 300,
  },
  launcher: {
    radius: 11, height: 28, hp: 240, speed: 130, range: 900, role: 'rocket',
    rate: 1, damage: 200, ap: 5, splash: 80, spread: 0.05, bulletSpeed: 2400, knock: 200, rocket: true, prefers: 3, color: pigment.blue723, // the rocket of the rocket turret, one at a time
    mag: 1, reload: [3.6, 4.4], burst: [1, 1], burstGap: [0, 0], reaction: [0.2, 0.5],
    aimRate: 4, turnRate: 4, accel: 600, muzzleZ: 26, walkFrac: 0.5, sprint: 2, keeps: 600,
  },
  walker: {
    radius: 15, height: 36, hp: 700, speed: 130, range: 780, role: 'heavy',
    rate: 20, damage: 3.9, ap: 2, spread: 0.05, bulletSpeed: 1200, knock: 30, pierce: 1, color: pigment.mist865,
    mag: 120, reload: [1.8, 2.4], burst: [24, 40], burstGap: [0.2, 0.45], reaction: [0.1, 0.25],
    aimRate: 2.6, turnRate: 1.6, accel: 300, muzzleZ: 30, walkFrac: 0.5, sprint: 1.9, keeps: 450,
    strafe: 0.35, reverse: 0.7, // share of speed it keeps when moving sideways to its hull, and straight back
  },
  // Comes to every gate of the swarm's that opens (BREACH.tank), one at a time. Its cannon reaches as far as one sees and goes for a giant whenever it can hit one, else
  // for the nearest large machine within `near`, then for a piece of a base, then for what is large and farther off, then for the biggest of the rest (`hunts`), through the small ones in the way; what is large and comes within `beside` of it, as a charger that rams it, is dealt with before all of these. Its shell, as `wide` as that of the player's piercing gun, goes on through whoever it meets, those it only
  // wounds too, until a giant, a piece of a base or a steep slope stops it, or it has flown `carries` past its mark, and bursts there with `blast`. It keeps `skims` over the ground, less than the smallest are high, so that it meets the rows behind its mark. The machine guns on its roof (second) keep the crowd off meanwhile, in any direction.
  tank: {
    radius: 30, height: 50, hp: 4200, speed: 54, range: HORIZON, role: 'heavy', hunts: 0.6, beside: 200, near: 800,
    rate: 1, damage: 1300, ap: 8, spread: 0.008, bulletSpeed: 2600, knock: 420, pierce: Infinity, through: true, wide: 13, skims: 18, carries: 900, splash: 95, blast: 220, color: pigment.sky831,
    mag: 1, reload: [5, 5], burst: [1, 1], burstGap: [0, 0], reaction: [0.2, 0.4],
    aimRate: 1.8, turnRate: 0.7, accel: 45, muzzleZ: 36, walkFrac: 0.6, sprint: 1.25, strafe: 0.12, reverse: 0.75, heavyweight: true, pushed: 0.1, keeps: 700,
    second: { rate: 22, damage: 4.5, ap: 3, range: 720, spread: 0.06, bulletSpeed: 1250, knock: 28, pierce: 1, muzzleZ: 54, look: 0.2 }, // look: s between two targets
  },
} satisfies Tuning, () => T.allies);
export const ALLIES = alliesData as Catalog<typeof alliesData>;

export const ALLY_AI = {
  spare: 14, // so many more find room if the player woke them (SIDES.survivors)
  maxAlive: 64, // machines on the field at once, those of called squads (called), crews and those back from the breakthrough apart; the breakthrough counts by the squad (BREACH.squads)
  called: 3, // squads that the player calls, of the size theirs have: once as many machines of them stand no further one can be called (sim/squad/room.ts)
  think: [0.22, 0.42], // s between decisions (each rolls its own, so they never act in lockstep); a dead target ends the wait
  aware: 900, // enemies this close are noticed (sight is checked only for targets) and put the machine in a fight
  // in a fight it steps out from its post toward the nearest enemy, if it sees it, until that is within `near` × its range, no farther than stepOut; what presses it carries it no farther than leash
  near: 0.7, stepOut: { hold: 60, follow: 160, push: 200, escort: 90, stand: 90 }, leash: 200,
  overReach: 46, // low cover this close to the muzzle can be fired over
  reacquire: 1.2, // s without a target before the next sighting costs a reaction delay again
  tilt: [-0.5, 1.1], // radians: how far down and up the guns go
  weakAim: 1 / 3, // share of the bursts that go for a weak point in view, the others for the body
  aimTol: 0.14, // radians: fire only once the weapon is this close to the target
  rateJitter: 0.15, // ± share of the time between shots
  moveSpread: 1.35, // spread multiplier when firing on the move
  topUp: 0.5, // calm units reload once the magazine is below this share
  personality: { pace: [0.94, 1.06], tolerance: [30, 60], jitter: 11 },
  // targets: distance weighted up by the angle off the machine's own sector (its weapon's direction, or outward from the
  // group) and by the comrades already on it, counted in full once `salvo` rounds are enough to kill it
  target: { sector: 1.2, claim: 0.6, salvo: 6 },
  // rocket units: of `samples` enemies in range, the blast worth most (hp it takes off), less the farther it is, and `beneath` × as much at one with less armour than the unit `prefers`; none
  // nearer than minDist to themselves or `clear` to the player, whose view it would fill
  blast: { samples: 8, minDist: 110, clear: 130, near: 0.35, beneath: 0.25 },
  // light machines step back, still firing, from melee machines inside radius: at this share of full speed (pace) toward a goal
  // `step` away, for at least hold s, drawn `home` toward the far side of what they protect
  kite: { radius: 170, pace: 0.65, step: 100, hold: [0.4, 0.8], home: 0.35 },
  formation: {
    reanchor: 70, // the formation re-forms only after the player moved this far from its last anchor
    keep: 0.55, // heading smoothing on each re-anchor (share of the old heading kept)
    turn: 0.25, // or once the assault side has turned by this many radians
    close: 4, // s of calm after which a line closes up
    runDist: 60, catchUp: 240, // walk to a near post, run to a far one, sprint when it is this far off
    regroup: [0.4, 1.6], // extra s of delay before returning to the post after a fight
    navUse: { hold: Infinity, follow: 220, push: 60, escort: 420, stand: 60 }, // farther than this from its post with no straight path there: follow the nav flow field
  },
  /**
   * The line of battle (sim/squad/ranks.ts), by role: `deep` ranks, `rank` behind each other, the first one `ahead` of the middle; up to
   * `wide` files, `gap` apart, leaving `open` to each side of the middle (the player's view). More machines than that stand behind them.
   * calm: × the width out of a fight. fits: shares of its way out to the side that a machine tries for its place, every `look` s.
   */
  ranks: {
    calm: 0.8, look: 0.4, fits: [1, 0.75, 0.5, 0.25, 0],
    follow: {
      line: { deep: 2, wide: 16, gap: 60, rank: 50, ahead: 130, open: 50 },
      rocket: { deep: 1, wide: 10, gap: 72, rank: 60, ahead: -60, open: 30 },
      heavy: { deep: 1, wide: 6, gap: 90, rank: 100, ahead: 10, open: 110 },
    },
    push: {
      line: { deep: 2, wide: 18, gap: 66, rank: 50, ahead: 60 },
      rocket: { deep: 1, wide: 14, gap: 84, rank: 60, ahead: -50 },
      heavy: { deep: 1, wide: 6, gap: 160, rank: 100, ahead: 110 },
    },
    escort: { // files along both flanks of the column, "ranks" from its head to its tail: rank and ahead are shares of its length here, which is `least` at least
      least: 300,
      line: { deep: 6, wide: 6, gap: 48, rank: 0.195, ahead: 0.49, open: 48 },
      rocket: { deep: 3, wide: 4, gap: 56, rank: 0.33, ahead: 0.33, open: 62 },
      heavy: { deep: 2, wide: 4, gap: 74, rank: 1.08, ahead: 0.57, open: 40 },
    },
  },
  hold: { ring: [0.75, 1] }, // posts at this share of the group's spread
  steer: {
    arrive: 10, slow: 40, // stop inside arrive, ease in over slow
    look: 16, lookSpeed: 0.22, probeStep: 0.45, probes: 4, // obstacle feelers: distance, speed share, angle step, pairs
    personal: 16, engaged: 36, sepStrength: 1, // keep this gap to other allies (calm or pushed back, in a fight)
    playerGap: 18, avoid: 34, predict: 0.45, avoidStrength: 1.4, // the mech: hull gap, comfort ring, look-ahead s
    overdrive: 1.15, dodge: 0.25, // steering may exceed the goal speed by this share, plus this share of full speed to dodge
    lane: { range: 420, half: 0.2, margin: 16, hold: 0.4, push: 0.9 }, // step out of the player's line of fire while it shoots
    // stuck (moving forgives it at `stuckEase`, trembling on the spot does not): detour sideways, then stay put for rest s
    squared: 0.8, // cosine off its hull beyond which a machine that cannot step sideways is only turning, not stuck
    stuckSpeed: 10, stuckTime: 0.7, stuckEase: 0.4, detour: 0.8, giveUp: 3, rest: [1.5, 3],
    edge: 30, // stay inside the arena by this much
  },
  /**
   * On a push (sim/squad/push.ts): machines that come down within `join` of a company's middle belong to it. Its middle marches toward the
   * nearest aim (turning at `turn`, 1/s) at `calm` units/s, down to `fight` when all of it has something to shoot at, and waits while its machines are more than `lag` behind their places on average.
   * It stops `near` before a base and `gate` before a gate, `behind` farther back for every company there already. most: machines in one. crowd: an aim counts this much farther for every company on its way there.
   * `every`: s between two looks at it all.
   */
  push: { most: 80, join: 320, calm: 100, fight: 40, turn: 0.5, lag: 120, near: 300, gate: 95, behind: 130, crowd: 0.5, every: 0.4 },
  pose: { run: 0.62, walk: 9, shootHold: 0.5 }, // run above run × speed, walk above walk units/s
  idle: {
    every: [3, 8], look: [1.6, 3.4], shift: 22, wander: 24, // s between scans or steps, s per scan; shift: step size, no farther than wander from its post
    flank: 0.9, lookSpread: 1.6, // followers watch past their flank, defenders outward
    weights: { look: 6, shift: 2 },
  },
  bigThreat: { radius: 34, height: 100 }, // enemies at least this wide or tall earn a 'big one' callout
  // giants: they stay this far from the body of a walking one (gap; in the breakthrough, where there is room, as far as each kind `keeps`: ALLIES), stepping back harder the nearer it comes (push), and a company halts `halt` before it
  giants: { gap: 150, push: 1.6, halt: 620 },
  /**
   * A company that is pushed gives ground, firing: once the share `on` of it has `close` or more machines on top of it, it has lost the share `lost` within `within` s, or a giant is nearer than `giant` to its middle. It goes back `step` at `pace` units/s, looks again
   * after `look` s, and gives no more than `most`: there it stands until it has been `calm` for so many s, or for `stand` s, and then goes on. Never past the wall it has taken (`wall` from it), nor onto ground that the roof comes down on.
   */
  give: { on: 0.2, close: 3, lost: 0.18, within: 5, giant: 480, step: 120, pace: 60, look: 1.5, most: 360, calm: 3, stand: 12, wall: 160 },
  lanceAhead: 1.2, // s ahead of the lance that they are out of its way
  dangerAhead: 70, // how far ahead a machine looks for the edge of it, to walk around
  /**
   * The way out of danger. look: how far ahead it has to be free, at these places, turns: how far off the straight way it may lie (rad). Out of what has to be left whatever else (squad/danger.ts): so many `ways` all round are looked along
   * in steps of `stride`, up to `most`; a step through other danger counts `risk` × as long, and out is who is so far `clear` of it. back: who has farther than this to go turns round for it instead of reversing.
   * bold: the share of the lesser attacks of the swarm (all but a giant's) that each of them takes no notice of; which ones is settled as they are told.
   */
  flee: { look: [70, 140, 220], turns: [0, 0.4, 0.8, 1.2, 1.57], ways: 16, stride: 45, most: 1500, risk: 2.5, clear: 40, back: 350, bold: 0.2 },
  dangerMargin: 28, // extra clearance around red telegraphs and friendly strike areas
  fleeSpeed: 1.25, // speed multiplier while stepping out of danger
  bulletRadius: 3,
  rocketRadius: 6,
} satisfies Tuning;

/** Radio callouts (event allyCallout): global gap, per-ally gap, per-kind cooldown (s) and chance. */
export const ALLY_CALLOUTS = {
  gap: 8, perAlly: 30, hearing: 420, contactQuiet: 8, thanksR: 105, thanksFire: 0.8,
  cd: { contact: 25, moving: 45, reloading: 60, 'man down': 20, thanks: 35, 'big one': 30 },
  chance: { contact: 1, moving: 0.6, reloading: 0.3, 'man down': 1, thanks: 0.4, 'big one': 1 },
};

const LINE_GUARD = [{ type: 'walker', count: 1, at: 'player', mode: 'follow' as const, spread: 0 }]; // beside the crews of the lines (DEFENCE)

/**
 * Allied forces per night: few, so that most of the swarm falls to the player; great numbers of machines are for the battles at the swarm's walls and the last night (6, 7, breach) and for the dam (4, defence). Each group: { type, count, at, mode, spread, index? }.
 * at: 'allies' (map.anchors.allies[index]) | 'structure' | 'convoy' | 'player'.
 * mode: 'hold' a post on a ring of radius `spread` around the spot, facing outward, 'follow' the player in formation, or 'escort' the convoy.
 */
export const MISSION_ALLIES: Record<string, { type: string; count: number; at: string; index?: number; mode: 'follow' | 'hold' | 'escort'; spread: number }[]> = {
  defence: LINE_GUARD,
  breach: [], // its squads come down by themselves (BREACH.squads)
  1: [
    { type: 'trooper', count: 8, at: 'player', mode: 'follow', spread: 80 },
    { type: 'walker', count: 1, at: 'player', mode: 'follow', spread: 0 },
  ],
  2: [
    { type: 'trooper', count: 6, at: 'structure', mode: 'hold', spread: 150 },
    { type: 'launcher', count: 1, at: 'structure', mode: 'hold', spread: 100 },
    { type: 'walker', count: 1, at: 'allies', index: 0, mode: 'hold', spread: 0 },
  ],
  3: [
    { type: 'trooper', count: 6, at: 'player', mode: 'follow', spread: 90 },
    { type: 'launcher', count: 1, at: 'player', mode: 'follow', spread: 90 },
    { type: 'walker', count: 1, at: 'player', mode: 'follow', spread: 0 },
  ],
  4: LINE_GUARD,
  5: [
    { type: 'walker', count: 1, at: 'player', mode: 'follow', spread: 0 },
    { type: 'trooper', count: 8, at: 'convoy', mode: 'escort', spread: 200 },
    { type: 'launcher', count: 2, at: 'convoy', mode: 'escort', spread: 160 },
    { type: 'walker', count: 2, at: 'convoy', mode: 'escort', spread: 240 },
  ],
  6: [],
  7: [], // who came back from the breakthrough and the ship's reserve (FINALE.returned), and what the story kept (STORY_ALLIES)
  skirmish: [
    { type: 'walker', count: 1, at: 'player', mode: 'follow', spread: 0 },
    { type: 'trooper', count: 4, at: 'player', mode: 'follow', spread: 90 },
    { type: 'trooper', count: 5, at: 'allies', index: 0, mode: 'hold', spread: 110 },
    { type: 'launcher', count: 1, at: 'allies', index: 0, mode: 'hold', spread: 90 },
  ],
};

/**
 * Squads in reserve, in the siege battles (MISSIONS `relief`; sim/director/relief.ts). Whenever as many machines have fallen as a squad holds, a whole one comes down at once and
 * takes one of `charges`; with none left the losses stay owed until one is ready again, one every `refill` s. gap: s between two squads.
 */
export const RESERVES = { charges: 3, refill: 40, gap: 2 };

/** Extra forces from story mods (world.mods): counts are added on top of the night's groups. */
export const STORY_ALLIES = {
  escort: { type: 'trooper', at: 'player', mode: 'follow' as const, spread: 130 }, // mods.escort = count: the machines the lower village mended, on the way to the base
  walkers: { type: 'walker', at: 'player', mode: 'follow' as const, spread: 120 }, // mods.walkers = count
};
