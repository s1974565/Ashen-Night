// Who loses how much: enemies, the player (with the fairness caps), allies and structures, and what their end sets off.
import { ALLIES, BOSS_FOE, ENEMIES, FAIRNESS, GIANT, KILL_PAY, OWN_FIRE, PLAYER, STRIKE_RULES } from '../../config/index.js';
import { dist2, norm } from '../../core/math.js';
import { provoke } from '../grudge.js';
import { landingGround } from '../clearsky.js';
import { comeClear } from '../gunnery.js';
import { giveUpMech, hasSpare, spendMech } from '../mechcall.js';
import { isSafe, loseNight } from '../outcome.js';
import { earn } from '../salvage.js';
import { layWreck } from '../wrecks.js';
import { armorOf, levelOf, penetration } from './armor.js';
import { meetPlates } from './plates.js';
import { blowScutes } from './scutes.js';

/** The player goes for `e` with a weapon of theirs or a strike, whether it gets through or not. Fire that burns on by itself does not count. */
export function engage(world, e, owner = 'strike') {
  if (owner === 'player' || owner === 'strike') provoke(world, e);
  if (owner === 'player') e.foughtAt = world.time;
  else if (owner === 'strike') e.foughtAt = Math.max(e.foughtAt, world.time - BOSS_FOE.strike);
}

/** A blow of penetration `ap` against the whole shell (a blast, a field, a shove), or the `part` it goes off on (armor.js); one that does not get through does nothing. */
export function blowShell(world, e, ap, amount, kx, ky, knock, owner, from, part = 'shell') {
  const share = penetration(ap, armorOf(e, levelOf(e.type, part)));
  engage(world, e, owner);
  const open = e.scutes ? blowScutes(world, e, ap, amount, kx, ky) : 1;
  if (share * open) damageEnemy(world, e, bite(world, e, amount * share * open), kx, ky, knock, owner, false, from);
}

/** What a blow of `amount` that is not one of the player's own guns or rockets really takes: from a giant with a guard (GIANT.guard) no more than it can lose in that time, until the fleet is called. */
export function bite(world, e, amount) {
  if (!e.guard || world.fleet) return amount;
  const { burst, rate } = GIANT.guard, g = e.guard;
  g.left = Math.min(burst, g.left + (world.time - g.at) * rate);
  g.at = world.time;
  const taken = Math.min(amount, g.left * e.maxHp);
  g.left -= taken / e.maxHp;
  return taken;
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
  if (!(e.hp > 0)) killEnemy(world, e, owner, crit, from); // also when it is no number: nobody lives on because of that
}

/** The player's side gets the credit for one of `type`. */
export function credit(world, type, worth, owner, from) {
  world.stats.kills++;
  world.stats.killsBy[owner]++;
  if (from) from.kills++;
  const pay = ENEMIES[type].salvage * worth;
  if (type === GIANT.enemy) earn(world, 'giant', pay);
  else earn(world, 'kills', pay * KILL_PAY);
}

/** A machine goes down. */
export function killEnemy(world, e, owner = 'strike', crit = false, from = undefined) {
  if (e.dead) return;
  credit(world, e.type, e.worth, owner, from);
  fellEnemy(world, e, owner, crit, from);
}

/** A machine falls where it stands; on its own this counts for nobody (dawn withers what is left). */
export function fellEnemy(world, e, owner, crit = false, from = undefined) {
  e.dead = true;
  e.felledBy = owner;
  const stays = layWreck(world, e);
  world.events.emit('kill', { x: e.x, y: e.y, id: e.id, enemy: e.type, radius: ENEMIES[e.type].radius, owner, crit, source: from?.id,
    kx: e.kx, ky: e.ky, stays });
}

/** The most one hit may take, as a share of all their health. Nothing softens what they called down on themselves. */
function capOf(p, { own, crushed, friendly, friendlyFrac }) {
  if (own || crushed) return Infinity;
  if (friendly) return friendlyFrac ?? FAIRNESS.friendlyFireFrac;
  return p.mode === 'mech' ? FAIRNESS.maxHitFracMech : FAIRNESS.maxHitFracPilot;
}

/**
 * Damage the player, applying the per-hit cap and immunity frames. own: by their own strike, in full; a dash, a landing or being thrown clear protects from that
 * too, the moment after another hit does not. crushed: by what falls on them, in full, and nothing protects from it. Returns damage dealt.
 */
export function hurtPlayer(world, amount, opts = {}) {
  const p = world.player;
  if (world.status !== 'running' || p.mode === 'dropping') return 0;
  if (!opts.crushed && p.iframes > (opts.own ? p.flinch : 0)) return 0;
  const dmg = Math.min(amount, p.maxHp * capOf(p, opts), opts.own || opts.crushed ? Math.max(p.hp, 0) : Infinity);
  p.hp -= dmg;
  p.regenTimer = 0;
  world.stats.damageTaken += dmg;
  const flinch = opts.contact ? FAIRNESS.contactIFrames : FAIRNESS.hitIFrames;
  if (flinch && flinch >= p.iframes) p.iframes = p.flinch = flinch;
  if (opts.kx || opts.ky) {
    const m = PLAYER[p.mode].pushed;
    p.vx += (opts.kx || 0) * m;
    p.vy += (opts.ky || 0) * m;
  }
  world.events.emit('hurt', { amount: dmg, frac: dmg / p.maxHp, x: p.x, y: p.y, friendly: !!(opts.friendly || opts.own), own: !!opts.own, fromX: opts.fromX, fromY: opts.fromY });
  if (p.hp > 0) return dmg;
  if (p.mode === 'mech') ejectPilot(world, !!opts.own);
  else if (hasSpare(world)) reinforcePlayer(world);
  else {
    p.hp = 0;
    const own = !!opts.own || world.time - world.ownFire.lostMech < OWN_FIRE.blame;
    if (loseNight(world, 'pilot')) world.lostBy = own ? 'own' : 'swarm';
    world.events.emit('pilotDown', { x: p.x, y: p.y, own });
  }
  return dmg;
}

