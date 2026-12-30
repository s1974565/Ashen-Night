// What an ally knows: the nearest threat (seen or heard), the melee machines on top of it and the way out from them, the
// target it wants (fire is spread over the crowd; rocket units look for the best blast), and the big enemies worth a
// radio call.
import { ALLY_AI, ALLY_CALLOUTS, ENEMIES } from '../../config/index.js';
import { dist2, lerp } from '../../core/math.js';
import { armorOf, canHurt, getsThrough, markOn, penetration } from '../combat.js';
import { lostOnShield, shieldMark } from '../shields.js';
import { heightAt, lineOfSight, shotBlocked } from '../terrain.js';
import { callout } from './callouts.js';
import { roll, setTarget, squadState } from './state.js';

const K = ALLY_AI.kite, BIG = ALLY_AI.bigThreat, TG = ALLY_AI.target, BL = ALLY_AI.blast;
const RANK = 1e6; // a hunter's scores: whatever is of a lower rank is this much better than any of the next
const OVER_STEP = 8; // sample spacing when checking a shot over low cover

/** Per enemy type: melee (no shots of its own: the kind that swarms a position) and big. */
const TRAITS = Object.fromEntries(Object.entries(ENEMIES).map(([type, d]) => [type, {
  melee: !d.range && !d.burst && !d.rangeMax && !d.static,
  big: d.radius >= BIG.radius || d.height >= BIG.height,
}]));

/**
 * Can a shot from (x, y) at height z0 above the ground reach (tx, ty) at height z1? Low obstacles right in front of the
 * shooter are cleared if the shot passes over them (bullets fly in 3D); anything beyond that must leave a clear line,
 * unless the target is `big`: a shot at one that stands above the houses clears whatever it passes over on the way.
 */
export function clearShot(map, x, y, z0, tx, ty, z1, big) {
  if (lineOfSight(map, x, y, tx, ty)) return true;
  const d = Math.hypot(tx - x, ty - y);
  if (d < 1e-6) return true;
  const reach = big ? d : Math.min(ALLY_AI.overReach, d * 0.5), ux = (tx - x) / d, uy = (ty - y) / d;
  for (let s = OVER_STEP; s <= reach; s += OVER_STEP) {
    if (shotBlocked(map, x + ux * s, y + uy * s, lerp(z0, z1, s / d))) return false;
  }
  return big || lineOfSight(map, x + ux * reach, y + uy * reach, tx, ty);
}

// scan scratch (one scan at a time, no closure per call)
const Q = {
  world: null, claims: null, def: null, damage: 0, rng: null, x: 0, y: 0, ux: 0, uy: 0, range2: 0, threat: null, threatD2: 0, close: 0, awayX: 0, awayY: 0,
  target: null, high: false, score: 0, bigSeen: null, seen: 0, cx: 0, cy: 0, value: 0,
};
const PICKS = new Array(BL.samples).fill(null); // enemies a rocket unit considers

/** Can it hit e, at its `spot`? */
function canHit(e, spot = 'soft') {
  const { world, x, y, def } = Q, { map } = world, { up } = markOn(e, spot, x, y);
  return clearShot(map, x, y, def.muzzleZ, e.x, e.y, up, TRAITS[e.type].big) && !lostOnShield(world, x, y, heightAt(map, x, y) + def.muzzleZ, e.x, e.y, heightAt(map, e.x, e.y) + up);
}

/** What a hunter takes first: 0 a large machine right beside it, 1 a giant, 2 a large machine that is `near`, 3 a piece of a base, 4 a large machine farther off, 5 the rest. */
function rankOf({ type }, d, { beside, near }) {
  const { radius, static: fixed, strides } = ENEMIES[type], gap = d - radius;
  if (!TRAITS[type].big) return 5;
  if (strides) return 1;
  if (fixed) return 3;
  return gap < beside ? 0 : gap < near ? 2 : 4;
}

function scanOne(e) {
  if (e.dead || e.post?.spared) return; // those are the player's
  const q = Q, dx = e.x - q.x, dy = e.y - q.y, d2 = dx * dx + dy * dy, tr = TRAITS[e.type];
  if (d2 < q.threatD2) { q.threatD2 = d2; q.threat = e; }
  if (tr.melee && d2 < K.radius * K.radius && d2 > 1e-6) {
    const d = Math.sqrt(d2), w = (1 - d / K.radius) / d;
    q.close++;
    q.awayX -= dx * w;
    q.awayY -= dy * w;
  }
  const giant = ENEMIES[e.type].strides, reach = giant ? q.def.range + ENEMIES[e.type].radius : 0;
  if (d2 > Math.max(q.range2, reach * reach)) return;
  if (tr.big && !q.bigSeen && canHit(e)) q.bigSeen = e;
  if (q.def.rocket) { if (canHurt(q.def.ap, e, true)) sample(e, d2); return; }
  if (!getsThrough(q.def.ap, e, q.x, q.y)) return;
  const d = Math.sqrt(d2) + 1e-6, off = 1 - (dx * q.ux + dy * q.uy) / d;
  const claims = q.claims.get(e.id);
  let score = d * (1 + TG.sector * off);
  if (claims) score *= 1 + TG.claim * claims * Math.min(1, (TG.salvo * q.damage) / e.hp);
  if (q.def.hunts) score = rankOf(e, d, q.def) * RANK + (tr.big ? score : score / e.maxHp ** q.def.hunts);
  if (score >= q.score) return;
  const sees = canHit(e);
  if (!sees && !(giant && canHit(e, 'high'))) return; // a giant stands above what hides its body
  q.score = score;
  q.target = e;
  q.high = !sees;
}

