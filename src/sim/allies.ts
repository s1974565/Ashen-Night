// Allied machines: light 경기갑, 포격 기갑 with rockets, heavy 중기갑 and the tank. They never hide:
// followers stand in a wide line on the side the swarm comes from (never keyed to where the camera looks), defenders
// hold a ring of posts facing outward, and all of them fire whenever something is in reach, also on the move. In a fight
// they step out until it is, and share the crowd between them; light ones step back from a melee swarm, still firing. All movement is
// steered (no teleporting); see sim/squad/*.
//
// Those on a push (a breakthrough's, sim/squad/push.ts) march on the swarm in companies by themselves, those that escort the convoy
// (sim/squad/escort.ts) go with it. Those of the last night hold the ring of the village that is held (mode 'stand', sim/director/stands.ts).
//
// Per ally, for render/ui/audio: pose ('run'|'walk'|'idle'|'shoot'), speed (actual ground speed), state (tactic:
// 'idle'|'move'|'fight'|'kite'|'flee'), aim (weapon), facing (body), fireT.
// Events: allySpawn, allyShot, allyReload, allyCallout {id, kind, x, y, name, allyType}.
import { ALLIES, ALLY_AI, ALLY_CALLOUTS, MISSION_ALLIES, STORY_ALLIES } from '../config/index.ts';
import { scaled } from '../core/battle/heads.ts';
import { TAU, angleDiff, clamp } from '../core/math.ts';
import { terrainSpeed } from './terrain.ts';
import { squadState, addGroup, isCalm, setTarget, updateFormation, FOLLOW } from './squad/state.ts';
import { createRng } from '../core/rng.ts';
import { aroundDanger, collectDanger, pushOn, wayFrom } from './squad/danger.ts';
import { clearOfGiants, collectGiants } from './squad/giants.ts';
import { steer, settle, resolveContacts } from './squad/steer.ts';
import { think, act } from './squad/brain.ts';
import { companyAt, joinCompany, updatePush } from './squad/push.ts';
import { escortGroup, updateEscort } from './squad/escort.ts';
import { hasRoom } from './squad/room.ts';
import { freeSlot, takePlace } from './squad/ranks.ts';
import { leadTarget, updateSecond, updateWeapon } from './squad/weapon.ts';
import { callout, nearestListener } from './squad/callouts.ts';
import type { Pair, AllyType, AllyDef, AllyMind, AllyOptions, Ally, Group, Squad, World, AllyGroup } from './types.ts';
import type { Point } from '../core/math.ts';

const AI = ALLY_AI, POSE = AI.pose, PERSONALITY = AI.personality;

/** Allied forces of this night plus whatever the story added (mods.escort, mods.walkers), as many of each as the player's setting makes of them. */
export function createAllies(world: World) {
  world.allies = [];
  world.squad = null;
  squadState(world);
  const mods = world.mods || {};
  const groups = [...(MISSION_ALLIES[world.missionId] || [])];
  if (mods.escort! > 0) groups.push({ ...STORY_ALLIES.escort, count: mods.escort! });
  if (mods.walkers! > 0) groups.push({ ...STORY_ALLIES.walkers, count: mods.walkers! });
  const called = world.mission.pushOn ? 'push' : 'follow'; // in a breakthrough only those the player calls follow
  for (const formationGroup of groups) spawnGroup(
    world,
    { ...formationGroup, count: scaled(formationGroup.count, world.swarm), mode: formationGroup.mode === 'follow' ? called : formationGroup.mode }
  );
}

/** Followers gather loosely around the spot; defenders stand in a ring around it, facing outward. */
function spawnGroup(world: World, formationGroup: AllyGroup) {
  const [cx, cy] = anchorPoint(world, formationGroup), { rng } = world;
  const hold = formationGroup.mode === 'hold';
  const group = hold ? addGroup(world, cx, cy) : undefined;
  const turn = rng.next() * TAU;
  for (let index = 0; index < formationGroup.count; index++) {
    const angle = turn + (index / formationGroup.count) * TAU;
    const radius = formationGroup.spread * (hold ? rng.range(...AI.hold.ring) : Math.sqrt(rng.next()));
    spawnAlly(world, formationGroup.type, cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, { mode: formationGroup.mode, group, face: hold ? angle : undefined });
  }
}

/** Map anchors are read defensively: anything missing falls back to where the player starts. */
function anchorPoint(world: World, formationGroup: AllyGroup) {
  const anchors = world.map?.anchors || {};
  const start = [world.player.x, world.player.y];
  if (formationGroup.at === 'allies' && anchors.allies?.length) return anchors.allies[(formationGroup.index || 0) % anchors.allies.length];
  if ((formationGroup.at === 'allies' || formationGroup.at === 'structure') && anchors.structure) return anchors.structure;
  if (formationGroup.at === 'convoy' && world.convoy) return [world.convoy.mid!.x, world.convoy.mid!.y];
  return start;
}

/** The squad group of a machine that joins in each mode. */
const GROUPS = { follow: () => FOLLOW, push: companyAt, escort: escortGroup, hold: addGroup, stand: addGroup };

