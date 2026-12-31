import type { Pair, Player, World } from './types.ts';
import type { Point } from '../core/math.ts';
// Where machines appear: clear ground inside the arena, around the player, along its border or on one side of the player.
import { ASSAULT, ENEMY_AI, SURFACE_ID } from '../config/index.ts';
import { TAU, clamp, dist2 } from '../core/math.ts';
import { overlapsObstacle, surfaceAt } from './terrain.ts';

const BORDER = 30; // border spawns stand this far inside the arena
const AWAY = 24; // directions tried for a spot away from the player

function blockedSpawn({ ward, map }: World, x: number, y: number, radius = 20) {
  if (ward && !ward.broken && ward.inside(x, y)) return true;
  if (map.anchors.positions?.some(post => dist2(x, y, post.x, post.y) < (post.r + radius) ** 2)) return true;
  return overlapsObstacle(map, x, y, radius) || surfaceAt(map, x, y) === SURFACE_ID.water;
}

/** A clear spot (radius `clear`) at a distance in [lo, hi] from (cx, cy), at least `edge` inside the arena, or null. */
export function findSpot(world: World, cx: number, cy: number, [lo, hi]: readonly number[], clear: number, edge = 20, tries = 16): Pair | null {
  const { w: width, h: height } = world.arena;
  for (let index = 0; index < tries; index++) {
    const angle = world.rng.next() * TAU, radius = world.rng.range(lo, hi);
    const worldX = clamp(cx + Math.cos(angle) * radius, edge, width - edge), worldY = clamp(cy + Math.sin(angle) * radius, edge, height - edge);
    if (!blockedSpawn(world, worldX, worldY, clear)) return [worldX, worldY];
  }
  return null;
}

function viewPoint(world: World): Pair {
  const player = world.player, angle = world.rng.next() * TAU, radius = ENEMY_AI.minSpawnDist + world.rng.next() * ENEMY_AI.spawnBand;
  return [player.x + Math.cos(angle) * radius, player.y + Math.sin(angle) * radius];
}

/** A point on the arena border (BORDER inside it). */
export function borderPoint(world: World): Pair {
  const { w: width, h: height } = world.arena, side = Math.floor(world.rng.next() * 4), share = world.rng.next();
  return [side === 0 ? BORDER : side === 1 ? width - BORDER : share * width, side === 2 ? BORDER : side === 3 ? height - BORDER : share * height];
}

const tooClose = (worldX: number, worldY: number, player: Player) => dist2(worldX, worldY, player.x, player.y) < ENEMY_AI.underFoot ** 2;

/** On the side `front` of the player, along `line`; later tries fan out, for a side that is walled off or outside the arena. */
interface Formation { front: number | null; line: { dist: readonly number[]; spread: number; strict: number; fan: number } }
function frontPoint(world: World, tries: number, { front, line: { dist: [near, far], spread, strict, fan } }: Formation): Pair {
  const player = world.player, { rng } = world, wide = spread * (1 + fan * Math.max(0, tries - strict));
  const angle = front! + rng.range(-wide, wide), radius = rng.range(near, clamp(roomToward(world, angle) - BORDER, near, far));
  return [player.x + Math.cos(angle) * radius, player.y + Math.sin(angle) * radius];
}

const nearestHead = ({ heads, player }: World) => heads!.reduce((start, end) => (Math.abs(end[0] - player.x) < Math.abs(start[0] - player.x) ? end : start));

/** The one of world.heads the next machines come from: the nearest to the player for a share `lean` of the mission's, or `other()`. */
export function headFor(world: World, other: () => Pair): Pair {
  const { lean } = world.mission;
  return lean && world.rng.chance(lean) ? nearestHead(world) : other();
}

/** Somewhere in the crowd around one of world.heads, the only places the swarm comes from where they are set. */
const headSpot = (world: World, radius: number) => crowdSpot(world, ...headFor(world, () => world.rng.pick(world.heads!)), radius);

const PLACES: Record<string, typeof frontPoint> = { view: viewPoint, bossSpawn: borderPoint, front: frontPoint };

