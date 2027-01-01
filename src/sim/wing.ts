import type { Player, Enemy, GunTarget, Wing, Craft, World } from './types.ts';
import type { Point } from '../core/math.ts';
// Flying escorts: a few craft that come from the ship, hover around the player for a while with their guns on whatever comes near, and fly back.
// Nothing on the field targets or hits them; time is their only limit. The simulation doesn't know where the ship is: a craft on its way in
// already moves with its slot, one on its way out stays where it left, and render/ draws the way between there and the hangar from `t`.
// They keep above or beside the machines too large to fly over (R.giant), and under the edge of the swarm's roof nobody gets (sim/sites.ts).
// Per craft, for render/ and audio/: phase 'arrive' | 'hover' | 'leave', t (s in it, below 0: not off the ship yet), x, y, z (absolute),
// vx, vy, vz, aim, firing, jumps (how often the ship had jumped as it set out, or turned for home), rise (core/flight/ship.ts raisedBy). owed: damage its target still needs, passed: the one it left to the rounds in the air.
// Events: wingUp {id, name, count} as the first one is there, wingShot {id, x, y, z, aim} per round,
// wingLeave {id, name, kills} as they turn for home.
import { ENEMIES, FLIGHT, PLAYER, STRIKE_RULES } from '../config/index.ts';
import { angleDiff, approach, clamp, dist2 } from '../core/math.ts';
import { escortAt } from '../core/flight/ship.ts';
import { hitFactor, markOn, partAimedAt, scuteToward, spawnBullet, spotFrom } from './combat.ts';
import { riseOver } from './landway.ts';
import { underRoof } from './roof.ts';
import { heldAtShield, shieldMark } from './shields.ts';
import { heldAtFrontier } from './sites.ts';
import { feetAt, heightAt, lineOfSight, resolveObstacles, shotBlocked } from './terrain.ts';

const WING = STRIKE_RULES.wing, GUN = WING.gun, FLANK = WING.flank;

const eyeOf = (player: Player) => PLAYER.eye[player.mode === 'dropping' ? 'mech' : player.mode];

/** Sends a wing to the player; one still around turns for home. */
export function callWing(world: World, def: Wing['def'], { x, y }: Point) {
  const player = world.player;
  for (const otherWing of world.wings) otherWing.life = Math.min(otherWing.life, 0);
  const wing: Wing = {
    id: world.nextId++, def, beacon: { x, y }, life: def.life, maxLife: def.life, up: false, gone: false, yaw: player.aim, x: player.x, y: player.y, z: player.z || 0,
    eye: eyeOf(player), vx: 0, vy: 0, kills: 0, craft: [],
  };
  for (let index = 0; index < def.craft; index++) {
    const craft: Craft = {
      id: world.nextId++, slot: WING.slots[index % WING.slots.length], phase: 'arrive', t: -index * WING.gap, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      aim: player.aim, jumps: world.ship.jumps, rise: 0, target: null, owed: 0, passed: null, passedT: 0, look: 0, cd: 0, firing: false, spot: 'body', worth: 0, round: false,
    };
    station(world, wing, craft);
    craft.x = at.x; craft.y = at.y; craft.z = at.z;
    craft.rise = riseTo(world, craft, WING.arrive);
    wing.craft.push(craft);
  }
  const most = Math.max(...wing.craft.map((craft) => craft.rise)); // they change places on the way as the player turns
  for (const craft of wing.craft) craft.rise = most;
  world.wings.push(wing);
  return wing;
}

const flightPose = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 }; // scratch
/** How much higher than by itself it has to fly on its way in or home, over the land in between. */
const riseTo = (world: World, craft: Craft, time: number) => riseOver(
  world.map, craft, WING.room, time,
  (rise, target) => (escortAt(world.ship, { ...craft, rise, t: target }, flightPose), flightPose)
);

const at = { x: 0, y: 0, z: 0 };

const eyeLevel = (world: World, wing: Wing) => heightAt(world.map, wing.x, wing.y) + wing.z + wing.eye;

/** The top of the giant a craft at (x, y) would be in or right beside, absolute; -Infinity where none stands. */
function giantTop(world: World, x: number, y: number) {
  let top = -Infinity;
  for (const enemy of world.bigEnemies) {
    const { radius, height } = ENEMIES[enemy.type];
    if (enemy.dead || height < WING.giant || dist2(enemy.x, enemy.y, x, y) > (radius + WING.radius + WING.clear) ** 2) continue;
    top = Math.max(top, heightAt(world.map, enemy.x, enemy.y) + (enemy.z || 0) + (enemy.height ?? height) * FLIGHT.crown);
  }
  return top;
}

