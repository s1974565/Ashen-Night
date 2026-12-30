// Player control: mech or ejected pilot. Input is an abstract per-step object (see world.js).
import { PLAYER, FAIRNESS, SURFACE, DESTRUCTION, ENEMIES, OPENING, ASHPALL } from '../config/index.js';
import { norm, approach, dist2 } from '../core/math.js';
import { OPENING_TIME, SHIP_THERE, cloudsOver, dropCues, isClosed } from '../core/opening.js';
import { blowShell, explode, wreckObstacle } from './combat.js';
import { clearSite, dropSite, shyFrom } from './player/dropsite.js';
import { heldByFace, isFree } from './player/overwall.js';
import { setPlatform } from './platforms.js';
import { feedMagazine, fillMagazine, launchSalvo } from './player/guns.js';
import { isLow, moveFeet, reach, underFeet, setDown, slideOff, takeOff } from './player/jump.js';
import { keepOut } from './player/keepout.js';
import { pullTriggers, rememberClicks } from './player/triggers.js';
import { heldInField, keepBelow, onSlope, overEdge } from './player/slope.js';
import { leanOnShield } from './shields.js';
import { heldAtDoor, heldAtFrontier } from './sites.js';
import { heightAt, resolveObstacles, terrainSpeed, surfaceAt, stepMaterial, crushObstacles } from './terrain.js';

export { dropFeet, inFlight } from './player/jump.js';
export { dropSite };

export function createPlayer(x, y, world) {
  const p = {
    mode: 'mech', x, y, vx: 0, vy: 0, aim: 0,
    // feet above the ground, the obstacle they stand on, s a pressed jump still counts (player/jump.js)
    z: 0, vz: 0, air: false, perch: null, barred: null, atEdge: false, jumpT: 0, boosted: false, slips: false, high: false, thrusts: PLAYER.pilot.jump.leaps, slamCd: 0, // thrusts: leaps a pilot has left until the feet are on something again; slips: on ground too steep to stand or jump on; high: up on a slope that machines keep out of
    radius: PLAYER.mech.radius,
    hp: world.mechMaxHp, maxHp: world.mechMaxHp,
    iframes: 0, flinch: 0, regenTimer: 0, // flinch: how much of the immunity comes from a hit alone
    dashT: 0, dashCd: 0, dashX: 0, dashY: 0,
    fireCd: 0, side: 1, rounds: 0, reload: 0, // the main gun's magazine (player/guns.js): shots left (a share of one while it fills), s of the reload left
    gunAsk: 0, rocketAsk: 0, // s a click on the trigger still counts (player/triggers.js)
    rocketCd: 0, rocketQueue: 0, rocketTimer: 0, rocketPrey: [],
    overcharge: 0, atStation: false, // supply stations: s that their hold on the weapons lasts (overcharge.js), standing in one
    walk: 0, fireT: 9, stepAt: 0, shoved: [],
  };
  fillMagazine(world, p);
  return p;
}

/** Has the player learned it? What a pilot does on foot needs no learning. */
export const knows = (world, p, ability) => p.mode === 'pilot' || world.abilities.has(ability);

const kit = (p) => (p.mode === 'mech' ? PLAYER.mech : PLAYER.pilot);

/** One step of the player: timers and healing, the legs, then the guns. */
export function updatePlayer(world, input, dt) {
  const p = world.player;
  rememberClicks(world, p, input, dt);
  if (p.mode === 'dropping') return;
  const k = kit(p);
  recover(world, p, dt);
  p.aim = Math.atan2(input.ay - p.y, input.ax - p.x);
  walk(world, p, k, input, dt);
  pullTriggers(world, p, k, input);
  if (p.rocketQueue > 0) launchSalvo(world, p, dt, input);
}

