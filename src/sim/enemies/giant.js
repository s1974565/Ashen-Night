// 산괴: strides in from beyond the border, takes on the gate of a line that is held and otherwise the player, and reels each time a slab of
// its hull breaks away. Its strikes from afar are fired apart from its body (volleys.js).
import { GIANT } from '../../config/index.js';
import { angleDiff } from '../../core/math.js';
import { cancelHazards } from '../hazards.js';
import { setState } from './body.js';
import { chase } from './fodder.js';
import { boss } from './heavies.js';
import { steer } from './senses.js';

const { siege, slabs, way } = GIANT;

/** Slabs it has lost at this share of its hull. */
const lostAt = (share) => slabs.at.filter((s) => share <= s).length;

/** A slab breaks away: whatever it was about to do ends there. Emits `giantHurt {x, y, enemy, slabs (lost so far), left}`. */
function reel(world, e, lost) {
  e.slabs = lost;
  e.shed = lost >= slabs.bare ? 1 : 0;
  cancelHazards(world, e);
  setState(e, 'stagger', slabs.stagger);
  world.events.emit('giantHurt', { x: e.x, y: e.y, enemy: e.type, slabs: lost, left: slabs.at.length - lost });
}

/** The gate (or, at the end, the core) of the held line that is nearest to it, or null. */
function wantedSite(world, e) {
  const d = world.defence;
  if (!d) return null;
  const up = d.stands[d.index].sites.filter((s) => s.hp > 0);
  return up.length ? up.reduce((a, b) => (Math.abs(b.x - e.x) < Math.abs(a.x - e.x) ? b : a)) : null;
}

/** It walks to its place before a gate and faces it; without one it goes for the player. */
function walk(world, e, def) {
  const site = wantedSite(world, e);
  e.siege = null;
  if (!site) return chase(world, e, def);
  const [west, north] = siege.off, dx = site.x - west - e.x, dy = site.y - north - e.y, d = Math.sqrt(dx * dx + dy * dy);
  if (d > siege.near) {
    steer.x = dx / d;
    steer.y = dy / d;
    return;
  }
  steer.x = 0;
  steer.y = 1;
  steer.speed = 0;
  if (!site.sealed && Math.abs(angleDiff(e.facing, Math.PI / 2)) < siege.aim) e.siege = site;
}

export function giant(world, e, def, dt) {
  const lost = lostAt(e.hp / e.maxHp);
  if (lost > e.slabs) reel(world, e, lost);
  if (!e.abroad || e.state !== 'move') return boss(world, e, def, dt, walk);
  steer.x = Math.cos(e.facing); // straight on along its valley
  steer.y = Math.sin(e.facing);
  steer.speed = way.pace;
}
