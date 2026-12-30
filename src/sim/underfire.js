// Who of the player's own side a strike would hurt where it is aimed (OWN_FIRE), for the marks on the ground and the words under the crosshair. Reads the world and changes nothing.
import { OWN_FIRE, PLAYER, STRIKES } from '../config/index.js';
import { nearestOn } from '../core/gate.js';
import { aimRay } from './aim.js';
import { sitesOf } from './combat.js';
import { reaches, rimOf } from './marks.js';
import { sourceOf } from './places.js';
import { preyOf } from './prey.js';
import { heightAt } from './terrain.js';

const KINDS = new Set(OWN_FIRE.kinds);
const WALL = 60; // so much of a piece of a wall reaches out to either side of its middle

/** Points along a gate or a train, or the middle of what is round. */
const pointsOf = (s) => (s.half ? [-1, -0.5, 0, 0.5, 1].map((k) => [s.x + Math.cos(s.rot ?? 0) * s.half * k, s.y + Math.sin(s.rot ?? 0) * s.half * k]) : [[s.x, s.y]]);

/**
 * Strike `id` thrown at `at` along (dirX, dirY): {me (the player stands in it), allies [ally], turrets [turret], sites [gate, building, carrier or train], walls [obstacle], n (of all but the player)}, or null for one
 * that hurts nobody.
 */
export function oursUnder(world, id, at, dirX, dirY) {
  if (!KINDS.has(STRIKES[id]?.kind)) return null;
  const def = world.arsenal[id], spot = def.seek ? preyOf(world, at, def, sourceOf(world, def, at, dirX, dirY)) ?? at : at, rim = rimOf(def);
  const under = (x, y, r) => reaches(def, spot, dirX, dirY, x, y, rim + r), { player: p, works, rampart } = world;
  const allies = world.allies.filter((a) => !a.dead && under(a.x, a.y, 0)), turrets = world.sentries.filter((s) => !s.dead && !s.mount && under(s.x, s.y, s.radius));
  const sites = sitesOf(world).filter((s) => under(...Object.values(nearestOn(s, spot.x, spot.y)), s.radius) || pointsOf(s).some(([x, y]) => under(x, y, s.radius)));
  const walls = [...works?.pieces.map((q) => q.o) ?? [], ...rampart?.pieces.map((q) => q.wall) ?? []].filter((o) => !o.dead && under(o.x, o.y, WALL));
  return { me: p.mode !== 'dropping' && under(p.x, p.y, p.radius), allies, turrets, sites, walls, n: allies.length + turrets.length + sites.length + walls.length };
}

/** Would a salvo of the shoulder rockets hurt somebody of ours, fired the way the player looks (at the first thing in its way)? */
export function oursAtRockets(world, pitch, yaw = world.player.aim) {
  const p = world.player, { arm, splash, scatter, range } = PLAYER.mech.rockets, { x, y, z, d } = aimRay(world, p, yaw, pitch, range);
  if (d < arm) return false;
  const near = (one, r, rise = 0) => Math.hypot(one.x - x, one.y - y, Math.max(0, Math.abs(rise) - OWN_FIRE.level)) < splash + scatter / 4 + r;
  const over = (one) => heightAt(world.map, one.x, one.y) + (one.up ?? 0) - z;
  return world.allies.some((a) => !a.dead && near(a, 0, over(a))) || world.sentries.some((s) => !s.dead && !s.mount && near(s, s.radius, over(s))) || sitesOf(world).some((s) => near(nearestOn(s, x, y), s.radius));
}
