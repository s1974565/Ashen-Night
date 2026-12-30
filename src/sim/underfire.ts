import type { Site, World } from './types.ts';
import type { Point } from '../core/math.ts';
// Who of the player's own side a strike would hurt where it is aimed (OWN_FIRE), for the marks on the ground and the words under the crosshair. Reads the world and changes nothing.
import { OWN_FIRE, PLAYER, STRIKES } from '../config/index.ts';
import { nearestOn } from '../core/world/gate.ts';
import { aimRay } from './aim.ts';
import { sitesOf } from './combat.ts';
import { reaches, rimOf } from './marks.ts';
import { sourceOf } from './places.ts';
import { preyOf, seeksPrey } from './strikes/prey.ts';
import { heightAt } from './terrain.ts';

const KINDS = new Set(OWN_FIRE.kinds);
const WALL = 60; // so much of a piece of a wall reaches out to either side of its middle

/** Points along a gate or a train, or the middle of what is round. */
const pointsOf = (site: Site) => (site.half ? [-1, -0.5, 0, 0.5, 1].map((factor) => [
  site.x + Math.cos(site.rot ?? 0) * site.half * factor, site.y + Math.sin(site.rot ?? 0) * site.half * factor
]) : [[site.x, site.y]]);

/**
 * Strike `id` thrown at `at` along (dirX, dirY): {me (the player stands in it), allies [ally], turrets [turret], sites [gate, building, carrier or train], walls [obstacle], n (of all but the player)}, or null for one
 * that hurts nobody.
 */
export function oursUnder(world: World, id: string, at: Point, dirX: number, dirY: number) {
  if (!KINDS.has(STRIKES[id]?.kind)) return null;
  const def = world.arsenal[id], spot = seeksPrey(def) ? preyOf(world, at, def, sourceOf(world, def, at, dirX, dirY)) ?? at : at, rim = rimOf(def);
  const under = (worldX: number, worldY: number, radius: number) => reaches(def, spot, dirX, dirY, worldX, worldY, rim + radius), { player, works, rampart } = world;
  const allies = world.allies.filter((ally) => !ally.dead && under(ally.x, ally.y, 0)), turrets = world.sentries.filter((sentry) => !sentry.dead && !sentry.mount && under(sentry.x, sentry.y, sentry.radius));
  const sites = sitesOf(world).filter((site) => {
    const { x, y } = nearestOn(site, spot.x, spot.y);
    return under(x, y, site.radius) || pointsOf(site).some(([worldX, worldY]) => under(worldX, worldY, site.radius));
  });
  const walls = [...works?.pieces.map((piece) => piece.o) ?? [], ...rampart?.pieces.map((piece) => piece.wall) ?? []].filter((obstacle) => !obstacle.dead && under(obstacle.x, obstacle.y, WALL));
  return { me: player.mode !== 'dropping' && under(player.x, player.y, player.radius), allies, turrets, sites, walls, n: allies.length + turrets.length + sites.length + walls.length };
}

/** Would a salvo of the shoulder rockets hurt somebody of ours, fired the way the player looks (at the first thing in its way)? */
export function oursAtRockets(world: World, pitch: number, yaw = world.player.aim) {
  const player = world.player, { arm, splash, scatter, range } = PLAYER.mech.rockets, { x: worldX, y: worldY, z: height, d: distance } = aimRay(world, player, yaw, pitch, range);
  if (distance < arm) return false;
  const near = (one: Point, radius: number, rise = 0) => Math.hypot(one.x - worldX, one.y - worldY, Math.max(0, Math.abs(rise) - OWN_FIRE.level)) < splash + scatter / 4 + radius;
  const over = (one: Point & { up?: number }) => heightAt(world.map, one.x, one.y) + (one.up ?? 0) - height;
  return world.allies.some((ally) => !ally.dead && near(ally, 0, over(ally))) || world.sentries.some((sentry) => !sentry.dead && !sentry.mount && near(sentry, sentry.radius, over(sentry))) || sitesOf(world).some((site) => near(nearestOn(site, worldX, worldY), site.radius));
}
