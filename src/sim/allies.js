// Allied machines: light 경기갑, 포격 기갑 with rockets, heavy 중기갑 and the tank. They never hide:
// followers stand in a wide line on the side the swarm comes from (never keyed to where the camera looks), defenders
// hold a ring of posts facing outward, and all of them fire whenever something is in reach, also on the move. In a fight
// they step out until it is, and share the crowd between them; light ones step back from a melee swarm, still firing. All movement is
// steered (no teleporting); see sim/squad/*.
//
// Those on a push (a breakthrough's, sim/squad/push.js) march on the swarm in companies by themselves, those that escort the convoy
// (sim/squad/escort.js) go with it. Those of the last night hold the ring of the village that is held (mode 'stand', sim/director/stands.js).
//
// Per ally, for render/ui/audio: pose ('run'|'walk'|'idle'|'shoot'), speed (actual ground speed), state (tactic:
// 'idle'|'move'|'fight'|'kite'|'flee'), aim (weapon), facing (body), fireT.
// Events: allySpawn, allyShot, allyReload, allyCallout {id, kind, x, y, name, allyType}.
import { ALLIES, ALLY_AI, ALLY_CALLOUTS, MISSION_ALLIES, STORY_ALLIES } from '../config/index.js';
import { T } from '../text/index.js';
import { scaled } from '../core/heads.js';
import { TAU, angleDiff, clamp } from '../core/math.js';
import { terrainSpeed } from './terrain.js';
import { squadState, addGroup, isCalm, setTarget, updateFormation, FOLLOW } from './squad/state.js';
import { createRng } from '../core/rng.js';
import { aroundDanger, collectDanger, pushOn, wayFrom } from './squad/danger.js';
import { clearOfGiants, collectGiants } from './squad/giants.js';
import { steer, settle, resolveContacts } from './squad/steer.js';
import { think, act } from './squad/brain.js';
import { companyAt, joinCompany, updatePush } from './squad/push.js';
import { escortGroup, updateEscort } from './squad/escort.js';
import { hasRoom } from './squad/room.js';
import { freeSlot, takePlace } from './squad/ranks.js';
import { leadTarget, updateSecond, updateWeapon } from './squad/weapon.js';
import { callout, nearestListener } from './squad/callouts.js';

const AI = ALLY_AI, PO = AI.pose, PERS = AI.personality;

/** Allied forces of this night plus whatever the story added (mods.escort, mods.walkers), as many of each as the player's setting makes of them. */
export function createAllies(world) {
  world.allies = [];
  world.squad = null;
  squadState(world);
  const mods = world.mods || {};
  const groups = [...(MISSION_ALLIES[world.missionId] || [])];
  if (mods.escort > 0) groups.push({ ...STORY_ALLIES.escort, count: mods.escort });
  if (mods.walkers > 0) groups.push({ ...STORY_ALLIES.walkers, count: mods.walkers });
  const called = world.mission.pushOn ? 'push' : 'follow'; // in a breakthrough only those the player calls follow
  for (const g of groups) spawnGroup(world, { ...g, count: scaled(g.count, world.swarm), mode: g.mode === 'follow' ? called : g.mode });
}

/** Followers gather loosely around the spot; defenders stand in a ring around it, facing outward. */
function spawnGroup(world, g) {
  const [cx, cy] = anchorPoint(world, g), { rng } = world;
  const hold = g.mode === 'hold';
  const group = hold ? addGroup(world, cx, cy) : undefined;
  const turn = rng.next() * TAU;
  for (let i = 0; i < g.count; i++) {
    const a = turn + (i / g.count) * TAU;
    const r = g.spread * (hold ? rng.range(...AI.hold.ring) : Math.sqrt(rng.next()));
    spawnAlly(world, g.type, cx + Math.cos(a) * r, cy + Math.sin(a) * r, { mode: g.mode, group, face: hold ? a : undefined });
  }
}

/** Map anchors are read defensively: anything missing falls back to where the player starts. */
function anchorPoint(world, g) {
  const an = world.map?.anchors || {};
  const start = [world.player.x, world.player.y];
  if (g.at === 'allies' && an.allies?.length) return an.allies[(g.index || 0) % an.allies.length];
  if ((g.at === 'allies' || g.at === 'structure') && an.structure) return an.structure;
  if (g.at === 'convoy' && world.convoy) return [world.convoy.mid.x, world.convoy.mid.y];
  return start;
}

/** The squad group of a machine that joins in each mode. */
const GROUPS = { follow: () => FOLLOW, push: companyAt, escort: escortGroup, hold: addGroup, stand: addGroup };

/**
 * Add one allied machine and return it, or null (nothing added) when the field is full. opts: { mode 'hold'|'follow'|'push'|'escort'|'stand',
 * name, group (squad group id; hold units without one get their own), face (angle it looks at first),
 * crew: true for a line's crew (sim/director/posts.js), returned: true for one the last night begins with (sim/director/returned.js), called: true for one of a squad the player called; guard: true for one that stays with the player on the last night too (sim/director/guards.js), woken: see squad/room.js }.
 */