/** Keep an even sample (a reservoir) of the enemies in range whose blast would burst clear of the shooter and of the player's hull. */
function sample(e, d2) {
  const p = Q.world.player;
  if (d2 < BL.minDist * BL.minDist || dist2(e.x, e.y, p.x, p.y) < BL.clear * BL.clear) return;
  const k = Q.seen++, j = k < PICKS.length ? k : Q.rng.int(0, k);
  if (j < PICKS.length) PICKS[j] = e;
}

function addValue(e) {
  if (!e.dead && dist2(e.x, e.y, Q.cx, Q.cy) < Q.def.splash * Q.def.splash) {
    Q.value += Math.min(e.hp, Q.damage * penetration(Q.def.ap, armorOf(e, ENEMIES[e.type].armor)));
  }
}

/** Of the sampled enemies, the one whose blast takes off the most hp, a little less for far or already chosen ones, much less for thin-skinned ones. */
function bestBlast() {
  const q = Q;
  let best = null, bestV = 0;
  for (let k = Math.min(q.seen, PICKS.length) - 1; k >= 0; k--) {
    const e = PICKS[k];
    PICKS[k] = null;
    q.cx = e.x; q.cy = e.y; q.value = 0;
    q.world.forEnemiesNear(e.x, e.y, q.def.splash, addValue);
    const v = (q.value * (ENEMIES[e.type].armor < q.def.prefers ? BL.beneath : 1) * (1 - BL.near * Math.sqrt(dist2(e.x, e.y, q.x, q.y) / q.range2))) / (1 + (q.claims.get(e.id) || 0));
    if (v > bestV && canHit(e)) { bestV = v; best = e; }
  }
  return best;
}

/** The nearest enemy that `gun` at (x, y) can harm and see, or null. */
export function nearestTo(world, a, gun) {
  let best = null, bd = gun.range * gun.range;
  Q.world = world; Q.x = a.x; Q.y = a.y; Q.def = gun;
  world.forEnemiesNear(a.x, a.y, gun.range, (e) => {
    const d = dist2(e.x, e.y, a.x, a.y);
    if (d < bd && !e.dead && getsThrough(gun.ap, e, a.x, a.y) && canHit(e)) { bd = d; best = e; }
  });
  Q.world = Q.def = null;
  return best;
}

/** Refresh ai.threat / threatD / close / awayX, awayY / target; also says 'thanks' and 'big one' when they apply. */
export function perceive(world, a, def, g) {
  const ai = a.ai, sq = squadState(world), aware = Math.max(ALLY_AI.aware, def.hunts ? 0 : def.range), q = Q; // a hunter shoots farther than it minds
  const saved = ai.threat?.dead && ai.threatD < ALLY_CALLOUTS.thanksR && world.player.fireT < ALLY_CALLOUTS.thanksFire;
  const fresh = world.time - ai.seenAt > ALLY_AI.reacquire;
  setTarget(sq, ai, null); // its own claim must not put it off the enemy it is shooting at
  const look = fresh ? Math.atan2(a.y - g.cy, a.x - g.cx) : a.aim; // a fight starts in its own sector
  q.world = world; q.claims = sq.claims; q.def = def; q.damage = a.damage; q.rng = ai.rng; q.x = a.x; q.y = a.y; q.ux = Math.cos(look); q.uy = Math.sin(look);
  q.range2 = def.range * def.range; q.threat = null; q.threatD2 = aware * aware; q.close = 0; q.awayX = q.awayY = 0;
  q.target = null; q.score = Infinity; q.bigSeen = null; q.seen = 0;
  world.forEnemiesNear(a.x, a.y, Math.max(aware, def.range), scanOne);
  ai.threat = q.threat;
  ai.threatD = q.threat ? Math.sqrt(q.threatD2) : Infinity;
  ai.close = q.close;
  ai.awayX = q.awayX;
  ai.awayY = q.awayY;
  const target = (def.rocket ? bestBlast() : q.target) ?? shieldMark(world, a.x, a.y, def.range);
  if (target) {
    if (fresh) ai.react = roll(ai, def.reaction); // a beat to react
    ai.seenAt = world.time;
  }
  setTarget(sq, ai, target);
  ai.high = target === q.target && q.high;
  const big = q.bigSeen;
  q.world = q.claims = q.def = q.rng = q.threat = q.target = q.bigSeen = null;
  if (big && !sq.spotted.has(big.id) && callout(world, a, 'big one')) sq.spotted.add(big.id);
  if (saved) callout(world, a, 'thanks');
}
