// Where machines appear: clear ground inside the arena, around the player, along its border or on one side of the player.
import { ASSAULT, ENEMY_AI, SURFACE_ID } from '../config/index.js';
import { TAU, clamp, dist2 } from '../core/math.js';
import { overlapsObstacle, surfaceAt } from './terrain.js';

const BORDER = 30; // border spawns stand this far inside the arena
const AWAY = 24; // directions tried for a spot away from the player

/** Machines climb out of the ground, never out of deep water or a building. */
const blockedSpawn = (world, x, y, r = 20) => overlapsObstacle(world.map, x, y, r) || surfaceAt(world.map, x, y) === SURFACE_ID.water;

/** A clear spot (radius `clear`) at a distance in [lo, hi] from (cx, cy), at least `edge` inside the arena, or null. */
export function findSpot(world, cx, cy, [lo, hi], clear, edge = 20, tries = 16) {
  const { w, h } = world.arena;
  for (let i = 0; i < tries; i++) {
    const a = world.rng.next() * TAU, r = world.rng.range(lo, hi);
    const x = clamp(cx + Math.cos(a) * r, edge, w - edge), y = clamp(cy + Math.sin(a) * r, edge, h - edge);
    if (!blockedSpawn(world, x, y, clear)) return [x, y];
  }
  return null;
}

function viewPoint(world) {
  const p = world.player, a = world.rng.next() * TAU, r = ENEMY_AI.minSpawnDist + world.rng.next() * ENEMY_AI.spawnBand;
  return [p.x + Math.cos(a) * r, p.y + Math.sin(a) * r];
}

/** A point on the arena border (BORDER inside it). */
export function borderPoint(world) {
  const { w, h } = world.arena, side = Math.floor(world.rng.next() * 4), f = world.rng.next();
  return [side === 0 ? BORDER : side === 1 ? w - BORDER : f * w, side === 2 ? BORDER : side === 3 ? h - BORDER : f * h];
}

const tooClose = (x, y, p) => dist2(x, y, p.x, p.y) < ENEMY_AI.underFoot ** 2;

/** On the side `front` of the player, along `line`; later tries fan out, for a side that is walled off or outside the arena. */
function frontPoint(world, tries, { front, line: { dist: [near, far], spread, strict, fan } }) {
  const p = world.player, { rng } = world, wide = spread * (1 + fan * Math.max(0, tries - strict));
  const a = front + rng.range(-wide, wide), r = rng.range(near, clamp(roomToward(world, a) - BORDER, near, far));
  return [p.x + Math.cos(a) * r, p.y + Math.sin(a) * r];
}

const nearestHead = ({ heads, player: p }) => heads.reduce((a, b) => (Math.abs(b[0] - p.x) < Math.abs(a[0] - p.x) ? b : a));

/** The one of world.heads the next machines come from: the nearest to the player for a share `lean` of the mission's, or `other()`. */
export function headFor(world, other) {
  const { lean } = world.mission;
  return lean && world.rng.chance(lean) ? nearestHead(world) : other();
}

/** The share of an assault that climbs out at each of world.heads. */
export function headShares(world) {
  const { heads, mission: { lean = 0 } } = world, nearest = nearestHead(world);
  return heads.map((head) => (1 - lean) / heads.length + (head === nearest ? lean : 0));
}

/** Somewhere in the crowd around one of world.heads, the only places the swarm comes from where they are set. */
const headSpot = (world, r) => crowdSpot(world, ...headFor(world, () => world.rng.pick(world.heads)), r);

const PLACES = { view: viewPoint, bossSpawn: borderPoint, front: frontPoint };

/**
 * A spawn point inside the arena and clear of obstacles and deep water.
 * at: 'view' (just outside the player's view, default), 'near' (ambush ring), 'front' (the side `front` of the player),
 * 'bossSpawn' (map anchor); with world.heads set, always around one of those. form: the shape of the crowd (ASSAULT, HORDE).
 */
export function spawnPoint(world, at = 'view', form = ASSAULT, front = world.front) {
  if (world.heads) return headSpot(world, form.headSpread);
  const p = world.player, { w, h } = world.arena;
  const boss = world.map.anchors.bossSpawn;
  if (at === 'bossSpawn' && boss) return [boss[0], boss[1]];
  if (at === 'near') {
    const spot = findSpot(world, p.x, p.y, ENEMY_AI.nearSpawn, 20, 20, 12);
    if (spot) return spot;
  }
  const place = PLACES[at] || viewPoint, crowd = { front, line: form.line };
  for (let i = 0; i < 12; i++) {
    const [px, py] = place(world, i, crowd), x = clamp(px, 20, w - 20), y = clamp(py, 20, h - 20);
    if (tooClose(x, y, p)) continue;
    if (blockedSpawn(world, x, y)) continue;
    return [x, y];
  }
  return [world.rng.next() < 0.5 ? BORDER : w - BORDER, world.rng.range(BORDER, h - BORDER)];
}

/** Nobody climbs out at the player's feet: such a spot moves straight away from the player, or as near to that as there is clear ground. */
function clearOfPlayer(world, spot) {
  const p = world.player, [x, y] = spot, r = ENEMY_AI.underFoot, a = Math.atan2(y - p.y, x - p.x);
  if (!tooClose(x, y, p)) return spot;
  for (let k = 0; k < AWAY; k++) {
    const b = a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (TAU / AWAY), ax = p.x + Math.cos(b) * r, ay = p.y + Math.sin(b) * r;
    if (world.inArena(ax, ay, -BORDER) && !blockedSpawn(world, ax, ay)) return [ax, ay];
  }
  return spot;
}

/** A place in the crowd of radius r around (cx, cy), never at the player's feet: clear ground, or the middle when it is packed. */
export const crowdSpot = (world, cx, cy, r) => clearOfPlayer(world, packedSpot(world, cx, cy, r));

function packedSpot(world, cx, cy, r) {
  const { w, h } = world.arena;
  for (let i = 0; i < 6; i++) {
    const a = world.rng.next() * TAU, d = r * Math.sqrt(world.rng.next());
    const x = clamp(cx + Math.cos(a) * d, BORDER, w - BORDER), y = clamp(cy + Math.sin(a) * d, BORDER, h - BORDER);
    if (!blockedSpawn(world, x, y)) return [x, y];
  }
  return findSpot(world, cx, cy, [0, r * 2], 20, BORDER) || [cx, cy];
}

/** How far the arena goes from the player toward angle `a`. */
export function roomToward(world, a) {
  const p = world.player, { w, h } = world.arena, c = Math.cos(a), s = Math.sin(a);
  const along = (d, pos, size) => (d > 1e-6 ? (size - pos) / d : d < -1e-6 ? -pos / d : Infinity);
  return Math.min(along(c, p.x, w), along(s, p.y, h));
}