export function spawnAlly(world, type, x, y, opts = {}) {
  if (!hasRoom(world, opts)) return null;
  const def = ALLIES[type];
  const sq = squadState(world);
  const mode = opts.mode || 'hold';
  const group = opts.group ?? GROUPS[mode](world, x, y);
  const id = world.nextId++;
  const a = {
    id, type, x, y, vx: 0, vy: 0, facing: 0, aim: 0, radius: def.radius, hp: def.hp, maxHp: def.hp, damage: def.damage,
    dead: false, crew: !!opts.crew, returned: !!opts.returned, guard: !!opts.guard, called: !!opts.called, flash: 0, state: 'idle', pose: 'idle', speed: 0, fireT: Infinity, mode, overcharge: 0,
    name: opts.name || def.name,
    ai: newMind(world, def, group),
  };
  a.facing = a.aim = opts.face ?? Math.atan2(sq.form.hy, sq.form.hx);
  settle(world, a); // never start inside a wall or the mech
  a.ai.gx = a.ai.postX = a.ai.ox = a.x;
  a.ai.gy = a.ai.postY = a.ai.oy = a.y;
  if (mode === 'follow' || mode === 'escort') a.ai.slot = freeSlot(world.allies, group, def.role);
  if (mode === 'push') joinCompany(world, a);
  world.allies.push(a);
  world.events.emit('allySpawn', { x: a.x, y: a.y, allyType: type, id, name: a.name });
  return a;
}

/** Up to `n` followers (at the player's setting already) turn up in a ring around (x, y), as many as the field has room for; returns how many did. */
export function joinSquad(world, type, n, x, y, ring, { turn = 0, woken = false } = {}) {
  let joined = 0;
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * TAU;
    if (spawnAlly(world, type, x + Math.cos(a) * ring, y + Math.sin(a) * ring, { mode: 'follow', woken })) joined++;
  }
  return joined;
}

/**
 * Private state of one ally: personality, goals, weapon, movement memory. Each ally draws from its own random stream
 * (seeded from world.rng), so its habits stay its own and the world's stream is not perturbed by squad tuning.
 */
function newMind(world, def, group) {
  const rng = createRng(Math.floor(world.rng.next() * 2 ** 32)), j = PERS.jitter;
  const draw = ([lo, hi]) => rng.range(lo, hi);
  return {
    rng, role: def.role, group, slot: 0, way: null, stand: null, booked: false, boards: false, nears: false, stray: false, lane: 0, fit: 1, fitT: 0, postX: 0, postY: 0,
    // personality: no two move alike
    paceK: draw(PERS.pace), tol: draw(PERS.tolerance), offLat: rng.range(-j, j), offDep: rng.range(-j, j),
    // what it knows
    think: rng.next() * AI.think[1], engaged: false, target: null, threat: null, threatD: Infinity, close: 0, awayX: 0, awayY: 0,
    react: 0, seenAt: -Infinity,
    // goal and tactic
    gx: 0, gy: 0, qx: 0, qy: 0, queued: false, moveDelay: 0, pace: def.walkFrac, tactic: 'idle', far: false, kiteT: 0, restT: 0,
    // weapon (staggered from the first shot)
    mag: def.mag, reloadT: 0, burstLeft: 0, weak: false, high: false, burstCd: rng.next() * def.burstGap[1], cd: rng.next() / def.rate, aimX: 0, aimY: 0, aimD: 0,
    // movement memory
    ox: 0, oy: 0, side: rng.chance(0.5) ? 1 : -1, stuckT: 0, stuckN: 0, detourT: 0, useNav: false, back: false, round: 0, out: 0, settled: false, backs: true,
    // idle habits and radio
    idleT: draw(AI.idle.every), lookA: null, lookT: 0, callT: -Infinity,
  };
}

/** Those of `crew` leave whatever they were at and go where a carrier fetches them (sim/director/ferry.js). */
export function sendHome(world, crew, { x, y }) {
  const group = addGroup(world, x, y);
  for (const a of crew) {
    a.mode = 'hold';
    Object.assign(a.ai, { group, postX: x, postY: y, boards: true, way: null, back: false, nears: false, stuckN: 0 });
  }
}

/** It is off the field, unhurt, and counted as such: nobody aims at it any more, nor it at anyone. */
export function takeAboard(world, a) {
  setTarget(squadState(world), a.ai, null);
  world.allies.splice(world.allies.indexOf(a), 1);
  world.fetched[a.type] = (world.fetched[a.type] ?? 0) + 1;
  for (const e of world.enemies) if (e.target === a) Object.assign(e, { target: null, tk: 'player' });
}

// ---------------------------------------------------------------- step

const PUSH = [0, 0];

