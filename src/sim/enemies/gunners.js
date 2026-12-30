// The machines that fight from afar: globs over the roofs, bolts from stilts, dug-in artillery.
import { ENEMY_AI as AI } from '../../config/index.js';
import { TAU, dist2, norm } from '../../core/math.js';
import { extents } from '../../core/geom.js';
import { lineOfSight, obstaclesNear } from '../terrain.js';
import { ahead, fireBolt, lob } from './attacks.js';
import { restState, roll, setState } from './body.js';
import { latch } from '../grip.js';
import { seek, seen, sidestep, steer } from './senses.js';

const air = { spit: 0, shell: 0 }; // artillery in flight, recounted each step
const COVER = { e: null, def: null, x: 0, y: 0, d: Infinity }; // best cover spot found for a spitter

export function countArtillery(world) {
  air.spit = 0;
  air.shell = 0;
  for (const h of world.hazards) {
    if (h.source === 'spit') air.spit++;
    else if (h.source === 'shell') air.shell++;
  }
}

export function spitter(world, e, def, dt) {
  if (e.state === 'fire' && e.st <= 0) setState(e, 'move');
  if (!holdCover(world, e, def, dt)) {
    seek(world, e, def);
    if (seen.d < def.keep) { steer.x = -seen.ux; steer.y = -seen.uy; }
    else if (seen.d < def.range) steer.speed = def.holdSpeed;
  }
  if (e.cd > 0 || !seen.ok || seen.d > def.range || air.spit >= AI.maxSpitInAir) return;
  e.cd = def.reload * roll(world, def.vary);
  // aim where the target is heading, a little short, so it can be walked out of
  const t = seen.t;
  lob(world, e, seen.x + (t.vx || 0) * def.flight * def.lead, seen.y + (t.vy || 0) * def.flight * def.lead,
    def.splash, def.flight, def.shotDamage, 'spit');
  air.spit++;
  latch(world, e);
  setState(e, 'fire', def.fireAnim);
}

/**
 * Spitters that prefer cover look for a building between themselves and their target (at lobbing range) every few
 * seconds and walk behind it; their globs arc over the roof. Returns true while heading for or holding cover.
 */
function holdCover(world, e, def, dt) {
  const C = def.cover;
  if (!e.cover || seen.d > def.range * C.giveUp) return (e.covered = false);
  e.coverT -= dt;
  if (e.coverT <= 0) {
    e.coverT = C.every * roll(world, C.vary);
    COVER.e = e;
    COVER.def = def;
    COVER.d = Infinity;
    obstaclesNear(world.map, e.x, e.y, C.search, coverSpot);
    e.covered = COVER.d < Infinity;
    e.cx = COVER.x;
    e.cy = COVER.y;
    COVER.e = COVER.def = null;
  }
  if (!e.covered) return false;
  const dx = e.cx - e.x, dy = e.cy - e.y, d = Math.hypot(dx, dy);
  if (d < C.arrive) steer.speed = 0;
  else { steer.x = dx / d; steer.y = dy / d; }
  return true;
}

/** obstaclesNear visitor: the spot behind obstacle o (seen from the target) nearest the spitter, within lobbing range. */
function coverSpot(o) {
  const e = COVER.e, def = COVER.def, C = def.cover, t = seen.t;
  if (!o.blocksShots || o.height < C.minHeight) return;
  const [ux, uy] = norm(o.x - t.x, o.y - t.y);
  const [hx, hy] = extents(o);
  const off = Math.max(hx, hy) + def.radius + C.gap;
  const x = o.x + ux * off, y = o.y + uy * off;
  const dt2 = dist2(x, y, t.x, t.y);
  if (dt2 < def.keep * def.keep || dt2 > (def.range * C.within) ** 2) return;
  const d = dist2(x, y, e.x, e.y);
  if (d >= COVER.d) return;
  COVER.d = d;
  COVER.x = x;
  COVER.y = y;
}

export function reaver(world, e, def) {
  if (e.state !== 'move') return fireBurst(world, e, def);
  seek(world, e, def);
  if (seen.d < def.rangeMin) { steer.x = -seen.ux; steer.y = -seen.uy; }
  else if (seen.d < def.rangeMax) { sidestep(e, def.strafe); steer.speed = def.strafeSpeed; }
  takeAim(world, e, def);
}

/** The swarm's own turret: rooted where the nest grew it. */
export function thorn(world, e, def) {
  if (e.state === 'idle') takeAim(world, e, def);
  else fireBurst(world, e, def);
}

/** Start the visible charge before a burst once the target is in reach and in sight. */
function takeAim(world, e, def) {
  if (e.cd > 0 || !seen.ok || seen.d >= def.rangeMax || !lineOfSight(world.map, e.x, e.y, seen.x, seen.y, seen.t.z)) return;
  latch(world, e);
  setState(e, 'charge', def.aim);
  world.events.emit('charge', { x: e.x, y: e.y, enemy: e.type, phase: 'aim' });
}

/** Planted while it aims and fires, then at rest until the next burst. */
function fireBurst(world, e, def) {
  steer.speed = 0;
  if (e.st > 0) return;
  if (e.state === 'charge') { setState(e, 'burst', 0); e.shots = 0; }
  if (e.shots < def.burst.count) {
    fireBolt(world, e, def, (e.shots - (def.burst.count - 1) / 2) * def.burst.spread);
    e.shots++;
    e.st = def.burst.gap;
  } else {
    setState(e, restState(def));
    e.cd = roll(world, def.cooldown);
  }
}

export function mortar(world, e, def) {
  if (e.state === 'fire' && e.st <= 0) setState(e, 'idle');
  const [lo, hi] = def.range;
  if (e.cd > 0 || !seen.ok || seen.d < lo || seen.d > hi || air.shell + def.shells > AI.maxShellsInAir) return;
  e.cd = def.reload * roll(world, def.vary);
  for (let k = 0; k < def.shells; k++) {
    const a = world.rng.next() * TAU, r = world.rng.next() * def.scatter, flight = def.flight + k * def.stagger, at = ahead(flight * def.leads[k], def.lead);
    lob(world, e, at.x + Math.cos(a) * r, at.y + Math.sin(a) * r, def.splash, flight, def.shotDamage, 'shell');
  }
  air.shell += def.shells;
  setState(e, 'fire', def.fireAnim);
}