/**
 * A spawn point inside the arena and clear of obstacles and deep water.
 * at: 'view' (just outside the player's view, default), 'near' (ambush ring), 'front' (the side `front` of the player),
 * 'bossSpawn' (map anchor); with world.heads set, always around one of those. form: the shape of the crowd (ASSAULT, HORDE).
 */
export function spawnPoint(world: World, at = 'view', form: { headSpread: number; line: Formation['line'] } = ASSAULT, front = world.front): Pair {
  if (world.heads) return headSpot(world, form.headSpread);
  const player = world.player, { w: width, h: height } = world.arena;
  const boss = world.map.anchors.bossSpawn;
  if (at === 'bossSpawn' && boss) return [boss[0], boss[1]];
  if (at === 'near') {
    const spot = findSpot(world, player.x, player.y, ENEMY_AI.nearSpawn, 20, 20, 12);
    if (spot) return spot;
  }
  const place = PLACES[at] || viewPoint, crowd = { front, line: form.line };
  for (let index = 0; index < 12; index++) {
    const [px, py] = place(world, index, crowd), worldX = clamp(px, 20, width - 20), worldY = clamp(py, 20, height - 20);
    if (tooClose(worldX, worldY, player)) continue;
    if (blockedSpawn(world, worldX, worldY)) continue;
    return [worldX, worldY];
  }
  return [world.rng.next() < 0.5 ? BORDER : width - BORDER, world.rng.range(BORDER, height - BORDER)];
}

function openRing(world: World, centre: Point, radius: number, x: number, y: number): Pair | null {
  const angle = Math.atan2(y - centre.y, x - centre.x);
  for (let index = 0; index < AWAY; index++) {
    const angleOffset = angle + (index % 2 ? 1 : -1) * Math.ceil(index / 2) * (TAU / AWAY);
    const ax = centre.x + Math.cos(angleOffset) * radius, ay = centre.y + Math.sin(angleOffset) * radius;
    if (world.inArena(ax, ay, -BORDER) && !blockedSpawn(world, ax, ay)) return [ax, ay];
  }
  return null;
}

function clearOfPlayer(world: World, spot: Pair): Pair {
  if (!tooClose(spot[0], spot[1], world.player)) return spot;
  return openRing(world, world.player, ENEMY_AI.underFoot, spot[0], spot[1]) ?? spot;
}

/** A place in the crowd of radius r around (cx, cy), never at the player's feet: clear ground, or the middle when it is packed. */
export const crowdSpot = (world: World, cx: number, cy: number, radius: number) => clearOfPlayer(world, packedSpot(world, cx, cy, radius));

function packedSpot(world: World, cx: number, cy: number, radius: number): Pair {
  const { w: width, h: height } = world.arena;
  for (let index = 0; index < 6; index++) {
    const angle = world.rng.next() * TAU, distance = radius * Math.sqrt(world.rng.next());
    const worldX = clamp(cx + Math.cos(angle) * distance, BORDER, width - BORDER), worldY = clamp(cy + Math.sin(angle) * distance, BORDER, height - BORDER);
    if (!blockedSpawn(world, worldX, worldY)) return [worldX, worldY];
  }
  const spot = findSpot(world, cx, cy, [0, radius * 2], 20, BORDER);
  if (spot) return spot;
  const post = world.map.anchors.positions?.find(p => dist2(cx, cy, p.x, p.y) < (p.r + 20) ** 2);
  if (post) {
    const outside = openRing(world, post, post.r + BORDER, cx, cy);
    if (outside) return outside;
  }
  return [cx, cy];
}

/** How far the arena goes from the player toward angle `a`. */
export function roomToward(world: World, angle: number, point: Point = world.player) {
  const { w: width, h: height } = world.arena, cosine = Math.cos(angle), sine = Math.sin(angle);
  const along = (distance: number, pos: number, size: number) => (distance > 1e-6 ? (size - pos) / distance : distance < -1e-6 ? -pos / distance : Infinity);
  return Math.min(along(cosine, point.x, width), along(sine, point.y, height));
}
