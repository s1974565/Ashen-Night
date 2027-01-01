// What an ally knows: the nearest threat (seen or heard), the melee machines on top of it and the way out from them, the
// target it wants (fire is spread over the crowd; rocket units look for the best blast), and the big enemies worth a
// radio call.
import { ALLIES, ALLY_AI, ALLY_CALLOUTS, ENEMIES } from '../../config/index.ts';
import { dist2, lerp } from '../../core/math.ts';
import { armorOf, canHurt, getsThrough, markOn, penetration } from '../combat.ts';
import { lostOnShield, shieldMark } from '../shields.ts';
import { feetAt, gateEntry, heightAt, lineOfSight, shotBlocked } from '../terrain.ts';
import { callout } from './callouts.ts';
import { roll, setTarget, squadState } from './state.ts';
import type { AllyDef, Enemy, Ally, Group, World } from '../types.ts';
import type { GameMap } from '../terrain.ts';

const KITE = ALLY_AI.kite, BIG = ALLY_AI.bigThreat, TARGET = ALLY_AI.target, BLAST = ALLY_AI.blast;
const RANK = 1e6; // a hunter's scores: whatever is of a lower rank is this much better than any of the next
const OVER_STEP = 8; // sample spacing when checking a shot over low cover

/** Per enemy type: melee (no shots of its own: the kind that swarms a position) and big. */
const TRAITS = Object.fromEntries(Object.entries(ENEMIES).map(([type, definition]) => [type, {
  melee: !definition.range && !definition.burst && !definition.rangeMax && !definition.static,
  big: definition.radius >= BIG.radius || definition.height >= BIG.height,
}]));

/**
 * Can a shot from (x, y) at height z0 above the ground reach (tx, ty) at height z1? Low obstacles right in front of the
 * shooter are cleared if the shot passes over them (bullets fly in 3D); anything beyond that must leave a clear line,
 * unless the target is `big`: a shot at one that stands above the houses clears whatever it passes over on the way.
 */
export function clearShot(map: GameMap, pointX: number, pointY: number, z0: number, tx: number, ty: number, z1: number, big: boolean, shooterFeet?: number, targetFeet?: number) {
  // The bare height grid runs under a flood door. Sight from the bridge starts up on the deck.
  if (map.decks) {
    z0 += shooterFeet ?? heightAt(map, pointX, pointY);
    z1 += targetFeet ?? heightAt(map, tx, ty);
    if (gateEntry(map.decks, pointX, pointY, z0, tx, ty, z1) <= 1) return false;
  }
  if (lineOfSight(map, pointX, pointY, tx, ty)) return true;
  const distance = Math.hypot(tx - pointX, ty - pointY);
  if (distance < 1e-6) return true;
  const full = big || !!map.decks;
  const reach = full ? distance : Math.min(ALLY_AI.overReach, distance * 0.5), ux = (tx - pointX) / distance, uy = (ty - pointY) / distance;
  for (let offset = OVER_STEP; offset <= reach; offset += OVER_STEP) {
    const x = pointX + ux * offset, y = pointY + uy * offset;
    const up = lerp(z0, z1, offset / distance) - (map.decks ? heightAt(map, x, y) : 0);
    if ((map.decks && up <= 0) || shotBlocked(map, x, y, up)) return false;
  }
  return full || lineOfSight(map, pointX + ux * reach, pointY + uy * reach, tx, ty);
}

// scan scratch (one scan at a time, no closure per call)
type Gun = AllyDef | Pick<AllyDef, 'muzzleZ' | 'range' | 'ap'>;
interface Scan {
  world: World | null; claims: Map<number, number> | null;
  def: Gun | null; damage: number; rng: Ally['ai']['rng'] | null;
  x: number; y: number; feet: number; ux: number; uy: number; range2: number;
  threat: Enemy | null; threatD2: number; close: number; awayX: number; awayY: number;
  target: Enemy | null; high: boolean; score: number; bigSeen: Enemy | null; seen: number; cx: number; cy: number; value: number;
}
// Set before the synchronous search and cleared as soon as it returns.
type FiringScan = Scan & { world: World; def: Gun };
type MainScan = FiringScan & { claims: Map<number, number>; def: AllyDef };
type BlastScan = MainScan & { def: { splash: number; prefers: number } };
const SCAN: Scan = {
  world: null, claims: null, def: null, damage: 0, rng: null, x: 0, y: 0, feet: 0, ux: 0, uy: 0, range2: 0, threat: null, threatD2: 0, close: 0, awayX: 0, awayY: 0,
  target: null, high: false, score: 0, bigSeen: null, seen: 0, cx: 0, cy: 0, value: 0,
};
const PICKS = new Array<Enemy | null>(BLAST.samples).fill(null); // enemies a rocket unit considers

