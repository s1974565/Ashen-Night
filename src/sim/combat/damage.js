// Who loses how much: enemies, the player (with the fairness caps), allies and structures, and what their end sets off.
import { BOSS_FOE, ENEMIES, FAIRNESS, GIANT, KILL_PAY, PLAYER } from '../../config/index.js';
import { dist2, norm } from '../../core/math.js';
import { earn } from '../salvage.js';
import { armorOf, penetration } from './armor.js';

/** The player goes for `e` with a weapon of theirs or a strike, whether it gets through or not. Fire that burns on by itself does not count. */
export function engage(world, e, owner = 'strike') {
  if (owner === 'player') e.foughtAt = world.time;
  else if (owner === 'strike') e.foughtAt = Math.max(e.foughtAt, world.time - BOSS_FOE.strike);
}

/** A blow of penetration `ap` against the whole shell (a blast, a field, a shove); one that does not get through does nothing. */
export function blowShell(world, e, ap, amount, kx, ky, knock, owner, from) {
  const share = penetration(ap, armorOf(e, ENEMIES[e.type].armor));
  engage(world, e, owner);
  if (share) damageEnemy(world, e, amount * share, kx, ky, knock, owner, false, from);
}

/**
 * Apply damage that is past the armour to an enemy, all of it: what a blow is worth is its damage and the share the armour lets through,
 * whoever deals it and whatever it meets. Handles knockback and death (`crit`: a weak-point hit, for the kill event; `from`: the turret behind it).
 */
export function damageEnemy(world, e, amount, kx = 0, ky = 0, knock = 0, owner = 'strike', crit = false, from = undefined) {
  if (e.dead) return;
  const def = ENEMIES[e.type];
  e.hp -= amount;
  e.flash = 0.08;
  if (e.post) e.post.alarm = true; // the whole base wakes
  if (knock && !def.static && !def.boss) {
    const k = knock / def.mass;
    e.kx += kx * k;
    e.ky += ky * k;
  }
  if (e.hp <= 0) killEnemy(world, e, owner, crit, from);
}

/** A machine goes down and the player's side gets the credit. */
export function killEnemy(world, e, owner = 'strike', crit = false, from = undefined) {
  if (e.dead) return;
  world.stats.kills++;
  world.stats.killsBy[owner]++;
  if (ENEMIES[e.type].boss) world.stats.bosses++;
  if (from) from.kills++;
  const def = ENEMIES[e.type];
  if (e.type === GIANT.enemy) earn(world, 'giant', def.salvage * e.worth);
  else earn(world, 'kills', def.salvage * e.worth * KILL_PAY);
  const p = world.player;
  if (p.mode === 'pilot') p.recall = Math.min(1, p.recall + (PLAYER.mechRecall.perKill * e.worth) / world.recallTime);
  fellEnemy(world, e, owner, crit, from);
}

/** A machine falls where it stands; on its own this counts for nobody (dawn withers what is left). */
export function fellEnemy(world, e, owner, crit = false, from = undefined) {
  e.dead = true;
  world.events.emit('kill', { x: e.x, y: e.y, id: e.id, enemy: e.type, radius: ENEMIES[e.type].radius, owner, crit, source: from?.id,
    kx: e.kx, ky: e.ky, burning: e.burn > 0 });
}

