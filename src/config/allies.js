// Allied machines, their squad AI tuning and the allied forces of each night. Nobody on the field is human: the light ones are
// old guard machines and unmanned mechs from orbit, the proxy is run by 다라 from the town.
// Weapons: `rocket` units fire splash rockets at the target's position, the rest fire bullets. Every unit fires in bursts
// from a magazine (`mag`, `reload` s) at `rate` shots/s inside a burst, with `burstGap` s between bursts.
// Sizes: 1 unit = 10 cm (see config/enemies.js).
// Many weak rounds at a shorter reach than the player's: one machine alone is soon overrun, a line of them holds a crowd
// off while the player's guns do the heavy work. Kill share is very sensitive to numbers: check test/dev-firepower.mjs.
// role: 'line' stands in the firing line, 'rocket' behind it, 'heavy' abreast of the player and never stepping back.
// Movement and handling: aimRate / turnRate (rad/s, weapon and body), accel (units/s²), muzzleZ (shot height above the
// ground), walkFrac and sprint (× speed), reaction ([lo, hi] s before the first shot at a fresh sighting).

export const ALLIES = {
  trooper: {
    name: '경기갑', radius: 8, height: 24, hp: 100, speed: 150, range: 460, role: 'line',
    rate: 12, damage: 1.8, ap: 2, spread: 0.13, bulletSpeed: 1150, knock: 18, pierce: 1, color: '#7fc8ff',
    mag: 40, reload: [2.4, 3.2], burst: [10, 18], burstGap: [0.12, 0.35], reaction: [0.1, 0.3],
    aimRate: 6, turnRate: 6, accel: 700, muzzleZ: 18, walkFrac: 0.5, sprint: 1.4,
  },
  launcher: {
    name: '포격 기갑', radius: 11, height: 28, hp: 160, speed: 130, range: 600, role: 'rocket',
    rate: 3, damage: 45, ap: 5, splash: 48, spread: 0.09, bulletSpeed: 640, knock: 140, rocket: true, color: '#5fa8ff',
    mag: 3, reload: [6, 7.5], burst: [3, 3], burstGap: [0.3, 0.6], reaction: [0.2, 0.5],
    aimRate: 4, turnRate: 4, accel: 600, muzzleZ: 26, walkFrac: 0.5, sprint: 1.4,
  },
  walker: {
    name: '파수꾼', radius: 15, height: 36, hp: 700, speed: 130, range: 520, role: 'heavy',
    rate: 20, damage: 3, ap: 2, spread: 0.05, bulletSpeed: 1200, knock: 30, pierce: 1, color: '#9fdcff',
    mag: 120, reload: [1.8, 2.4], burst: [24, 40], burstGap: [0.2, 0.45], reaction: [0.1, 0.25],
    aimRate: 2.6, turnRate: 1.6, accel: 300, muzzleZ: 30, walkFrac: 0.5, sprint: 1.3,
    strafe: 0.35, // share of speed it keeps when moving sideways to its hull
  },
  proxy: {
    name: '다라의 원격 기갑', radius: 12, height: 32, hp: 700, speed: 170, range: 560, role: 'heavy', hero: true,
    rate: 18, damage: 7, ap: 3, spread: 0.035, bulletSpeed: 1250, knock: 25, pierce: 1, color: '#c6f0ff',
    mag: 90, reload: [1.2, 1.6], burst: [12, 24], burstGap: [0.12, 0.3], reaction: [0.08, 0.2],
    aimRate: 4, turnRate: 3, accel: 600, muzzleZ: 27, walkFrac: 0.5, sprint: 1.35, strafe: 0.6,
  },
};

/** Call signs, assigned in order, then repeated: tools of a smithy, kin of 모루 (anvil). */
export const ALLY_NAMES = ['쐐기', '망치', '집게', '톱니', '나사', '지레', '풀무', '숫돌', '도르래', '부싯돌', '화덕', '징', '꺾쇠', '굴대', '받침', '빗장'];