/** What time alone gives back: dash, guns and rockets, armour (or the pilot's breath) after a quiet spell. */
function recover(world, p, dt) {
  p.iframes = Math.max(0, p.iframes - dt);
  p.flinch = Math.max(0, p.flinch - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.fireCd = Math.max(-dt, p.fireCd - dt); // the part of a step a shot came late counts toward the next one
  p.rocketCd = Math.max(0, p.rocketCd - dt);
  p.slamCd = Math.max(0, p.slamCd - dt);
  p.fireT += dt;
  if (p.mode === 'mech') feedMagazine(world, p, dt);
  p.regenTimer += dt;
  if (p.regenTimer > PLAYER.recover.after && !p.atStation) p.hp = Math.min(p.maxHp, p.hp + PLAYER.recover.rate * p.maxHp * dt);
}

/** Dash or walk, through what gives way and around what does not, inside the arena. */
function walk(world, p, k, input, dt) {
  const [mx, my] = norm(input.mx, input.my);
  if (input.dash && p.dashCd <= 0 && knows(world, p, 'dash')) startDash(world, p, k, mx, my);
  takeOff(world, p, k, input, dt);
  if (p.dashT > 0) {
    p.dashT -= dt;
    p.vx = p.dashX * k.dash.speed;
    p.vy = p.dashY * k.dash.speed;
  } else {
    const speed = k.speed * world.speedMult * (p.z > 0 ? 1 : terrainSpeed(world.map, p.x, p.y));
    const a = approach(p.air && k.jump.drag ? k.jump.drag : (k.accel / k.speed) * (p.air ? k.jump.air : 1), dt);
    p.vx += (mx * speed - p.vx) * a;
    p.vy += (my * speed - p.vy) * a;
  }
  const { x, y } = p, stood = heightAt(world.map, x, y);
  if (world.map.steep) onSlope(world.map, p, stood, dt);
  else {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  if (!p.air) p.walk += Math.hypot(p.vx, p.vy) * dt;
  if (p.dashT > 0 && p.mode === 'mech' && isLow(p)) {
    for (const o of crushObstacles(world.map, p.x, p.y, p.radius, DESTRUCTION.dashCrush, 'player')) wreckObstacle(world, o, 'player');
    shove(world, p, k.dash.shove);
  }
  slideOff(world, p, dt);
  if (p.mode === 'mech' && !p.air) for (const o of crushObstacles(world.map, p.x, p.y, p.radius, 1, 'player', { only: 'bush' })) wreckObstacle(world, o, 'player'); // a bush is no wall to a mech
  resolveObstacles(world.map, p, p.radius, reach(p), true, world.map.steep, isFree(world.map) ?? underFeet(stood + reach(p)));
  heldByFace(world, p);
  keepOut(world, p, dt);
  if (p.walk - p.stepAt > PLAYER.stride[p.mode]) step(world, p);
  if (world.map.steep) keepBelow(world.map, p, x, y, stood);
  heldInField(world, p);
  heldAtFrontier(world, p, p.radius);
  heldAtDoor(world, p, p.radius, stood + p.z);
  overEdge(p, stood - heightAt(world.map, p.x, p.y), world.map.steep);
  leanOnShield(world, p, heightAt(world.map, p.x, p.y) + p.z, dt);
  moveFeet(world, p, k, dt);
}

/** A dash goes where the player walks, or ahead from a standstill. */
function startDash(world, p, k, mx, my) {
  [p.dashX, p.dashY] = mx || my ? [mx, my] : [Math.cos(p.aim), Math.sin(p.aim)];
  p.dashT = k.dash.time;
  p.dashCd = k.dash.cooldown * world.dashCdMult;
  p.shoved.length = 0;
  p.iframes = Math.max(p.iframes, k.dash.iFrames);
  world.events.emit('dash', { x: p.x, y: p.y, mode: p.mode });
}

function step(world, p) {
  p.stepAt = p.walk - (p.walk % PLAYER.stride[p.mode]); // on whole strides, as the drawn legs count them
  world.events.emit('footstep', { x: p.x, y: p.y, mode: p.mode, height: p.z, surface: SURFACE[surfaceAt(world.map, p.x, p.y)],
    material: stepMaterial(world.map, p.x, p.y) });
}

/**
 * A dashing mech bowls light machines over (damage, knockback, a short stun; each once per dash) and is stopped dead by
 * a heavy one, which is neither thrown nor stunned (the damage meets its armour as any other).
 */
function shove(world, p, S) {
  if (p.dashT <= 0 || p.shoved.length >= S.maxHits) return;
  world.forEnemiesNear(p.x, p.y, p.radius + S.reach + 60, (e) => {
    const def = ENEMIES[e.type];
    if (e.dead || p.dashT <= 0 || def.flying || e.z > 0 || p.shoved.includes(e)) return;
    const rr = p.radius + def.radius + S.reach;
    if (dist2(e.x, e.y, p.x, p.y) > rr * rr || p.shoved.length >= S.maxHits) return;
    p.shoved.push(e);
    const heavy = !!(def.mass > S.maxMass || def.static || def.boss);
    blowShell(world, e, S.ap, S.damage, p.dashX, p.dashY, heavy ? 0 : S.knock, 'player');
    if (!heavy && !e.dead) e.stun = Math.max(e.stun, S.stun);
    world.events.emit('shove', { x: e.x, y: e.y, enemy: e.type, blocked: heavy });
    if (!heavy) return;
    p.dashT = 0; // the mech rebounds off a charger, a hive or a titan
    p.vx = -p.dashX * S.blockKnock;
    p.vy = -p.dashY * S.blockKnock;
  });
}

/**
 * Open a mission with the player's machine still aboard the ship: it rides a platform down to where it stands, facing `yaw`. One on foot is there already.
 * world.opening {t, yaw, extra: s it falls longer than usual, for which its clock starts below 0, open: height at which it is below the clouds, clear: it goes through none}.
 */
export function startOpening(world, yaw) {
  const p = world.player, { pall } = world.map, extra = pall ? ASHPALL.fall.extra : 0, clouds = cloudsOver(world.map);
  if (p.mode !== 'mech') return;
  [p.x, p.y] = dropSite(world, p.x, p.y);
  clearSite(world, p.x, p.y);
  p.mode = 'dropping';
  world.opening = { t: -extra, yaw, extra, open: pall ? ASHPALL.open : (clouds ?? OPENING.clouds.at) - OPENING.clouds.half, clear: !pall && !isClosed(world.map) };
}

/** What is said between two moments of the drop over closed ash (map.pall), in s after its start. */
function saidOnTheWayDown(world, from, to) {
  for (const [name, when] of ASHPALL.descent.say) if (from < when && to >= when) world.events.emit(name, {});
}

/** One step of the opening drop. The battle waits for its end, which hurts nobody and costs nothing. */
export function updateOpening(world, dt) {
  const o = world.opening, p = world.player, from = o.t;
  o.t += dt;
  if (world.map.pall) saidOnTheWayDown(world, from + o.extra, o.t + o.extra);
  for (const cue of dropCues(from, o.t, o)) {
    if (cue === 'dropLand') {
      setPlatform(world, p.x, p.y, o.yaw, OPENING.clamps);
      shyFrom(world, p.x, p.y);
    }
    world.events.emit(cue, { x: p.x, y: p.y, mode: 'mech', surface: SURFACE[surfaceAt(world.map, p.x, p.y)] });
  }
  if (o.t < OPENING_TIME) return;
  world.opening = null;
  p.mode = 'mech';
  p.iframes = FAIRNESS.dropIFrames;
  setDown(world, p);
  world.ship.there = world.time + SHIP_THERE - OPENING.clamps;
  world.events.emit('dropFree', { x: p.x, y: p.y });
}

/** Count down a reinforcement drop and land it. */
export function updateRespawn(world, dt) {
  const r = world.respawn;
  if (!r) return;
  r.t -= dt;
  if (r.t > 0) return;
  world.respawn = null;
  explode(world, r.x, r.y, PLAYER.reinforce.radius, PLAYER.reinforce.damage, {
    ap: PLAYER.reinforce.ap, knock: PLAYER.reinforce.knock, source: 'pod', friendly: false, spareFuel: true,
  });
  world.events.emit('pod', { id: 'reinforce', x: r.x, y: r.y, big: true });
  setPlatform(world, r.x, r.y, world.player.aim);
  embark(world, r.x, r.y);
}

/** Put the pilot back into a freshly dropped mech. */
export function embark(world, x, y) {
  const p = world.player;
  p.mode = 'mech';
  p.x = x;
  p.y = y;
  p.radius = PLAYER.mech.radius;
  setDown(world, p);
  p.maxHp = world.mechMaxHp;
  p.hp = p.maxHp;
  p.iframes = FAIRNESS.dropIFrames;
  fillMagazine(world, p);
  world.wreck = null;
  world.events.emit('embark', { x, y });
}
