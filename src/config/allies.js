// Allied machines, their squad AI tuning and the allied forces of each night. Nobody on the field is human: the light ones are
// old guard machines and unmanned mechs from orbit, the proxy is run by 다라 from the town.
// Weapons: `rocket` units fire splash rockets at the target's position, the rest fire bullets. Every unit fires in bursts
// from a magazine (`mag`, `reload` s) at `rate` shots/s inside a burst, with `burstGap` s between bursts.
// Sizes: 1 unit = 10 cm (see config/enemies.js).
// Many weak rounds at a shorter reach than the player's: one machine alone is soon overrun, a line of them holds a crowd
// off while the player's guns do the heavy work. Kill share is very sensitive to numbers: check test/dev-firepower.mjs.
// hunts: how much more a machine is worth to it by its hull (hp to this power). second: guns that aim for themselves (squad/weapon.js).
// role: 'line' stands in the firing line, 'rocket' behind it, 'heavy' abreast of the player and never stepping back.
// Movement and handling: aimRate / turnRate (rad/s, weapon and body), accel (units/s²), muzzleZ (shot height above the
// ground), walkFrac and sprint (× speed; the sprint beats PLAYER.mech.speed, or they never catch up),
// reaction ([lo, hi] s before the first shot at a fresh sighting).
import { T, worded } from '../text/index.js';

export const ALLIES = worded({
  trooper: {
    radius: 8, height: 24, hp: 100, speed: 150, range: 460, role: 'line',
    rate: 12, damage: 1.55, ap: 2, spread: 0.13, bulletSpeed: 1150, knock: 18, pierce: 1, color: '#7fc8ff',
    mag: 40, reload: [2.4, 3.2], burst: [10, 18], burstGap: [0.12, 0.35], reaction: [0.1, 0.3],
    aimRate: 6, turnRate: 6, accel: 700, muzzleZ: 18, walkFrac: 0.5, sprint: 1.75,
  },
  launcher: {
    radius: 11, height: 28, hp: 160, speed: 130, range: 600, role: 'rocket',
    rate: 3, damage: 39, ap: 5, splash: 48, spread: 0.09, bulletSpeed: 640, knock: 140, rocket: true, color: '#5fa8ff',
    mag: 3, reload: [6, 7.5], burst: [3, 3], burstGap: [0.3, 0.6], reaction: [0.2, 0.5],
    aimRate: 4, turnRate: 4, accel: 600, muzzleZ: 26, walkFrac: 0.5, sprint: 2,
  },
  walker: {
    radius: 15, height: 36, hp: 700, speed: 130, range: 520, role: 'heavy',
    rate: 20, damage: 2.6, ap: 2, spread: 0.05, bulletSpeed: 1200, knock: 30, pierce: 1, color: '#9fdcff',
    mag: 120, reload: [1.8, 2.4], burst: [24, 40], burstGap: [0.2, 0.45], reaction: [0.1, 0.25],
    aimRate: 2.6, turnRate: 1.6, accel: 300, muzzleZ: 30, walkFrac: 0.5, sprint: 1.9,
    strafe: 0.35, // share of speed it keeps when moving sideways to its hull
  },
  proxy: {
    radius: 12, height: 32, hp: 700, speed: 170, range: 560, role: 'heavy', hero: true,
    rate: 18, damage: 6, ap: 3, spread: 0.035, bulletSpeed: 1250, knock: 25, pierce: 1, color: '#c6f0ff',
    mag: 90, reload: [1.2, 1.6], burst: [12, 24], burstGap: [0.12, 0.3], reaction: [0.08, 0.2],
    aimRate: 4, turnRate: 3, accel: 600, muzzleZ: 27, walkFrac: 0.5, sprint: 1.55, strafe: 0.6,
  },
  // Falls with every wall of the swarm's that is broken (BREACH.tank), one at a time. Its cannon goes for a giant whenever one is in reach (that of its body), else
  // for the biggest machine (`hunts`), through the small ones in the way, with half of what a railgun strike's shot does (bossMult against the big ones of STRIKES.railgun)
  // and a burst of `blast` where it ends; it was built against 산괴, whose shell takes nothing off it (sim/squad/weapon.js). The machine guns on its roof (second) keep the crowd off meanwhile, in any direction.
  tank: {
    radius: 30, height: 50, hp: 5200, speed: 95, range: 900, role: 'heavy', hunts: 0.6,
    rate: 1, damage: 650, bossMult: 2, ap: 8, spread: 0.008, bulletSpeed: 2600, knock: 420, pierce: 40, splash: 95, blast: 220, color: '#8fd0ff',
    mag: 1, reload: [2.8, 3.2], burst: [1, 1], burstGap: [0, 0], reaction: [0.2, 0.4],
    aimRate: 1.8, turnRate: 0.9, accel: 180, muzzleZ: 36, walkFrac: 0.6, sprint: 1.6, strafe: 0.12,
    second: { rate: 22, damage: 3, ap: 3, range: 480, spread: 0.06, bulletSpeed: 1250, knock: 28, pierce: 1, muzzleZ: 54, look: 0.2 }, // look: s between two targets
  },
}, () => T.allies);