export const ALLY_AI = {
  maxAlive: 26, // machines on the field at once; a drop brings only as many as there is room for
  think: [0.22, 0.42], // s between decisions (each rolls its own, so they never act in lockstep); a dead target ends the wait
  aware: 680, // enemies this close are noticed (sight is checked only for targets)
  engage: 1.1, // a threat inside range × this puts the machine in a fight
  overReach: 46, // low cover this close to the muzzle can be fired over
  reacquire: 1.2, // s without a target before the next sighting costs a reaction delay again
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
  kite: { radius: 105, pace: 0.5, step: 90, hold: [0.4, 0.8], home: 0.35 },
  formation: {
    reanchor: 70, // the formation re-forms only after the player moved this far from its last anchor
    keep: 0.55, // heading smoothing on each re-anchor (share of the old heading kept)
    turn: 0.25, // or once the assault side has turned by this many radians
    // line: arcs ahead of the player, `row` apart, open in the middle (gap, rad) and reaching max rad to each side
    line: { radius: 120, row: 46, spacing: 40, gap: 0.3, max: 1.2 },
    rocket: { depth: 60, depthStep: 22, lateral: 48, lateralStep: 48 }, // just behind the player
    heavy: { depth: 10, lateral: 150, lateralStep: 70 }, // abreast on the flanks
    open: 1.35, // everything spreads by this once engaged, and closes again after `close` s of calm
    close: 4,
    runDist: 60, catchUp: 340, // walk to near slots, run to far ones, sprint when this far from the player
    regroup: [0.4, 1.6], // extra s of delay before returning to the formation or post after a fight
    leash: 270, // a fight carries followers no farther than this from the player
    navUse: 220, // farther than this from the player with no straight path: follow the nav flow field
  },
  hold: { ring: [0.75, 1], leash: 170, lean: 60, wander: 24 }, // posts at this share of the group's spread; in a fight they step out by lean
  steer: {
    arrive: 10, slow: 40, // stop inside arrive, ease in over slow
    look: 16, lookSpeed: 0.22, probeStep: 0.45, probes: 4, // obstacle feelers: distance, speed share, angle step, pairs
    personal: 12, engaged: 24, sepStrength: 1, // keep this gap to other allies (calm, in a fight)
    playerGap: 18, avoid: 34, predict: 0.45, avoidStrength: 1.4, // the mech: hull gap, comfort ring, look-ahead s
    overdrive: 1.15, dodge: 0.25, // steering may exceed the goal speed by this share, plus this share of full speed to dodge
    lane: { range: 420, half: 0.2, margin: 16, hold: 0.4, push: 0.9 }, // step out of the player's line of fire while it shoots
    // stuck (moving forgives it at `stuckEase`, trembling on the spot does not): detour sideways, then stay put for rest s
    stuckSpeed: 10, stuckTime: 0.7, stuckEase: 0.4, detour: 0.8, giveUp: 3, rest: [1.5, 3],
    edge: 30, // stay inside the arena by this much
  },
  pose: { run: 0.62, walk: 9, shootHold: 0.5 }, // run above run × speed, walk above walk units/s
  idle: {
    every: [3, 8], look: [1.6, 3.4], shift: 22, // s between scans or steps, s per scan; shift: step size
    flank: 0.9, lookSpread: 1.6, // followers watch past their flank, defenders outward
    weights: { look: 6, shift: 2 },
  },
  bigThreat: { radius: 34, height: 100 }, // enemies at least this wide or tall earn a 'big one' callout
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
  7: [
    { type: 'trooper', count: 8, at: 'player', mode: 'follow', spread: 110 },
    { type: 'launcher', count: 3, at: 'allies', index: 1, mode: 'hold', spread: 90 },
    { type: 'walker', count: 2, at: 'player', mode: 'follow', spread: 60 },
  ],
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