/**
 * Add one allied machine and return it, or null (nothing added) when the field is full. opts: { mode 'hold'|'follow'|'push'|'escort'|'stand',
 * name, group (squad group id; hold units without one get their own), face (angle it looks at first),
 * crew: true for a line's crew (sim/director/posts.ts), returned: true for one the last night begins with (sim/director/returned.ts), called: true for one of a squad the player called; guard: true for one that stays with the player on the last night too (sim/director/finale.ts), woken: see squad/room.ts }.
 */
export function spawnAlly(world: World, type: AllyType, pointX: number, pointY: number, opts: AllyOptions = {}): Ally | null {
  if (!hasRoom(world, opts)) return null;
  const def = ALLIES[type];
  const squad = squadState(world);
  const mode = opts.mode || 'hold';
  const group = opts.group ?? GROUPS[mode](world, pointX, pointY);
  const id = world.nextId++;
  const ally: Ally = {
    id, type, x: pointX, y: pointY, vx: 0, vy: 0, facing: 0, aim: 0, radius: def.radius, hp: def.hp, maxHp: def.hp, damage: def.damage,
    dead: false, crew: !!opts.crew, returned: !!opts.returned, guard: !!opts.guard, called: !!opts.called, flash: 0, state: 'idle', pose: 'idle', speed: 0, fireT: Infinity, mode, overcharge: 0,
    name: opts.name || def.name,
    ai: newMind(world, def, group),
  };
  ally.facing = ally.aim = opts.face ?? Math.atan2(squad.form.hy, squad.form.hx);
  settle(world, ally); // never start inside a wall or the mech
  ally.ai.gx = ally.ai.postX = ally.ai.ox = ally.x;
  ally.ai.gy = ally.ai.postY = ally.ai.oy = ally.y;
  if (mode === 'follow' || mode === 'escort') ally.ai.slot = freeSlot(world.allies, group, def.role);
  if (mode === 'push') joinCompany(world, ally);
  world.allies.push(ally);
  world.events.emit('allySpawn', { x: ally.x, y: ally.y, allyType: type, id, name: ally.name });
  return ally;
}

/** Up to `count` followers (at the player's setting already) turn up in a ring around (x, y), as many as the field has room for; returns how many did. */
export function joinSquad(world: World, type: AllyType, count: number, pointX: number, pointY: number, ring: number, { turn = 0, woken = false } = {}) {
  let joined = 0;
  for (let index = 0; index < count; index++) {
    const angle = turn + (index / count) * TAU;
    if (spawnAlly(world, type, pointX + Math.cos(angle) * ring, pointY + Math.sin(angle) * ring, { mode: 'follow', woken })) joined++;
  }
  return joined;
}

/**
 * Private state of one ally: personality, goals, weapon, movement memory. Each ally draws from its own random stream
 * (seeded from world.rng), so its habits stay its own and the world's stream is not perturbed by squad tuning.
 */
