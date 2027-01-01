import type { EnemyType, Owner, Player, Site, Enemy, Ally, Sentry, Wing, World, HitOptions } from '../types.ts';
import type { Point } from '../../core/math.ts';
// Who loses how much: enemies, the player (with the fairness caps), allies and structures, and what their end sets off.
import { ALLIES, BOSS_FOE, ENEMIES, ENEMY_AI, EXPLOSION, FAIRNESS, GIANT, KILL_PAY, OWN_FIRE, PLAYER, STRIKES, STRIKE_RULES } from '../../config/index.ts';
import { fading } from '../../core/battle/falloff.ts';
import { dist2, norm } from '../../core/math.ts';
import { landingGround } from '../clearsky.ts';
import { comeClear } from '../gunnery.ts';
import { giveUpMech, hasSpare, spendMech } from '../mechcall.ts';
import { isSafe, loseNight } from '../outcome.ts';
import { earn } from '../salvage.ts';
import { layWreck } from '../wrecks.ts';
import { heightAt } from '../terrain.ts';
import { weakBlast } from './blast.ts';
import { armorOf, levelOf, penetration } from './armor.ts';
import { meetPlates } from './plates.ts';
import { blowScutes } from './scutes.ts';

function alertToPlayer(enemy: Enemy, now: number) {
  const { time, look } = ENEMY_AI.retaliation;
  if (!enemy.grip && now >= enemy.retaliationUntil) enemy.retarget = Math.min(enemy.retarget, look);
  enemy.retaliationUntil = now + time;
}

export function engage(world: World, enemy: Enemy, owner: Owner = 'strike') {
  const def = ENEMIES[enemy.type];
  if (owner === 'player' || (owner === 'strike' && def.static)) enemy.foughtAt = world.time;
  else if (owner === 'strike') enemy.foughtAt = Math.max(enemy.foughtAt, world.time - BOSS_FOE.strike);

  if (enemy.dead || def.static || world.time < enemy.grudge) return;
  if (def.boss) {
    if (owner === 'player' || owner === 'strike') enemy.grudge = world.time + ENEMY_AI.bossTarget.grudge;
    return;
  }
  if (owner !== 'player') return;
  const { radius } = ENEMY_AI.retaliation;
  const { x, y } = enemy, now = world.time;
  alertToPlayer(enemy, now);
  world.forEnemiesNear(x, y, radius, other => {
    if (other === enemy || other.dead || other.post || other.grip || now < other.grudge) return;
    if (dist2(x, y, other.x, other.y) > radius * radius) return;
    const kind = ENEMIES[other.type];
    if (!kind.static && !kind.boss) alertToPlayer(other, now);
  });
}

interface BlastHit { from?: Sentry | Wing; torn?: boolean; weak: number; playerRound?: boolean }

/** Apply armour and plate wear once, then take the stronger of shell and exposed weak damage. */
export function blowShell(world: World, enemy: Enemy, ap: number, amount: number, kx?: number, ky?: number, knock?: number, owner?: Owner, blast?: BlastHit) {
  const share = penetration(ap, armorOf(enemy, levelOf(enemy.type, blast?.torn ? 'torn' : 'shell')));
  engage(world, enemy, owner);
  const open = enemy.scutes ? blowScutes(world, enemy, ap, amount, kx, ky) : 1;
  const shell = amount * share * open, weak = blast?.weak ?? 0, best = Math.max(shell, weak);
  if (!best) return;
  const taken = blast?.playerRound ? best : bite(world, enemy, best);
  damageEnemy(world, enemy, taken, kx, ky, knock, owner, weak > shell && owner === 'player', blast?.from);
}

/** What a blow of `amount` that is not one of the player's own guns or rockets really takes: from a giant with a guard (GIANT.guard) no more than it can lose in that time, until the fleet is called. */
export function bite(world: World, enemy: Enemy, amount: number) {
  if (!enemy.guard || world.fleet) return amount;
  const { burst, rate } = GIANT.guard, guard = enemy.guard;
  guard.left = Math.min(burst, guard.left + (world.time - guard.at) * rate);
  guard.at = world.time;
  const taken = Math.min(amount, guard.left * enemy.maxHp);
  guard.left -= taken / enemy.maxHp;
  return taken;
}

/**
 * Apply damage that is past the armour to an enemy, all of it: what a blow is worth is its damage and the share the armour lets through,
 * whoever deals it and whatever it meets. Handles knockback and death (`crit`: a weak-point hit, for the kill event; `from`: the turret behind it).
 */
