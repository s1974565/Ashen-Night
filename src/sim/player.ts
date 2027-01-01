import type { Input, Player, World, PlayerKit } from './types.ts';
// Player control: mech or ejected pilot. Input is an abstract per-step object (see world.ts).
import { PLAYER, FAIRNESS, SURFACE, DESTRUCTION, ENEMIES, OPENING, ASHPALL, CACHE_REWARDS } from '../config/index.ts';
import { norm, approach, dist2 } from '../core/math.ts';
import { OPENING_TIME, SHIP_THERE, cloudsOver, dropCues, isClosed } from '../core/flight/opening.ts';
import { blowShell, explode, wreckObstacle } from './combat.ts';
import { clearSite, dropSite, shyFrom } from './player/dropsite.ts';
import { heldByFace, isFree } from './player/overwall.ts';
import { loadOf } from './overcharge.ts';
import { setPlatform } from './platforms.ts';
import { feedMagazine, fillMagazine, launchSalvo, pullTriggers, rememberClicks } from './player/guns.ts';
import { isLow, moveFeet, reach, setDown, slideOff, takeOff } from './player/jump.ts';
import { keepOut } from './player/keepout.ts';
import { heldInField, keepBelow, onSlope, overEdge } from './player/slope.ts';
import { leanOnShield } from './shields.ts';
import { heldAtDoor } from './sites.ts';
import { heightAt, resolveObstacles, underFeet, terrainSpeed, surfaceAt, stepMaterial, crushObstacles } from './terrain.ts';

export { dropFeet, inFlight } from './player/jump.ts';
export { dropSite };

export function createPlayer(worldX: number, worldY: number, world: World): Player {
  const player: Player = {
    mode: 'mech', x: worldX, y: worldY, vx: 0, vy: 0, aim: 0,
    // feet above the ground, the obstacle they stand on, s a pressed jump still counts (player/jump.ts)
    z: 0, vz: 0, air: false, perch: null, barred: null, atEdge: false, jumpT: 0,
    boosted: false, slips: false, high: false, thrusts: PLAYER.pilot.jump.leaps, slamCd: 0,
    radius: PLAYER.mech.radius,
    hp: world.mechMaxHp, maxHp: world.mechMaxHp,
    iframes: 0, medkitTime: 0, flinch: 0, regenTimer: 0, // flinch: how much of the immunity comes from a hit alone
    dashT: 0, dashCd: 0, dashX: 0, dashY: 0,
    fireCd: 0, side: 1, rounds: 0, reload: 0, // the main gun's magazine (player/guns.ts): shots left (a share of one while it fills), s of the reload left
    gunAsk: 0, rocketAsk: 0, // s a click on the trigger still counts (player/guns.ts)
    rocketCd: 0, rocketBoost: 0, rocketQueue: 0, rocketTimer: 0, rocketPrey: [],
    overcharge: 0, atStation: false, // supply stations: s that their hold on the weapons lasts (overcharge.ts), standing in one
    walk: 0, fireT: 9, stepAt: 0, shoved: [],
  };
  fillMagazine(world, player);
  return player;
}

/** Has the player learned it? What a pilot does on foot needs no learning. */
export const knows = (world: World, player: Player, ability: string) => player.mode === 'pilot' || world.abilities.has(ability);

const kit = (player: Player) => (player.mode === 'mech' ? PLAYER.mech : PLAYER.pilot);

const extraRocketRate = 100 / (100 - CACHE_REWARDS.ammo.cooldownCut) - 1;

/** One step of the player: timers and healing, the legs, then the guns. */
export function updatePlayer(world: World, input: Input, dt: number) {
  const player = world.player;
  rememberClicks(world, player, input, dt);
  // Cache timers run through changes of suit, but the drop still pauses weapon cooldowns.
  const speedTime = Math.min(dt, player.medkitTime);
  player.medkitTime -= speedTime;
  const boostedTime = Math.min(dt, player.rocketBoost);
  player.rocketBoost -= boostedTime;
  if (player.mode === 'dropping') return;
  const equipment = kit(player);
  recover(world, player, dt, boostedTime * extraRocketRate);
  player.aim = Math.atan2(input.ay - player.y, input.ax - player.x);
  walk(world, player, equipment, input, dt, speedTime);
  pullTriggers(world, player, input);
  if (player.rocketQueue > 0) launchSalvo(world, player, dt, input);
}

/** What time alone gives back: dash, guns and rockets, armour (or the pilot's breath) after a quiet spell. */
function recover(world: World, player: Player, dt: number, extraRecharge: number) {
  player.iframes = Math.max(0, player.iframes - dt);
  player.flinch = Math.max(0, player.flinch - dt);
  player.dashCd = Math.max(0, player.dashCd - dt);
  player.fireCd = Math.max(-dt, player.fireCd - dt); // the part of a step a shot came late counts toward the next one
  const rocketRate = player.mode === 'mech' ? loadOf(player) : 1;
  player.rocketCd = Math.max(0, player.rocketCd - dt * rocketRate - extraRecharge);
  player.slamCd = Math.max(0, player.slamCd - dt);
  player.fireT += dt;
  if (player.mode === 'mech') feedMagazine(world, player, dt);
  player.regenTimer += dt;
  if (player.regenTimer > PLAYER.recover.after && !player.atStation) player.hp = Math.min(player.maxHp, player.hp + PLAYER.recover.rate * player.maxHp * dt);
}