/** Can it hit the enemy, at its `spot`? */
function canHit(enemy: Enemy, spot = 'soft') {
  const { world, x: pointX, y: pointY, def } = SCAN as FiringScan, { map } = world;
  const main = map.decks && 'height' in def ? def : null;
  const mark = markOn(enemy, main && spot === 'soft' ? 'body' : spot, pointX, pointY);
  let tx = enemy.x, ty = enemy.y, up = mark.up;
  if (main) {
    // A low round must clear the lip on its way to the near edge of the body.
    tx += mark.x;
    ty += mark.y;
    up = Math.max(up, main.skims ?? 0);
    if (mark.rim && !main.rocket) {
      const trim = Math.min(1, mark.rim / Math.hypot(tx - pointX, ty - pointY));
      tx += (pointX - tx) * trim;
      ty += (pointY - ty) * trim;
    }
  }
  const feet = map.decks ? feetAt(map, enemy.x, enemy.y, ENEMIES[enemy.type].height) : 0;
  return clearShot(map, pointX, pointY, def.muzzleZ, tx, ty, up, TRAITS[enemy.type].big, SCAN.feet, feet) && !lostOnShield(
    world, pointX, pointY, heightAt(map, pointX, pointY) + def.muzzleZ, enemy.x, enemy.y,
    heightAt(map, enemy.x, enemy.y) + up
  );
}

/** What a hunter takes first: 0 a large machine right beside it, 1 a giant, 2 a large machine that is `near`, 3 a piece of a base, 4 a large machine farther off, 5 the rest. */
function rankOf({ type }: Enemy, distance: number, { beside, near }: AllyDef) {
  const { radius, static: fixed, strides } = ENEMIES[type], gap = distance - radius;
  if (!TRAITS[type].big) return 5;
  if (strides) return 1;
  if (fixed) return 3;
  return gap < beside! ? 0 : gap < near! ? 2 : 4;
}

function scanOne(enemy: Enemy) {
  if (enemy.dead || enemy.post?.spared) return; // those are the player's
  const scan = SCAN as MainScan, dx = enemy.x - scan.x, dy = enemy.y - scan.y, distanceSq = dx * dx + dy * dy, traits = TRAITS[enemy.type];
  if (distanceSq < scan.threatD2) { scan.threatD2 = distanceSq; scan.threat = enemy; }
  if (traits.melee && distanceSq < KITE.radius * KITE.radius && distanceSq > 1e-6) {
    const distance = Math.sqrt(distanceSq), weight = (1 - distance / KITE.radius) / distance;
    scan.close++;
    scan.awayX -= dx * weight;
    scan.awayY -= dy * weight;
  }
  const giant = ENEMIES[enemy.type].strides, reach = giant ? scan.def.range + ENEMIES[enemy.type].radius : 0;
  if (distanceSq > Math.max(scan.range2, reach * reach)) return;
  if (traits.big && !scan.bigSeen && canHit(enemy)) scan.bigSeen = enemy;
  if (scan.def.rocket) { if (canHurt(scan.def.ap, enemy, true)) sample(enemy, distanceSq); return; }
  if (!getsThrough(scan.def.ap, enemy, scan.x, scan.y)) return;
  const distance = Math.sqrt(distanceSq) + 1e-6, off = 1 - (dx * scan.ux + dy * scan.uy) / distance;
  const claims = scan.claims.get(enemy.id);
  let score = distance * (1 + TARGET.sector * off);
  if (claims) score *= 1 + TARGET.claim * claims * Math.min(1, (TARGET.salvo * scan.damage) / enemy.hp);
  if (scan.def.hunts) score = rankOf(enemy, distance, scan.def) * RANK + (traits.big ? score : score / enemy.maxHp ** scan.def.hunts);
  if (score >= scan.score) return;
  const sees = canHit(enemy);
  if (!sees && !(giant && canHit(enemy, 'high'))) return; // a giant stands above what hides its body
  scan.score = score;
  scan.target = enemy;
  scan.high = !sees;
}

/** Keep an even sample (a reservoir) of the enemies in range whose blast would burst clear of the shooter and of the player's hull. */
function sample(enemy: Enemy, distanceSq: number) {
  const player = SCAN.world!.player;
  if (distanceSq < BLAST.minDist * BLAST.minDist || dist2(enemy.x, enemy.y, player.x, player.y) < BLAST.clear * BLAST.clear) return;
  const sampleNumber = SCAN.seen++, sampleIndex = sampleNumber < PICKS.length ? sampleNumber : SCAN.rng!.int(0, sampleNumber);
  if (sampleIndex < PICKS.length) PICKS[sampleIndex] = enemy;
}