/** Behind a machine that only its back lets anything into, into `at`: over it and over what stands there. */
function behind(world: World, enemy: Enemy) {
  const { radius: bodyRadius, height } = ENEMIES[enemy.type], { map, arena } = world, radius = bodyRadius + FLANK.back;
  at.x = clamp(enemy.x - Math.cos(enemy.facing) * radius, 0, arena.w);
  at.y = clamp(enemy.y - Math.sin(enemy.facing) * radius, 0, arena.h);
  const ground = heightAt(map, at.x, at.y), tower = shotBlocked(map, at.x, at.y, FLANK.up);
  at.z = Math.max(ground + FLANK.up, heightAt(map, enemy.x, enemy.y) + height + FLANK.over, tower ? ground + tower.height + WING.clear : -Infinity, giantTop(world, at.x, at.y) + WING.clear);
}

/** Where a craft's slot is now, into `at`: drawn in toward the player where a cliff, a tower or a giant stands, over it where there is no other room. */
function station(world: World, wing: Wing, craft: Craft) {
  if (craft.round && craft.target && 'facing' in craft.target && !craft.target.dead) return behind(world, craft.target);
  const [offset, reach, rise] = craft.slot, angle = wing.yaw + offset, { map, arena } = world, over = eyeLevel(world, wing) + rise;
  let top = 0;
  for (let attempt = WING.tries; attempt >= 0; attempt--) {
    const radius = (reach * attempt) / WING.tries;
    at.x = clamp(wing.x + Math.cos(angle) * radius, 0, arena.w);
    at.y = clamp(wing.y + Math.sin(angle) * radius, 0, arena.h);
    heldAtFrontier(world, at, WING.radius);
    const ground = heightAt(map, at.x, at.y);
    at.z = Math.max(over, ground + rise);
    const tower = shotBlocked(map, at.x, at.y, at.z - ground - WING.clear);
    top = Math.max(tower ? ground + tower.height : -Infinity, giantTop(world, at.x, at.y)) + WING.clear;
    if (top <= at.z) return;
  }
  at.z = top;
}

/** Follow the player; while a new mech is on its way down they wait where the last one was. */
function follow(wing: Wing, player: Player, dt: number) {
  const down = player.mode === 'dropping', ease = approach(WING.ease, dt);
  wing.vx += ((down ? 0 : player.vx) - wing.vx) * ease;
  wing.vy += ((down ? 0 : player.vy) - wing.vy) * ease;
  if (down) return;
  wing.x = player.x; wing.y = player.y; wing.z = player.z || 0; wing.eye = eyeOf(player);
  wing.yaw += angleDiff(wing.yaw, player.aim) * approach(WING.swing, dt);
}

/** Never right before the player's eyes, however hard the player runs into one. */
function giveRoom(world: World, wing: Wing, craft: Craft) {
  const dx = craft.x - wing.x, dy = craft.y - wing.y, distance = Math.hypot(dx, dy);
  if (distance >= WING.room || distance < 1e-6 || craft.z > eyeLevel(world, wing) + WING.room) return;
  craft.x = wing.x + (dx / distance) * WING.room;
  craft.y = wing.y + (dy / distance) * WING.room;
}

/** One that has come into a giant all the same is pushed out of its side. */
function awayFromGiants(world: World, craft: Craft) {
  for (const enemy of world.bigEnemies) {
    const { radius, height } = ENEMIES[enemy.type], room = radius + WING.radius, distance = Math.hypot(craft.x - enemy.x, craft.y - enemy.y);
    if (enemy.dead || height < WING.giant || distance >= room || craft.z > heightAt(world.map, enemy.x, enemy.y) + (enemy.z || 0) + (enemy.height ?? height)) continue;
    craft.x = enemy.x + ((craft.x - enemy.x) / (distance || 1)) * room;
    craft.y = enemy.y + ((craft.y - enemy.y) / (distance || 1)) * room;
  }
}