function newMind(world: World, def: AllyDef, group: number): AllyMind {
  const rng = createRng(Math.floor(world.rng.next() * 2 ** 32)), jitter = PERSONALITY.jitter;
  const draw = ([lo, hi]: readonly number[]) => rng.range(lo, hi);
  return {
    rng, role: def.role, group, slot: 0, way: null, stand: null, booked: false, boards: false, nears: false, stray: false, lane: 0, fit: 1, fitT: 0, postX: 0, postY: 0,
    // personality: no two move alike
    paceK: draw(PERSONALITY.pace), tol: draw(PERSONALITY.tolerance), offLat: rng.range(-jitter, jitter), offDep: rng.range(-jitter, jitter),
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

/** Those of `crew` leave whatever they were at and go where a carrier fetches them (sim/director/ferry.ts). */
export function sendHome(world: World, crew: Ally[], { x: pointX, y: pointY }: Point) {
  const group = addGroup(world, pointX, pointY);
  for (const ally of crew) {
    ally.mode = 'hold';
    Object.assign(ally.ai, { group, postX: pointX, postY: pointY, boards: true, way: null, back: false, nears: false, stuckN: 0 });
  }
}

/** It is off the field, unhurt, and counted as such: nobody aims at it any more, nor it at anyone. */
export function takeAboard(world: World, ally: Ally) {
  setTarget(squadState(world), ally.ai, null);
  world.allies.splice(world.allies.indexOf(ally), 1);
  world.fetched[ally.type] = (world.fetched[ally.type] ?? 0) + 1;
  for (const enemy of world.enemies) if (enemy.target === ally) Object.assign(enemy, { target: null, tk: 'player' });
}

// ---------------------------------------------------------------- step

const PUSH: Pair = [0, 0];

/** Advance every allied unit one step. */
export function updateAllies(world: World, dt: number) {
  const squad = squadState(world);
  const list = cull(world, squad);
  if (!list.length) return;
  tally(world, squad, list, dt);
  updateFormation(world);
  collectGiants(world);
  updatePush(world, squad, list, dt);
  updateEscort(world, squad, list, dt);
  const calm = isCalm(squad.groups.get(FOLLOW)!);
  for (const ally of list) if (ally.mode === 'follow') takePlace(world, ally, squad.form, AI.ranks.follow, calm, dt);
  collectDanger(world);
  for (const ally of list) updateAlly(world, ally, ALLIES[ally.type], squad.groups.get(ally.ai.group)!, dt);
  resolveContacts(world, list, dt);
  for (const ally of list) ally.pose = poseOf(ally, ALLIES[ally.type]);
}

/** Drop the fallen; the nearest comrade within earshot calls it. */
function cull(world: World, squad: Squad) {
  const list = world.allies;
  let kept = 0;
  for (const ally of list) {
    if (!ally.dead) { list[kept++] = ally; continue; }
    setTarget(squad, ally.ai, null);
    const near = nearestListener(list, ally.x, ally.y);
    if (near) callout(world, near, 'man down');
  }
  list.length = kept;
  return list;
}

/** Which groups are in a fight; 'contact' when a quiet group meets the enemy. */
function tally(world: World, squad: Squad, list: Ally[], dt: number) {
  const followers = squad.groups.get(FOLLOW)!;
  followers.cx = world.player.x;
  followers.cy = world.player.y;
  for (const group of squad.groups.values()) group.spotter = null;
  for (const ally of list) if (ally.ai.engaged) squad.groups.get(ally.ai.group)!.spotter ??= ally;
  for (const group of squad.groups.values()) {
    if (group.spotter && !group.engaged && group.calmT >= ALLY_CALLOUTS.contactQuiet) callout(world, group.spotter, 'contact');
    group.engaged = !!group.spotter;
    group.calmT = group.engaged ? 0 : group.calmT + dt;
  }
}

function updateAlly(world: World, ally: Ally, def: AllyDef, group: Group, dt: number) {
  const ai = ally.ai;
  ai.ox = ally.x;
  ai.oy = ally.y;
  ally.flash = Math.max(0, ally.flash - dt);
  if ((ai.think -= dt) <= 0 || ai.target?.dead) think(world, ally, def, group);
  act(world, ally, def, dt);
  ally.state = ai.tactic;
  let { gx, gy, pace } = ai;
  if (pushOn(ally, ally.x, ally.y, PUSH)) { // out of the red, now
    const length = Math.hypot(PUSH[0], PUSH[1]);
    ai.out = wayFrom(world, ally, PUSH[0], PUSH[1]);
    gx = ally.x + Math.cos(ai.out) * (length + ally.radius * 2);
    gy = ally.y + Math.sin(ai.out) * (length + ally.radius * 2);
    pace = def.heavyweight ? def.sprint : def.sprint * AI.fleeSpeed; // a tank has no more to give
    ally.state = 'flee';
  } else {
    ai.settled = false;
    [gx, gy] = clearOfGiants(ally, ...aroundDanger(world, ally, gx, gy)); // and not back into it
  }
  steer(world, ally, def, gx, gy, def.speed * pace * ai.paceK * terrainSpeed(world.map, ally.x, ally.y), dt);
  if (ai.target) leadTarget(world, ally, def, ai.target);
  orient(ally, def, dt);
  updateWeapon(world, ally, def, dt, ally.speed > POSE.walk);
  if (def.second) updateSecond(world, ally, def, dt);
}

const turn = (from: number, to: number, rate: number) => from + clamp(angleDiff(from, to), -rate, rate);

/** Aim ahead of the target (or watch the threat, the way ahead, the direction being scanned); the body follows. */
function orient(ally: Ally, def: AllyDef, dt: number) {
  const ai = ally.ai, flees = ally.state === 'flee', moving = ally.speed > POSE.walk, heading = flees ? ai.out : Math.atan2(ally.vy, ally.vx);
  let want = ally.aim;
  if (ai.target) want = Math.atan2(ai.aimY - ally.y, ai.aimX - ally.x);
  else if (ai.engaged) want = Math.atan2(ai.threat!.y - ally.y, ai.threat!.x - ally.x);
  else if (moving) want = heading;
  else if (ai.lookA !== null) want = ai.lookA;
  ally.aim = turn(ally.aim, want, def.aimRate * dt);
  // in a fight the body squares up to the enemy, whichever way it steps; after the player it turns to go, and for safety on the spot: what cannot step sideways has to turn before it gets away
  const travel = flees || (moving && (!ai.engaged || ai.far));
  const ahead = flees && def.reverse && ai.backs && Math.cos(ally.facing - heading) < 0 ? heading + Math.PI : heading; // backward, where its back is nearer to the way out
  ally.facing = turn(ally.facing, travel ? ahead : ally.aim, def.turnRate * dt);
}

function poseOf(ally: Ally, def: AllyDef) {
  if (ally.speed > def.speed * POSE.run) return 'run';
  if (ally.speed > POSE.walk) return 'walk';
  return ally.fireT < POSE.shootHold ? 'shoot' : 'idle';
}