/** Advance every allied unit one step. */
export function updateAllies(world, dt) {
  const sq = squadState(world);
  const list = cull(world, sq);
  if (!list.length) return;
  tally(world, sq, list, dt);
  updateFormation(world);
  collectGiants(world);
  updatePush(world, sq, list, dt);
  updateEscort(world, sq, list, dt);
  const calm = isCalm(sq.groups.get(FOLLOW));
  for (const a of list) if (a.mode === 'follow') takePlace(world, a, sq.form, AI.ranks.follow, calm, dt);
  collectDanger(world);
  for (const a of list) updateAlly(world, a, ALLIES[a.type], sq.groups.get(a.ai.group), dt);
  resolveContacts(world, list, dt);
  for (const a of list) a.pose = poseOf(a, ALLIES[a.type]);
}

/** Drop the fallen; the nearest comrade within earshot calls it. */
function cull(world, sq) {
  const list = world.allies;
  let w = 0;
  for (const a of list) {
    if (!a.dead) { list[w++] = a; continue; }
    setTarget(sq, a.ai, null);
    const near = nearestListener(list, a.x, a.y);
    if (near) callout(world, near, 'man down');
  }
  list.length = w;
  return list;
}

/** Which groups are in a fight; 'contact' when a quiet group meets the enemy. */
function tally(world, sq, list, dt) {
  const fol = sq.groups.get(FOLLOW);
  fol.cx = world.player.x;
  fol.cy = world.player.y;
  for (const g of sq.groups.values()) g.spotter = null;
  for (const a of list) if (a.ai.engaged) sq.groups.get(a.ai.group).spotter ??= a;
  for (const g of sq.groups.values()) {
    if (g.spotter && !g.engaged && g.calmT >= ALLY_CALLOUTS.contactQuiet) callout(world, g.spotter, 'contact');
    g.engaged = !!g.spotter;
    g.calmT = g.engaged ? 0 : g.calmT + dt;
  }
}

function updateAlly(world, a, def, g, dt) {
  const ai = a.ai;
  ai.ox = a.x;
  ai.oy = a.y;
  a.flash = Math.max(0, a.flash - dt);
  if ((ai.think -= dt) <= 0 || ai.target?.dead) think(world, a, def, g);
  act(world, a, def, dt);
  a.state = ai.tactic;
  let { gx, gy, pace } = ai;
  if (pushOn(a, a.x, a.y, PUSH)) { // out of the red, now
    const l = Math.hypot(PUSH[0], PUSH[1]);
    ai.out = wayFrom(world, a, PUSH[0], PUSH[1]);
    gx = a.x + Math.cos(ai.out) * (l + a.radius * 2);
    gy = a.y + Math.sin(ai.out) * (l + a.radius * 2);
    pace = def.heavyweight ? def.sprint : def.sprint * AI.fleeSpeed; // a tank has no more to give
    a.state = 'flee';
  } else {
    ai.settled = false;
    [gx, gy] = clearOfGiants(a, ...aroundDanger(world, a, gx, gy)); // and not back into it
  }
  steer(world, a, def, gx, gy, def.speed * pace * ai.paceK * terrainSpeed(world.map, a.x, a.y), dt);
  if (ai.target) leadTarget(world, a, def);
  orient(a, def, dt);
  updateWeapon(world, a, def, dt, a.speed > PO.walk);
  if (def.second) updateSecond(world, a, def, dt);
}

const turn = (from, to, rate) => from + clamp(angleDiff(from, to), -rate, rate);

/** Aim ahead of the target (or watch the threat, the way ahead, the direction being scanned); the body follows. */
function orient(a, def, dt) {
  const ai = a.ai, flees = a.state === 'flee', moving = a.speed > PO.walk, heading = flees ? ai.out : Math.atan2(a.vy, a.vx);
  let want = a.aim;
  if (ai.target) want = Math.atan2(ai.aimY - a.y, ai.aimX - a.x);
  else if (ai.engaged) want = Math.atan2(ai.threat.y - a.y, ai.threat.x - a.x);
  else if (moving) want = heading;
  else if (ai.lookA !== null) want = ai.lookA;
  a.aim = turn(a.aim, want, def.aimRate * dt);
  // in a fight the body squares up to the enemy, whichever way it steps; after the player it turns to go, and for safety on the spot: what cannot step sideways has to turn before it gets away
  const travel = flees || (moving && (!ai.engaged || ai.far));
  const ahead = flees && def.reverse && ai.backs && Math.cos(a.facing - heading) < 0 ? heading + Math.PI : heading; // backward, where its back is nearer to the way out
  a.facing = turn(a.facing, travel ? ahead : a.aim, def.turnRate * dt);
}

function poseOf(a, def) {
  if (a.speed > def.speed * PO.run) return 'run';
  if (a.speed > PO.walk) return 'walk';
  return a.fireT < PO.shootHold ? 'shoot' : 'idle';
}
