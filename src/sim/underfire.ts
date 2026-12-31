import type { Site, World } from './types.ts';
import type { Point } from '../core/math.ts';
// Who of the player's own side a strike would hurt where it is aimed (OWN_FIRE), for the marks on the ground and the words under the crosshair. Reads the world and changes nothing.
import { OWN_FIRE, STRIKES } from '../config/index.ts';
import { nearestOn } from '../core/world/gate.ts';
import { sitesOf } from './combat.ts';
import { reaches, rimOf } from './marks.ts';
import { sourceOf } from './places.ts';
import { preyOf, seeksPrey } from './strikes/prey.ts';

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