export const ALLY_AI = {
  maxAlive: 64, // machines on the field at once, crews and those on a push (push.maxAlive) apart: a night's own and a squad at its top level; a drop brings only as many as there is room for
  think: [0.22, 0.42], // s between decisions (each rolls its own, so they never act in lockstep); a dead target ends the wait
  aware: 680, // enemies this close are noticed (sight is checked only for targets)
  engage: 1.1, // a threat inside range × this puts the machine in a fight
  overReach: 46, // low cover this close to the muzzle can be fired over
  reacquire: 1.2, // s without a target before the next sighting costs a reaction delay again
  tilt: [-0.5, 1.1], // radians: how far down and up the guns go
  aimTol: 0.14, // radians: fire only once the weapon is this close to the target
  rateJitter: 0.15, // ± share of the time between shots
  moveSpread: 1.35, // spread multiplier when firing on the move
  topUp: 0.5, // calm units reload once the magazine is below this share
  personality: { pace: [0.94, 1.06], tolerance: [30, 60], jitter: 11 },
  // targets: distance weighted up by the angle off the machine's own sector (its weapon's direction, or outward from the
  // group) and by the comrades already on it, counted in full once `salvo` rounds are enough to kill it
  target: { sector: 1.2, claim: 0.6, salvo: 6 },
  // rocket units: of `samples` enemies in range, the blast worth most (hp it takes off), less the farther it is; none
  // nearer than minDist to themselves or `clear` to the player, whose view it would fill
  blast: { samples: 8, minDist: 110, clear: 130, near: 0.35 },
  // light machines step back, still firing, from melee machines inside radius: at this share of full speed (pace) toward a goal
  // `step` away, for at least hold s, drawn `home` toward the far side of what they protect
  kite: { radius: 170, pace: 0.65, step: 100, hold: [0.4, 0.8], home: 0.35 },
  formation: {
    reanchor: 70, // the formation re-forms only after the player moved this far from its last anchor
    keep: 0.55, // heading smoothing on each re-anchor (share of the old heading kept)
    turn: 0.25, // or once the assault side has turned by this many radians
    // line: arcs ahead of the player, `row` apart, open in the middle (gap, rad) and reaching max rad to each side
    line: { radius: 120, row: 60, spacing: 56, gap: 0.35, max: 1.8 },
    rocket: { depth: 60, depthStep: 22, lateral: 60, lateralStep: 60 }, // just behind the player
    heavy: { depth: 10, lateral: 150, lateralStep: 70 }, // abreast on the flanks
    open: 1.35, // everything spreads by this once engaged, and closes again after `close` s of calm
    close: 4,
    runDist: 60, catchUp: 240, // walk to near slots, run to far ones, sprint when this far from the player
    regroup: [0.4, 1.6], // extra s of delay before returning to the formation or post after a fight
    leash: 270, // a fight carries followers no farther than this from the player
    navPush: 60, navUse: 220, // farther than this from the player with no straight path: follow the nav flow field (navPush: one on a push from its place)
  },
  hold: { ring: [0.75, 1], leash: 170, lean: 60, near: 0.7, wander: 24 }, // posts at this share of the group's spread; in a fight they step out by lean, toward a threat that is farther than `near` × their range
  steer: {
    arrive: 10, slow: 40, // stop inside arrive, ease in over slow
    look: 16, lookSpeed: 0.22, probeStep: 0.45, probes: 4, // obstacle feelers: distance, speed share, angle step, pairs
    personal: 16, engaged: 36, sepStrength: 1, // keep this gap to other allies (calm, in a fight)
    playerGap: 18, avoid: 34, predict: 0.45, avoidStrength: 1.4, // the mech: hull gap, comfort ring, look-ahead s
    overdrive: 1.15, dodge: 0.25, // steering may exceed the goal speed by this share, plus this share of full speed to dodge
    lane: { range: 420, half: 0.2, margin: 16, hold: 0.4, push: 0.9 }, // step out of the player's line of fire while it shoots
    // stuck (moving forgives it at `stuckEase`, trembling on the spot does not): detour sideways, then stay put for rest s
    stuckSpeed: 10, stuckTime: 0.7, stuckEase: 0.4, detour: 0.8, giveUp: 3, rest: [1.5, 3],
    edge: 30, // stay inside the arena by this much
  },
  /**
   * On a push (sim/squad/push.js): machines that come down within `join` of a company's middle belong to it. Its middle marches toward the
   * nearest aim (turning at `turn`, 1/s), `calm` units/s or `fight` in a fight, and waits while its machines are farther than `lag` from their places on average.
   * It stops `near` before a base and `gate` before a gate, `behind` farther back for every company there already. most: machines in one. crowd: an aim counts this much farther for every company on its way there.
   * Places: `wide` to a rank, `gap` between them, `rank` behind each other, the first rank `ahead`; `every`: s between two looks at it all.
   */
  push: {
    fit: 0.4, // s between two looks whether the way from the middle to a machine's place is open
    maxAlive: 150, most: 56, join: 320, calm: 85, fight: 34, turn: 1.5, lag: 120, near: 300, gate: 95, behind: 260, crowd: 0.5, every: 0.4,
    places: { line: { wide: 10, gap: 74, rank: 70, ahead: 60 }, rocket: { wide: 6, gap: 96, rank: 60, ahead: -90 }, heavy: { wide: 5, gap: 160, rank: 100, ahead: 110 } },
  },
  pose: { run: 0.62, walk: 9, shootHold: 0.5 }, // run above run × speed, walk above walk units/s
  idle: {
    every: [3, 8], look: [1.6, 3.4], shift: 22, // s between scans or steps, s per scan; shift: step size
    flank: 0.9, lookSpread: 1.6, // followers watch past their flank, defenders outward
    weights: { look: 6, shift: 2 },
  },
  bigThreat: { radius: 34, height: 100 }, // enemies at least this wide or tall earn a 'big one' callout
  // giants: they stay this far from the body of a walking one (gap), stepping back harder the nearer it comes (push), and a company halts `halt` before it
  giants: { gap: 150, push: 1.6, halt: 330 },
  dangerAhead: 70, // how far ahead a machine looks for the edge of it, to walk around
  dangerMargin: 28, // extra clearance around red telegraphs and friendly strike areas
  fleeSpeed: 1.25, // speed multiplier while stepping out of danger
  bulletRadius: 3,
  rocketRadius: 6,
};