/** Dash or walk, through what gives way and around what does not, inside the arena. */
function walk(world: World, player: Player, equipment: PlayerKit, input: Input, dt: number, speedTime: number) {
  const [mx, my] = norm(input.mx, input.my);
  if (input.dash && player.dashCd <= 0 && knows(world, player, 'dash')) startDash(world, player, equipment, mx, my);
  takeOff(world, player, equipment, input, dt);
  if (player.dashT > 0) {
    player.dashT -= dt;
    player.vx = player.dashX * equipment.dash.speed;
    player.vy = player.dashY * equipment.dash.speed;
  } else {
    const pace = speedTime > 0 ? 1 + CACHE_REWARDS.medkit.speedBonus / 100 * (speedTime / dt) : 1;
    const speed = equipment.speed * world.speedMult * pace * (player.z > 0 ? 1 : terrainSpeed(world.map, player.x, player.y));
    const response = approach(player.air && equipment.jump.drag ? equipment.jump.drag : (equipment.accel / equipment.speed) * (player.air ? equipment.jump.air! : 1), dt);
    player.vx += (mx * speed - player.vx) * response;
    player.vy += (my * speed - player.vy) * response;
  }
  const { x: worldX, y: worldY } = player, stood = heightAt(world.map, worldX, worldY);
  if (world.map.steep) onSlope(world.map, player, stood, dt);
  else {
    player.x += player.vx * dt;
    player.y += player.vy * dt;
  }
  if (!player.air) player.walk += Math.hypot(player.vx, player.vy) * dt;
  if (player.dashT > 0 && player.mode === 'mech' && isLow(player)) {
    for (const obstacle of crushObstacles(world.map, player.x, player.y, player.radius, DESTRUCTION.dashCrush, 'player')) wreckObstacle(world, obstacle, 'player');
    shove(world, player, equipment.dash.shove!);
  }
  slideOff(world, player, dt);
  if (player.mode === 'mech' && !player.air) for (const obstacle of crushObstacles(
    world.map, player.x, player.y, player.radius, 1, 'player', { only: 'bush' }
  )) wreckObstacle(world, obstacle, 'player'); // a bush is no wall to a mech
  resolveObstacles(world.map, player, player.radius, reach(player), true, world.map.steep, isFree(world.map) ?? underFeet(stood + reach(player)));
  heldByFace(world, player);
  keepOut(world, player, dt);
  if (player.walk - player.stepAt > PLAYER.stride[player.mode as 'pilot' | 'mech']) step(world, player);
  if (world.map.steep) keepBelow(world.map, player, worldX, worldY, stood);
  heldInField(world, player);
  heldAtDoor(world, player, player.radius, stood + player.z);
  overEdge(player, stood - heightAt(world.map, player.x, player.y), world.map.steep);
  leanOnShield(world, player, heightAt(world.map, player.x, player.y) + player.z, dt);
  moveFeet(world, player, equipment, dt);
}

/** A dash goes where the player walks, or ahead from a standstill. */
function startDash(world: World, player: Player, equipment: PlayerKit, mx: number, my: number) {
  [player.dashX, player.dashY] = mx || my ? [mx, my] : [Math.cos(player.aim), Math.sin(player.aim)];
  player.dashT = equipment.dash.time;
  player.dashCd = equipment.dash.cooldown * world.dashCdMult;
  player.shoved.length = 0;
  player.iframes = Math.max(player.iframes, equipment.dash.iFrames);
  world.events.emit('dash', { x: player.x, y: player.y, mode: player.mode });
}

function step(world: World, player: Player) {
  player.stepAt = player.walk - (player.walk % PLAYER.stride[player.mode as 'pilot' | 'mech']); // on whole strides, as the drawn legs count them
  world.events.emit('footstep', { x: player.x, y: player.y, mode: player.mode, height: player.z, surface: SURFACE[surfaceAt(world.map, player.x, player.y)],
    material: stepMaterial(world.map, player.x, player.y) });
}

/**
 * A dashing mech bowls light machines over (damage, knockback, a short stun; each once per dash) and is stopped dead by
 * a heavy one, which is neither thrown nor stunned (the damage meets its armour as any other).
 */