function addValue(enemy: Enemy) {
  const scan = SCAN as BlastScan;
  if (!enemy.dead && dist2(enemy.x, enemy.y, scan.cx, scan.cy) < scan.def.splash * scan.def.splash) {
    scan.value += Math.min(enemy.hp, scan.damage * penetration(scan.def.ap, armorOf(enemy, ENEMIES[enemy.type].armor)));
  }
}

/** Of the sampled enemies, the one whose blast takes off the most hp, a little less for far or already chosen ones, much less for thin-skinned ones. */
function bestBlast() {
  const scan = SCAN as BlastScan;
  let best = null, bestV = 0;
  for (let sampleNumber = Math.min(scan.seen, PICKS.length) - 1; sampleNumber >= 0; sampleNumber--) {
    const enemy = PICKS[sampleNumber]!;
    PICKS[sampleNumber] = null;
    scan.cx = enemy.x; scan.cy = enemy.y; scan.value = 0;
    scan.world.forEnemiesNear(enemy.x, enemy.y, scan.def.splash, addValue);
    const value = (scan.value * (ENEMIES[enemy.type].armor < scan.def.prefers ? BLAST.beneath : 1) * (1 - BLAST.near * Math.sqrt(dist2(enemy.x, enemy.y, scan.x, scan.y) / scan.range2))) / (1 + (scan.claims.get(enemy.id) || 0));
    if (value > bestV && canHit(enemy)) { bestV = value; best = enemy; }
  }
  return best;
}

/** The nearest enemy that `gun` at (x, y) can harm and see, or null. */
export function nearestTo(world: World, ally: Ally, gun: Gun): Enemy | null {
  let best = null, bestDistanceSq = gun.range * gun.range;
  SCAN.world = world; SCAN.x = ally.x; SCAN.y = ally.y; SCAN.def = gun;
  if (world.map.decks) SCAN.feet = feetAt(world.map, ally.x, ally.y, ALLIES[ally.type].height);
  world.forEnemiesNear(ally.x, ally.y, gun.range, (enemy) => {
    const distance = dist2(enemy.x, enemy.y, ally.x, ally.y);
    if (distance < bestDistanceSq && !enemy.dead && getsThrough(gun.ap, enemy, ally.x, ally.y) && canHit(enemy)) { bestDistanceSq = distance; best = enemy; }
  });
  SCAN.world = SCAN.def = null;
  return best;
}

/** Refresh ai.threat / threatD / close / awayX, awayY / target; also says 'thanks' and 'big one' when they apply. */
export function perceive(world: World, ally: Ally, def: AllyDef, group: Group) {
  const ai = ally.ai, squad = squadState(world), aware = Math.max(ALLY_AI.aware, def.hunts ? 0 : def.range), scan = SCAN; // a hunter shoots farther than it minds
  const saved = ai.threat?.dead && ai.threatD < ALLY_CALLOUTS.thanksR && world.player.fireT < ALLY_CALLOUTS.thanksFire;
  if (world.map.decks) scan.feet = feetAt(world.map, ally.x, ally.y, def.height);
  const fresh = world.time - ai.seenAt > ALLY_AI.reacquire;
  setTarget(squad, ai, null); // its own claim must not put it off the enemy it is shooting at
  const look = fresh ? Math.atan2(ally.y - group.cy, ally.x - group.cx) : ally.aim; // a fight starts in its own sector
  scan.world = world; scan.claims = squad.claims; scan.def = def; scan.damage = ally.damage; scan.rng = ai.rng; scan.x = ally.x; scan.y = ally.y; scan.ux = Math.cos(look); scan.uy = Math.sin(look);
  scan.range2 = def.range * def.range; scan.threat = null; scan.threatD2 = aware * aware; scan.close = 0; scan.awayX = scan.awayY = 0;
  scan.target = null; scan.score = Infinity; scan.bigSeen = null; scan.seen = 0;
  world.forEnemiesNear(ally.x, ally.y, Math.max(aware, def.range), scanOne);
  ai.threat = scan.threat;
  ai.threatD = scan.threat ? Math.sqrt(scan.threatD2) : Infinity;
  ai.close = scan.close;
  ai.awayX = scan.awayX;
  ai.awayY = scan.awayY;
  const target = (def.rocket ? bestBlast() : scan.target) ?? shieldMark(world, ally.x, ally.y, def.range);
  if (target) {
    if (fresh) ai.react = roll(ai, def.reaction); // a beat to react
    ai.seenAt = world.time;
  }
  setTarget(squad, ai, target);
  ai.high = target === scan.target && scan.high;
  const big = scan.bigSeen as Enemy | null;
  scan.world = scan.claims = scan.def = scan.rng = scan.threat = scan.target = scan.bigSeen = null;
  if (big && !squad.spotted.has(big.id) && callout(world, ally, 'big one')) squad.spotted.add(big.id);
  if (saved) callout(world, ally, 'thanks');
}