/** Radio callouts (event allyCallout): global gap, per-ally gap, per-kind cooldown (s) and chance. */
export const ALLY_CALLOUTS = {
  gap: 2.2, perAlly: 8, hearing: 420, contactQuiet: 8, thanksR: 105, thanksFire: 0.8,
  cd: { contact: 9, moving: 14, reloading: 14, 'man down': 5, thanks: 16, 'big one': 14 },
  chance: { contact: 1, moving: 0.6, reloading: 0.3, 'man down': 1, thanks: 0.4, 'big one': 1 },
};

const LINE_GUARD = [{ type: 'walker', count: 1, at: 'player', mode: 'follow', spread: 0 }]; // beside the crews of the lines (DEFENCE)
const SPEARHEAD = [
  { type: 'walker', count: 1, at: 'player', mode: 'follow', spread: 0 },
  { type: 'trooper', count: 8, at: 'player', mode: 'follow', spread: 90 },
  { type: 'launcher', count: 2, at: 'player', mode: 'follow', spread: 90 },
];

/**
 * Allied forces per night. Each group: { type, count, at, mode, spread, index?, f? }.
 * at: 'allies' (map.anchors.allies[index]) | 'structure' | 'road' (fraction f along it) | 'player'.
 * mode: 'hold' a post on a ring of radius `spread` around the spot, facing outward, or 'follow' the player in formation.
 */