/** Flies a craft toward its slot, around what is taller than it. */
function hold(world: World, wing: Wing, craft: Craft, dt: number) {
  craft.vx += ((at.x - craft.x) * WING.spring - (craft.vx - wing.vx * WING.drift) * WING.damp) * dt;
  craft.vy += ((at.y - craft.y) * WING.spring - (craft.vy - wing.vy * WING.drift) * WING.damp) * dt;
  craft.vz += ((at.z - craft.z) * WING.spring - craft.vz * WING.damp) * dt;
  const speed = Math.hypot(craft.vx, craft.vy, craft.vz), attempt = speed > WING.fastest ? WING.fastest / speed : 1;
  craft.vx *= attempt; craft.vy *= attempt; craft.vz *= attempt;
  craft.x += craft.vx * dt; craft.y += craft.vy * dt; craft.z += craft.vz * dt;
  giveRoom(world, wing, craft);
  resolveObstacles(world.map, craft, WING.radius, craft.z - heightAt(world.map, craft.x, craft.y) - GUN.below);
  heldAtFrontier(world, craft, WING.radius);
  heldAtShield(world, craft, WING.radius, craft.z);
  craft.z = Math.max(craft.z, heightAt(world.map, craft.x, craft.y) + WING.clear);
  awayFromGiants(world, craft);
}

const isColossal = ({ type }: GunTarget) => ENEMIES[type].boss && !ENEMIES[type].static;

/**
 * Where a craft hits e hardest from where it is, into c: `spot` (as for markOn: the weak point wherever it shows, the body where only that lets its rounds in) and `worth` (× the damage of a round; 0: nothing gets in), and whether it has to fly
 * `round` it first, since only its back is soft. A nest is left alone where a plate still stands before it, and the giants
 * that walk altogether: those are for the player.
 */
function sizeUp(enemy: GunTarget, { ap, damage }: Wing['def'], craft: Pick<Craft, "x" | "y" | "spot" | "worth" | "round">) {
  craft.round = false;
  craft.worth = 0;
  if (isColossal(enemy) || ('scutes' in enemy && enemy.scutes && scuteToward(enemy, craft.x - enemy.x, craft.y - enemy.y) >= 0)) return craft;
  craft.spot = spotFrom(enemy, craft.x, craft.y, enemy.hp > damage); // whoever falls to the first round anyway gets it where it lands most surely
  craft.worth = hitFactor(enemy, ap, partAimedAt(enemy, craft.x, craft.y, craft.spot), false).share;
  if (craft.spot === 'weak' && !craft.worth) craft.worth = hitFactor(enemy, ap, partAimedAt(enemy, craft.x, craft.y, craft.spot = 'body'), false).share;
  if (!craft.worth && ENEMIES[enemy.type].weak?.side === 'back') {
    craft.spot = 'weak';
    craft.worth = hitFactor(enemy, ap, 'weak', false).share;
    craft.round = craft.worth > 0;
  }
  return craft;
}

const assessment = { x: 0, y: 0, spot: '', worth: 0, round: false }; // scratch
/** What it goes for next: whatever its rounds get into, at the weak point if need be, the nearest to the player first. */
function pickTarget(world: World, wing: Wing, craft: Craft) {
  const { range } = wing.def;
  assessment.x = craft.x; assessment.y = craft.y;
  let best = null, score = Infinity;
  world.forEnemiesNear(craft.x, craft.y, range, (enemy) => {
    const distance = Math.hypot(enemy.x - craft.x, enemy.y - craft.y);
    if (enemy.dead || distance > range || !sizeUp(enemy, wing.def, assessment).worth || wing.craft.some((other) => other.passed === enemy)) return;
    if (assessment.round && Math.hypot(enemy.x - wing.x, enemy.y - wing.y) > range) return; // not off after it
    const taken = wing.craft.some((other) => other !== craft && other.target === enemy);
    const cost = Math.hypot(enemy.x - wing.x, enemy.y - wing.y) * (enemy.z > 0 ? WING.airborne : 1) * (taken ? WING.taken : 1) * (assessment.round ? FLANK.costs : 1);
    if (cost < score && lineOfSight(world.map, craft.x, craft.y, enemy.x, enemy.y, WING.over)) { score = cost; best = enemy; }
  });
  return best;
}

function shoot(world: World, wing: Wing, craft: Craft, target: GunTarget, pitch: number, dist: number) {
  const { def } = wing, body = ENEMIES[target.type].radius, { up, rim } = markOn(target, craft.spot, craft.x, craft.y);
  const angle = craft.aim + (world.rng.next() - 0.5) * GUN.spread, cx = Math.cos(angle), cy = Math.sin(angle), z = craft.z - GUN.below;
  const ahead = clamp(dist - body - 1, 0, GUN.ahead), run = Math.max(dist - ahead - rim - GUN.radius, 1);
  const drop = feetAt(world.map, target.x, target.y, ENEMIES[target.type].height) + up - z, way = Math.hypot(run, drop), flat = (GUN.bulletSpeed * run) / way;
  const x = craft.x + cx * ahead, y = craft.y + cy * ahead;
  spawnBullet(world, {
    x, y, z, vx: cx * flat, vy: cy * flat, vz: (GUN.bulletSpeed * drop) / way, damage: def.damage, knock: GUN.knock, radius: GUN.radius,
    owner: 'wing', from: wing, pierce: def.pierce, ap: def.ap, life: def.range / flat,
  });
  world.events.emit('wingShot', { id: craft.id, x, y, z, aim: angle, pitch });
}