/** Damage the player, applying the per-hit cap and immunity frames. Returns damage dealt. */
export function hurtPlayer(world, amount, opts = {}) {
  const p = world.player;
  if (world.status !== 'running' || p.mode === 'dropping') return 0;
  if (p.iframes > 0) return 0;
  const capFrac = opts.friendly
    ? opts.friendlyFrac ?? FAIRNESS.friendlyFireFrac
    : p.mode === 'mech' ? FAIRNESS.maxHitFracMech : FAIRNESS.maxHitFracPilot;
  const dmg = Math.min(amount, p.maxHp * capFrac);
  p.hp -= dmg;
  p.regenTimer = 0;
  world.stats.damageTaken += dmg;
  if (opts.contact) p.iframes = FAIRNESS.contactIFrames;
  else p.iframes = Math.max(p.iframes, FAIRNESS.hitIFrames);
  if (opts.kx || opts.ky) {
    const m = PLAYER[p.mode].pushed;
    p.vx += (opts.kx || 0) * m;
    p.vy += (opts.ky || 0) * m;
  }
  world.events.emit('hurt', { amount: dmg, frac: dmg / p.maxHp, x: p.x, y: p.y, friendly: !!opts.friendly, fromX: opts.fromX, fromY: opts.fromY });
  if (p.hp <= 0) {
    if (p.mode === 'mech') ejectPilot(world);
    else if (world.reinforce > 0 || world.dawn) {
      // a reinforcement: the pilot is pulled out and a fresh mech drops on the same spot or at the rally point (after dawn it costs nothing)
      if (!world.dawn) world.reinforce--;
      p.hp = 0;
      p.mode = 'dropping';
      const [x, y] = world.rally ?? [p.x, p.y];
      world.respawn = { x, y, t: PLAYER.reinforce.delay, total: PLAYER.reinforce.delay };
      world.mechPending = false;
      world.pickups = world.pickups.filter((k) => k.kind !== 'mech'); // the one that was called (one still falling: updateBeacons)
      world.events.emit('reinforce', { x, y, left: world.reinforce });
    } else {
      p.hp = 0;
      world.status = 'lost';
      world.events.emit('pilotDown', { x: p.x, y: p.y });
    }
  }
  return dmg;
}

/** Mech destroyed: the pilot is thrown clear with immunity, never killed outright. */
function ejectPilot(world) {
  const p = world.player;
  world.wreck = { x: p.x, y: p.y, t: 0 };
  p.mode = 'pilot';
  p.reload = 0;
  p.maxHp = world.pilotMaxHp;
  p.hp = p.maxHp;
  p.radius = PLAYER.pilot.radius;
  p.iframes = FAIRNESS.ejectIFrames;
  p.recall = 0;
  p.rocketQueue = 0;
  world.stats.ejects++;
  world.events.emit('eject', { x: p.x, y: p.y });
  const E = PLAYER.eject;
  for (const e of world.enemies) {
    if (dist2(e.x, e.y, p.x, p.y) < E.radius ** 2) blowShell(world, e, E.ap, E.damage, ...norm(e.x - p.x, e.y - p.y), E.knock);
  }
}

/** Damage an allied unit. opts: {friendly, kx, ky}. Allies have no cap: keep them out of your own strikes. */
export function damageAlly(world, a, amount, opts = {}) {
  if (a.dead) return;
  a.hp -= amount;
  a.flash = 0.1;
  if (opts.kx || opts.ky) { a.vx += opts.kx || 0; a.vy += opts.ky || 0; }
  world.events.emit('allyHit', { x: a.x, y: a.y });
  if (a.hp <= 0) {
    a.dead = true;
    world.stats.allyLosses++;
    world.events.emit('allyDown', { x: a.x, y: a.y, id: a.id, allyType: a.type, name: a.name, friendly: !!opts.friendly });
  }
}

/** A building, a gate or a truck is hit; a truck reports its own loss (truckLost, sim/director/convoy.js). whole: past the guard of a held site. */
export function damageStructure(world, s, amount, whole = false) {
  if (s.hp <= 0 || s.sealed || world.dawn || world.metAt !== null) return; // what stands when the night's work is done stands
  if (s.guard !== undefined && !whole) { // no more than it may lose for now (sim/director/care.js)
    amount = Math.min(amount, s.guard);
    s.guard -= amount;
  }
  s.hp -= amount;
  s.flash = 0.1;
  s.calm = 0;
  if (s.hp <= 0) {
    s.hp = 0;
    if (s.kind !== 'truck') world.events.emit('structureDown', { x: s.x, y: s.y, kind: s.kind, name: s.name });
  }
}