function shove(world: World, player: Player, SHOVE: typeof PLAYER.mech.dash.shove) {
  if (player.dashT <= 0 || player.shoved.length >= SHOVE.maxHits) return;
  world.forEnemiesNear(player.x, player.y, player.radius + SHOVE.reach + 60, (enemy) => {
    const def = ENEMIES[enemy.type];
    if (enemy.dead || player.dashT <= 0 || def.flying || enemy.z > 0 || player.shoved.includes(enemy)) return;
    const rr = player.radius + def.radius + SHOVE.reach;
    if (dist2(enemy.x, enemy.y, player.x, player.y) > rr * rr || player.shoved.length >= SHOVE.maxHits) return;
    player.shoved.push(enemy);
    const heavy = !!(def.mass > SHOVE.maxMass || def.static || def.boss);
    blowShell(world, enemy, SHOVE.ap, SHOVE.damage, player.dashX, player.dashY, heavy ? 0 : SHOVE.knock, 'player');
    if (!heavy && !enemy.dead) enemy.stun = Math.max(enemy.stun, SHOVE.stun);
    world.events.emit('shove', { x: enemy.x, y: enemy.y, enemy: enemy.type, blocked: heavy });
    if (!heavy) return;
    player.dashT = 0; // the mech rebounds off a charger, a hive or a titan
    player.vx = -player.dashX * SHOVE.blockKnock;
    player.vy = -player.dashY * SHOVE.blockKnock;
  });
}

/**
 * Open a mission with the player's machine still aboard the ship: it rides a platform down to where it stands, facing `yaw`. One on foot is there already.
 * world.opening {t, yaw, extra: s it falls longer than usual, for which its clock starts below 0, open: height at which it is below the clouds, clear: it goes through none}.
 */
export function startOpening(world: World, yaw: number) {
  const player = world.player, { pall } = world.map, extra = pall ? ASHPALL.fall.extra : 0, clouds = cloudsOver(world.map);
  if (player.mode !== 'mech') return;
  [player.x, player.y] = dropSite(world, player.x, player.y);
  clearSite(world, player.x, player.y);
  player.mode = 'dropping';
  world.opening = { t: -extra, yaw, extra, open: pall ? ASHPALL.open : (clouds ?? OPENING.clouds.at) - OPENING.clouds.half, clear: !pall && !isClosed(world.map) };
}

/** What is said between two moments of the drop over closed ash (map.pall), in s after its start. */
function saidOnTheWayDown(world: World, from: number, to: number) {
  for (const [name, when] of ASHPALL.descent.say as ['ashVoice' | 'ashBeacons', number][]) if (from < when && to >= when) world.events.emit(name, {});
}

/** One step of the opening drop. The battle waits for its end, which hurts nobody and costs nothing. */
export function updateOpening(world: World, dt: number) {
  const opening = world.opening!, player = world.player, from = opening.t;
  opening.t += dt;
  if (world.map.pall) saidOnTheWayDown(world, from + opening.extra, opening.t + opening.extra);
  for (const cue of dropCues(from, opening.t, opening)) {
    if (cue === 'dropLand') {
      setPlatform(world, player.x, player.y, opening.yaw, OPENING.clamps);
      shyFrom(world, player.x, player.y);
    }
    world.events.emit(
      cue as 'dropBrake' | 'dropClouds' | 'dropLand' | 'dropRelease' | 'dropView',
      { x: player.x, y: player.y, mode: 'mech', surface: SURFACE[surfaceAt(world.map, player.x, player.y)] }
    );
  }
  if (opening.t < OPENING_TIME) return;
  world.opening = null;
  player.mode = 'mech';
  player.iframes = FAIRNESS.dropIFrames;
  setDown(world, player);
  world.ship.there = world.time + SHIP_THERE - OPENING.clamps;
  world.events.emit('dropFree', { x: player.x, y: player.y });
}

/** Count down a reinforcement drop and land it. */
export function updateRespawn(world: World, dt: number) {
  const respawn = world.respawn;
  if (!respawn) return;
  respawn.t -= dt;
  if (respawn.t > 0) return;
  world.respawn = null;
  explode(world, respawn.x, respawn.y, PLAYER.reinforce.radius, PLAYER.reinforce.damage, {
    ap: PLAYER.reinforce.ap, knock: PLAYER.reinforce.knock, source: 'pod', friendly: false, spareFuel: true,
  });
  world.events.emit('pod', { id: 'reinforce', x: respawn.x, y: respawn.y, big: true });
  setPlatform(world, respawn.x, respawn.y, world.player.aim);
  embark(world, respawn.x, respawn.y);
}

/** Put the pilot back into a freshly dropped mech. */
export function embark(world: World, worldX: number, worldY: number) {
  const player = world.player;
  player.mode = 'mech';
  player.x = worldX;
  player.y = worldY;
  player.radius = PLAYER.mech.radius;
  setDown(world, player);
  player.maxHp = world.mechMaxHp;
  player.hp = player.maxHp;
  player.iframes = Math.max(player.iframes, FAIRNESS.dropIFrames);
  fillMagazine(world, player);
  world.wreck = null;
  world.events.emit('embark', { x: worldX, y: worldY });
}