function fight(world: World, wing: Wing, craft: Craft, dt: number) {
  craft.look -= dt;
  craft.passedT -= dt;
  if (craft.passedT <= 0) craft.passed = null;
  if (craft.target?.dead) { craft.target = null; craft.look = 0; }
  if (craft.look <= 0) {
    craft.target = pickTarget(world, wing, craft) ?? shieldMark(world, craft.x, craft.y, wing.def.range, { open: (x: number, y: number) => !underRoof(world, x, y) });
    craft.look = craft.target ? WING.retarget : WING.look;
    craft.owed = craft.target?.hp ?? 0;
    craft.round = false;
  }
  craft.cd = Math.max(craft.cd - dt, -dt);
  const target = craft.target;
  if (target && ENEMIES[target.type]) sizeUp(target, wing.def, craft);
  const mark = target && markOn(target, craft.spot, craft.x, craft.y), flight = target ? Math.hypot(target.x - craft.x, target.y - craft.y) / GUN.bulletSpeed : 0;
  const x = target && mark ? target.x + mark.x + target.vx * flight : 0, y = target && mark ? target.y + mark.y + target.vy * flight : 0;
  const off = angleDiff(craft.aim, target ? Math.atan2(y - craft.y, x - craft.x) : wing.yaw), turn = clamp(off, -WING.turnRate * dt, WING.turnRate * dt);
  craft.aim += turn;
  if (target && mark) craft.pitch = Math.atan2(
    feetAt(world.map, target.x, target.y, ENEMIES[target.type].height) + mark.up - craft.z + GUN.below,
    Math.max(Math.hypot(x - craft.x, y - craft.y), 1)
  );
  craft.firing = !!target && Math.abs(off - turn) < WING.aimTol;
  if (!target || craft.pitch === undefined || !craft.firing || craft.round || craft.cd > 0) return;
  craft.cd += 1 / wing.def.rate;
  shoot(world, wing, craft, target, craft.pitch, Math.hypot(x - craft.x, y - craft.y));
  craft.owed -= wing.def.damage * craft.worth;
  if (craft.owed <= 0) Object.assign(craft, { target: null, look: 0, passed: target, passedT: WING.passed }); // what is in the air will finish it: on to the next
}

/** The first one there starts the clock. */
function arrived(world: World, wing: Wing, craft: Craft) {
  craft.phase = 'hover';
  craft.t = 0;
  if (wing.up) return;
  wing.up = true;
  world.events.emit('wingUp', { id: wing.id, name: wing.def.name, count: wing.craft.length });
}

function turnHome(world: World, craft: Craft, index: number) {
  craft.phase = 'leave';
  craft.jumps = world.ship.jumps;
  craft.rise = riseTo(world, { ...craft, t: 0 }, WING.leave);
  craft.t = -index * WING.gap;
  craft.target = null;
  craft.round = false;
  craft.firing = false;
}

function updateCraft(world: World, wing: Wing, craft: Craft, index: number, dt: number) {
  craft.t += dt;
  if (craft.phase === 'leave' && craft.t >= 0) return;
  station(world, wing, craft);
  hold(world, wing, craft, dt);
  if (craft.phase === 'arrive' && craft.t >= WING.arrive) arrived(world, wing, craft);
  if (craft.phase !== 'hover') return;
  if (wing.life <= 0) turnHome(world, craft, index);
  else fight(world, wing, craft, dt);
}

export function updateWings(world: World, dt: number) {
  const keep = [];
  for (const wing of world.wings) {
    follow(wing, world.player, dt);
    if (wing.up) wing.life -= dt;
    if (wing.life <= 0 && wing.up && !wing.gone) {
      wing.gone = true;
      world.events.emit('wingLeave', { id: wing.id, name: wing.def.name, kills: wing.kills });
    }
    wing.craft.forEach((craft, index) => updateCraft(world, wing, craft, index, dt));
    if (wing.craft.some((craft) => craft.phase !== 'leave' || craft.t < WING.leave)) keep.push(wing);
  }
  world.wings = keep;
}