export function damageEnemy(world: World, enemy: Enemy, amount: number, kx = 0, ky = 0, knock = 0, owner: Owner = 'strike', crit = false, from: Sentry | Wing | undefined = undefined) {
  if (enemy.dead) return;
  const def = ENEMIES[enemy.type];
  enemy.hp -= amount;
  enemy.flash = 0.08;
  if (enemy.post) enemy.post.alarm = true; // the whole base wakes
  if (knock && !def.static && !def.boss) {
    const impulse = knock / def.mass;
    enemy.kx += kx * impulse;
    enemy.ky += ky * impulse;
  }
  if (!(enemy.hp > 0)) killEnemy(world, enemy, owner, crit, from); // also when it is no number: nobody lives on because of that
}

/** The player's side gets the credit for one of `type`. */
export function credit(world: World, type: EnemyType, worth: number, owner: Owner, from?: Sentry | Wing) {
  world.stats.kills++;
  world.stats.killsBy[owner]++;
  if (from) from.kills++;
  const pay = ENEMIES[type].salvage * worth;
  if (type === GIANT.enemy) earn(world, 'giant', pay);
  else earn(world, 'kills', pay * KILL_PAY);
}

/** A machine goes down. */
export function killEnemy(world: World, enemy: Enemy, owner: Owner = 'strike', crit = false, from: Sentry | Wing | undefined = undefined) {
  if (enemy.dead) return;
  credit(world, enemy.type, enemy.worth, owner, from);
  fellEnemy(world, enemy, owner, crit, from);
}

/** A machine falls where it stands; on its own this counts for nobody (dawn withers what is left). */
export function fellEnemy(world: World, enemy: Enemy, owner: Owner | 'dawn', crit = false, from: Sentry | Wing | undefined = undefined) {
  enemy.dead = true;
  enemy.felledBy = owner;
  const stays = layWreck(world, enemy);
  world.events.emit('kill', { x: enemy.x, y: enemy.y, id: enemy.id, enemy: enemy.type, radius: ENEMIES[enemy.type].radius, owner, crit, source: from?.id,
    kx: enemy.kx, ky: enemy.ky, stays });
}

/** The most one hit may take, as a share of all their health. Nothing softens what they called down on themselves. */
function capOf(player: Player, { own, crushed, friendly, friendlyFrac }: HitOptions) {
  if (own || crushed) return Infinity;
  if (friendly) return friendlyFrac ?? FAIRNESS.friendlyFireFrac;
  return player.mode === 'mech' ? FAIRNESS.maxHitFracMech : FAIRNESS.maxHitFracPilot;
}

/**
 * Damage the player, applying the per-hit cap and immunity frames. own: by their own strike, in full; a dash, a landing or being thrown clear protects from that
 * too, the moment after another hit does not. crushed: by what falls on them, in full, and nothing protects from it. Returns damage dealt.
 */
export function hurtPlayer(world: World, amount: number, opts: HitOptions = {}) {
  const player = world.player;
  if (world.status !== 'running' || player.mode === 'dropping') return 0;
  if (!opts.crushed && player.iframes > (opts.own ? player.flinch : 0)) return 0;
  const dmg = Math.min(amount, player.maxHp * capOf(player, opts), opts.own || opts.crushed ? Math.max(player.hp, 0) : Infinity);
  player.hp -= dmg;
  player.regenTimer = 0;
  world.stats.damageTaken += dmg;
  const flinch = opts.contact ? FAIRNESS.contactIFrames : FAIRNESS.hitIFrames;
  if (flinch && flinch >= player.iframes) player.iframes = player.flinch = flinch;
  if (opts.kx || opts.ky) {
    const multiplier = PLAYER[player.mode].pushed;
    player.vx += (opts.kx || 0) * multiplier;
    player.vy += (opts.ky || 0) * multiplier;
  }
  world.events.emit(
    'hurt',
    { amount: dmg, frac: dmg / player.maxHp, x: player.x, y: player.y, friendly: !!(opts.friendly || opts.own), own: !!opts.own, fromX: opts.fromX, fromY: opts.fromY }
  );
  if (player.hp > 0) return dmg;
  player.medkitTime = 0;
  if (player.mode === 'mech') ejectPilot(world, !!opts.own);
  else if (hasSpare(world)) reinforcePlayer(world);
  else {
    player.hp = 0;
    const own = !!opts.own || world.time - world.ownFire.lostMech < OWN_FIRE.blame;
    if (loseNight(world, 'pilot')) world.lostBy = own ? 'own' : 'swarm';
    world.events.emit('pilotDown', { x: player.x, y: player.y, own });
  }
  return dmg;
}