export const MISSION_ALLIES = {
  defence: LINE_GUARD,
  breach: SPEARHEAD,
  1: [
    { type: 'trooper', count: 8, at: 'player', mode: 'follow', spread: 80 },
    { type: 'walker', count: 1, at: 'player', mode: 'follow', spread: 0 },
  ],
  2: [
    { type: 'trooper', count: 8, at: 'structure', mode: 'hold', spread: 150 },
    { type: 'launcher', count: 2, at: 'structure', mode: 'hold', spread: 100 },
    { type: 'walker', count: 1, at: 'allies', index: 0, mode: 'hold', spread: 0 },
  ],
  3: [
    { type: 'trooper', count: 8, at: 'player', mode: 'follow', spread: 90 },
    { type: 'launcher', count: 2, at: 'player', mode: 'follow', spread: 90 },
    { type: 'walker', count: 1, at: 'player', mode: 'follow', spread: 0 },
  ],
  4: LINE_GUARD,
  5: [
    { type: 'trooper', count: 8, at: 'road', f: 0.5, mode: 'hold', spread: 140 },
    { type: 'launcher', count: 3, at: 'road', f: 0.5, mode: 'hold', spread: 100 },
    { type: 'walker', count: 1, at: 'player', mode: 'follow', spread: 0 },
  ],
  6: SPEARHEAD,
  7: [], // the breakthrough used them up: only what the story kept (STORY_ALLIES) and what is called
  skirmish: [
    { type: 'walker', count: 1, at: 'player', mode: 'follow', spread: 0 },
    { type: 'trooper', count: 6, at: 'player', mode: 'follow', spread: 90 },
    { type: 'trooper', count: 6, at: 'allies', index: 0, mode: 'hold', spread: 110 },
    { type: 'launcher', count: 2, at: 'allies', index: 0, mode: 'hold', spread: 90 },
  ],
};

/** Extra forces from story mods (world.mods): counts are added on top of the night's groups. */
export const STORY_ALLIES = {
  salvaged: { type: 'trooper', at: 'allies', index: 0, mode: 'hold', spread: 150 }, // mods.salvaged = count
  escort: { type: 'trooper', at: 'player', mode: 'follow', spread: 130 }, // mods.escort = count: the same machines on the way to the base
  walkers: { type: 'walker', at: 'player', mode: 'follow', spread: 60 }, // mods.walkers = count
  proxy: { type: 'proxy', count: 1, at: 'player', mode: 'follow', spread: 0 }, // mods.proxy = true
};