/** The pilot is pulled out and a fresh mech drops on the same spot or at the rally point, or by it where people are. It is the one they had called, or one more out of the reserve. */
function reinforcePlayer(world) {
  const p = world.player, [x, y] = landingGround(world, ...(world.rally ?? [p.x, p.y]), PLAYER.mech.radius, STRIKE_RULES.podSearch), { delay } = PLAYER.reinforce;
  if (!world.mechPending) spendMech(world);
  p.hp = 0;
  p.mode = 'dropping';
  comeClear(world, { kind: 'mechdrop' }, { x, y });
  world.respawn = { x, y, t: delay, total: delay };
  giveUpMech(world);
  world.events.emit('reinforce', { x, y, left: world.reinforce });
}

/** Mech destroyed: the pilot is thrown clear with immunity, never killed outright. own: by the player's own fire. */
function ejectPilot(world, own) {
  const p = world.player;
  world.wreck = { x: p.x, y: p.y, t: 0 };
  p.mode = 'pilot';
  p.reload = 0;
  p.maxHp = PLAYER.pilot.hp;
  p.hp = p.maxHp;
  p.radius = PLAYER.pilot.radius;
  p.iframes = FAIRNESS.ejectIFrames;
  p.flinch = 0;
  if (own) world.ownFire.lostMech = world.time;
  p.rocketQueue = 0;
  Object.assign(p, { vz: PLAYER.eject.up, air: true, boosted: false, perch: null, thrusts: PLAYER.pilot.jump.leaps }); // high into the air
  world.stats.ejects++;
  world.events.emit('eject', { x: p.x, y: p.y, own });
  const E = PLAYER.eject;
  for (const e of world.enemies) {
    if (dist2(e.x, e.y, p.x, p.y) < E.radius ** 2) blowShell(world, e, E.ap, E.damage, ...norm(e.x - p.x, e.y - p.y), E.knock);
  }
}

/** Damage an allied unit. opts: {friendly, own, kx, ky}. Allies have no cap: keep them out of your own strikes. */
export function damageAlly(world, a, amount, opts = {}) {
  if (a.dead) return;
  a.hp -= amount;
  a.flash = 0.1;
  const { pushed = 1 } = ALLIES[a.type];
  a.vx += (opts.kx || 0) * pushed;
  a.vy += (opts.ky || 0) * pushed;
  world.events.emit('allyHit', { x: a.x, y: a.y });
  if (!(a.hp > 0)) {
    a.dead = true;
    world.stats.allyLosses++;
    world.events.emit('allyDown', { x: a.x, y: a.y, id: a.id, allyType: a.type, name: a.name, friendly: !!(opts.friendly || opts.own) });
  }
}

/** A building, a gate or a truck is hit; a truck and a train report their own loss (truckLost, trainDown: sim/director/). whole: past the guard of a held site; own: by the player's own strike, whole and on one whose turn has not come too. */
export function damageStructure(world, s, amount, whole = false, own = false) {
  if (s.hp <= 0 || (s.sealed && !own) || isSafe(world) || world.metAt !== null) return; // what stands when the night's work is done stands
  if (s.guard !== undefined && !whole && !own) { // no more than it may lose for now (sim/director/care.js)
    amount = Math.min(amount, s.guard);
    s.guard -= amount;
  }
  s.hp -= amount;
  s.flash = 0.1;
  s.calm = 0;
  if (s.hp <= 0) {
    s.hp = 0;
    world.ownFire.site = own;
    if (s.kind !== 'truck' && s.kind !== 'train') world.events.emit('structureDown', { x: s.x, y: s.y, kind: s.kind, name: s.name, own });
  }
}

/** Can the swarm harm this turret? Not one that it leaves alone (`spared`), nor one without a hull of its own. */
export const breakable = (s) => !s.dead && s.hp < Infinity && !s.def.spared;

/** A turret stops for good; updateSentries takes it off the field. */
export function endSentry(s, cause) {
  if (s.dead) return;
  s.dead = true;
  s.end = cause;
}

/** A turret is hit, by the swarm or by the player's own strike: its plates first (plates.js), then the gun. from: {x, y} where the blow came from. */
export function damageSentry(world, s, amount, own = false, from = s) {
  if (own ? s.dead : !breakable(s)) return;
  s.hp = Math.max(0, s.hp - meetPlates(world, s, amount, from));
  world.events.emit('allyHit', { x: s.x, y: s.y });
  if (s.hp <= 0) endSentry(s, own ? 'own' : 'lost');
}