/** The pilot is pulled out and a fresh mech drops on the same spot or at the rally point, or by it where people are. It is the one they had called, or one more out of the reserve. */
function reinforcePlayer(world: World) {
  const player = world.player, [worldX, worldY] = landingGround(world, ...(world.rally ?? [player.x, player.y]), PLAYER.mech.radius, STRIKE_RULES.podSearch), { delay } = PLAYER.reinforce;
  if (!world.mechPending) spendMech(world);
  player.hp = 0;
  player.mode = 'dropping';
  comeClear(world, STRIKES.mechdrop, { x: worldX, y: worldY });
  world.respawn = { x: worldX, y: worldY, t: delay, total: delay };
  giveUpMech(world);
  world.events.emit('reinforce', { x: worldX, y: worldY, left: world.reinforce });
}

/** Mech destroyed: the pilot is thrown clear with immunity, never killed outright. own: by the player's own fire. */
function ejectPilot(world: World, own: boolean) {
  const player = world.player;
  world.wreck = { x: player.x, y: player.y, t: 0 };
  player.mode = 'pilot';
  player.reload = 0;
  player.maxHp = PLAYER.pilot.hp;
  player.hp = player.maxHp;
  player.radius = PLAYER.pilot.radius;
  player.iframes = FAIRNESS.ejectIFrames;
  player.flinch = 0;
  if (own) world.ownFire.lostMech = world.time;
  player.rocketQueue = 0;
  Object.assign(player, { vz: PLAYER.eject.up, air: true, boosted: false, perch: null, thrusts: PLAYER.pilot.jump.leaps });
  world.stats.ejects++;
  world.events.emit('eject', { x: player.x, y: player.y, own });
  const EJECT = PLAYER.eject;
  const pressure = { ...EJECT, x: player.x, y: player.y, z: heightAt(world.map, player.x, player.y) + player.z, fade: fading(EXPLOSION.fall) };
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    const amount = dist2(enemy.x, enemy.y, player.x, player.y) < EJECT.radius ** 2 ? EJECT.damage : 0;
    const weak = weakBlast(world, enemy, pressure);
    if (amount || weak) blowShell(world, enemy, EJECT.ap, amount, ...norm(enemy.x - player.x, enemy.y - player.y), EJECT.knock, 'strike', { weak });
  }
}

/** Damage an allied unit. opts: {friendly, own, kx, ky}. Allies have no cap: keep them out of your own strikes. */
export function damageAlly(world: World, ally: Ally, amount: number, opts: HitOptions = {}) {
  if (ally.dead) return;
  ally.hp -= amount;
  ally.flash = 0.1;
  const { pushed = 1 } = ALLIES[ally.type];
  ally.vx += (opts.kx || 0) * pushed;
  ally.vy += (opts.ky || 0) * pushed;
  world.events.emit('allyHit', { x: ally.x, y: ally.y });
  if (!(ally.hp > 0)) {
    ally.dead = true;
    world.stats.allyLosses++;
    world.events.emit('allyDown', { x: ally.x, y: ally.y, id: ally.id, allyType: ally.type, name: ally.name, friendly: !!(opts.friendly || opts.own) });
  }
}

/** A building, a gate or a truck is hit; a truck and a train report their own loss (truckLost, trainDown: sim/director/). whole: past the guard of a held site; own: by the player's own strike, whole and on one whose turn has not come too. */
export function damageStructure(world: World, site: Site, amount: number, whole = false, own = false) {
  if (site.hp <= 0 || (site.sealed && !own) || isSafe(world) || world.metAt !== null) return; // what stands when the night's work is done stands
  if (site.guard !== undefined && !whole && !own) { // no more than it may lose for now (sim/director/care.ts)
    amount = Math.min(amount, site.guard);
    site.guard -= amount;
  }
  site.hp -= amount;
  site.flash = 0.1;
  site.calm = 0;
  if (site.hp <= 0) {
    site.hp = 0;
    world.ownFire.site = own;
    if (site.kind !== 'truck' && site.kind !== 'train') world.events.emit('structureDown', { x: site.x, y: site.y, kind: site.kind, name: site.name, own });
  }
}

/** Can the swarm harm this turret? Not one that it leaves alone (`spared`), nor one without a hull of its own. */
export const breakable = (sentry: Sentry) => !sentry.dead && sentry.hp < Infinity && !sentry.def.spared;

/** A turret stops for good; updateSentries takes it off the field. */
export function endSentry(sentry: Sentry, cause: string) {
  if (sentry.dead) return;
  sentry.dead = true;
  sentry.end = cause;
}

/** A turret is hit, by the swarm or by the player's own strike: its plates first (plates.ts), then the gun. from: {x, y} where the blow came from. */
export function damageSentry(world: World, sentry: Sentry, amount: number, own = false, from: Point = sentry) {
  if (own ? sentry.dead : !breakable(sentry)) return;
  sentry.hp = Math.max(0, sentry.hp - meetPlates(world, sentry, amount, from));
  world.events.emit('allyHit', { x: sentry.x, y: sentry.y });
  if (sentry.hp <= 0) endSentry(sentry, own ? 'own' : 'lost');
}
