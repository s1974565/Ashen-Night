import type { Point } from '../../core/math.ts';
import type { Ally, Pair, World } from '../types.ts';
import type { GameMap } from '../terrain.ts';
// Where the carriers come down or hang once a night is won: open, level ground with nothing over it and nobody and nothing under it, for the one that takes the player home (lift.ts) and for those that fetch the
// machines that are left (ferry.ts).
import { CARRIER, FERRY, PICKUP, PLATFORM, SURFACE_ID } from '../../config/index.ts';
import { alongHull, footOf, outbound } from '../../core/flight/carrier.ts';
import { TAU, clamp, dist2 } from '../../core/math.ts';
import { isBusy, isLittered, isPeopled, isRoofed, landingGround } from '../clearsky.ts';
import { clearToBoard, clearToLand } from '../carriers.ts';
import { underRoof } from '../roof.ts';
import { shutOut } from '../sites.ts';
import { heightAt, obstaclesNear, openGround, overlapsObstacle, surfaceAt, unevenness } from '../terrain.ts';

const { room: ROOM } = PICKUP;

/** People, up or fallen, and what drives or stands for the night's work: no carrier hangs over any of it. */
const isOver = (world: World, positionX: number, positionY: number) =>
  !clearToLand(world, positionX, positionY) || isPeopled(world, positionX, positionY, PICKUP.people)
  || isBusy(world, positionX, positionY, PICKUP.span) || world.platforms.some((point) => dist2(point.x, point.y, positionX, positionY) < (PICKUP.r + PLATFORM.ramp) ** 2);

/** Does something taller than `low` stand within r of (x, y)? but: kinds that do not count. */
function isHigh(map: GameMap, positionX: number, positionY: number, radius: number, low: number, but: string[] = []) {
  let high = false;
  obstaclesNear(map, positionX, positionY, radius, (obstacle) => { high ||= (obstacle.height ?? 0) > low && !but.includes(obstacle.kind); });
  return high;
}

/** The largest machines that still lie there as the carrier comes. */
const wrecks = ({ remains, time }: World) => remains.filter((point) => point.until >= time + CARRIER.arrive);

/** Does one of them lie so near that a hull could not hang clear of it? */
const byWreck = (world: World, positionX: number, positionY: number) => wrecks(world).some((point) => dist2(positionX, positionY, point.x, point.y) < (point.r + PICKUP.hull.along[0]) ** 2);

/** Does one of them lie in the line from the player to there? */
function isHidden(world: World, positionX: number, positionY: number) {
  const { player: player } = world, dx = positionX - player.x, dy = positionY - player.y, l2 = dx * dx + dy * dy || 1;
  return wrecks(world).some((point) => {
    const slot = clamp(((point.x - player.x) * dx + (point.y - player.y) * dy) / l2, 0, 1);
    return dist2(player.x + dx * slot, player.y + dy * slot, point.x, point.y) < point.r ** 2;
  });
}

/** How much open room there is around (x, y), up to R.wanted: no wall, no high rock and no wreck in it. */
function roomAround(world: World, positionX: number, positionY: number) {
  const { map } = world, top = heightAt(map, positionX, positionY) + ROOM.rise;
  let room = wrecks(world).reduce((least, point) => Math.min(least, Math.hypot(positionX - point.x, positionY - point.y) - point.r), ROOM.wanted);
  obstaclesNear(map, positionX, positionY, ROOM.wanted, (obstacle, off) => { if ((obstacle.height ?? 0) > PICKUP.low) room = Math.min(room, off); });
  for (let radius = ROOM.step; radius < room; radius += ROOM.step) for (let index = 0; index < ROOM.turns; index++) {
    const angle = (index / ROOM.turns) * TAU;
    if (heightAt(map, positionX + Math.cos(angle) * radius, positionY + Math.sin(angle) * radius) > top) return radius;
  }
  return Math.max(0, room);
}

/** Is its hull clear of rock, which is no obstacle but the land itself, over (x, y) with this heading? top: how high over the ground there. */
function clearOfRock(map: GameMap, positionX: number, positionY: number, face: number, top: number) {
  const { along: [long, wide] } = PICKUP.hull, most = heightAt(map, positionX, positionY) + top, at = { x: positionX, y: positionY, face };
  const clear = (offsetX: number, offsetY: number) => heightAt(map, ...alongHull(at, offsetX, offsetY)) < most;
  return [-1, -0.5, 0, 0.5, 1].every((slot) => clear(long * slot, wide) && clear(long * slot, -wide)) && clear(long, 0) && clear(-long, 0);
}

/** `n` headings, the nearest to `wish` first, over `span` radians in all. */
const headings = (wish: number, count: number, span: number) => Array.from({ length: count }, (_, index) => wish + Math.ceil(index / 2) * (index % 2 ? 1 : -1) * (span / count));

/** How it can hang there clear of rock: the heading nearest to one that looks over the field, or null. Bow and stern are as long. */
export function headingAt({ map, arena: { w: width, h: height } }: World, positionX: number, positionY: number) {
  const { turns, top } = PICKUP.hull;
  return headings(Math.atan2(height / 2 - positionY, width / 2 - positionX), turns, Math.PI).find((angle) => clearOfRock(map, positionX, positionY, angle, top)) ?? null;
}

/** What speaks against a place, the less the better; Infinity: not there, or no less than `least`. best: how far from the player it is best (null: that does not matter). strict: less than all of it is asked for when no place has it; off: not by a wreck; near: there is a way there that `nav` knows (none does from a place that only a jump gets out of). */
function against(world: World, positionX: number, positionY: number, best: number | null, { strict, off, near }: { strict?: boolean, off?: boolean, near?: boolean }, least: number) {
  const { map, nav, player: player, arena: { w: width, h: height } } = world, distance = Math.hypot(positionX - player.x, positionY - player.y);
  if (positionX < PICKUP.edge || positionY < PICKUP.edge || positionX > width - PICKUP.edge || positionY > height - PICKUP.edge) return Infinity;
  if (surfaceAt(map, positionX, positionY) === SURFACE_ID.water || overlapsObstacle(
    map, positionX, positionY, strict ? PICKUP.clear : PICKUP.clear / 2
  ) || isOver(world, positionX, positionY) || underRoof(world, positionX, positionY)) return Infinity;
  if (shutOut(world, { x: positionX, y: positionY }) && !shutOut(world)) return Infinity; // on the other side of a shut door
  const steep = unevenness(map, positionX, positionY, PICKUP.foot);
  if (steep > PICKUP.level * (strict ? 1 : 3)) return Infinity;
  const way = near ? nav.way(positionX, positionY) : nav.dist(positionX, positionY);
  if (!(way < distance * PICKUP.detour) || (off && byWreck(world, positionX, positionY))) return Infinity;
  if (isRoofed(map, positionX, positionY, strict ? PICKUP.under : PICKUP.under / 2) || (strict && isHigh(map, positionX, positionY, PICKUP.span, PICKUP.low))) return Infinity;
  const walled = headingAt(world, positionX, positionY) === null ? PICKUP.hull.walled : 0;
  if (walled && strict) return Infinity;
  const cost = (best === null ? 0 : Math.abs(distance - best) + (way - distance) * 0.5) + steep * 8 + walled + (isHidden(world, positionX, positionY) || byWreck(world, positionX, positionY) ? PICKUP.hidden : 0);
  return cost < least ? cost + (ROOM.wanted - roomAround(world, positionX, positionY)) * ROOM.worth : Infinity;
}

const BOTH = [true, false], LOOKS = BOTH.flatMap((near) => BOTH.flatMap((off) => BOTH.map((strict) => ({ strict, off, near })))); // what is asked of a place, less with every look

/** Open, level ground where a carrier can hang low, [x, y]: near the player, or by the place that the map has for it. */
export function pickupSpot(world: World) {
  const { player: player, map: { anchors: { pickup } } } = world, [cx, cy] = pickup ?? [player.x, player.y], [lo, hi] = pickup ? PICKUP.around : PICKUP.near;
  for (const look of LOOKS) {
    let best = null, least = Infinity;
    for (let slot = 0; slot < PICKUP.rings; slot++) {
      const distance = lo + ((hi - lo) * slot) / (PICKUP.rings - 1);
      for (let index = 0; index < PICKUP.turns; index++) {
        const angle = player.aim + (index / PICKUP.turns) * TAU, positionX = cx + Math.cos(angle) * distance, positionY = cy + Math.sin(angle) * distance, far = pickup ? distance : 0, cost = against(
          world, positionX, positionY, pickup ? null : PICKUP.best, look, least - far
        ) + far;
        if (cost < least) { least = cost; best = [positionX, positionY]; }
      }
    }
    if (best) return best;
  }
  const at = openGround(world.map, clamp(cx, PICKUP.edge, world.arena.w - PICKUP.edge), clamp(cy, PICKUP.edge, world.arena.h - PICKUP.edge),
    player.radius, CARRIER.search, undefined, (x, y) => clearToLand(world, x, y));
  return clearToLand(world, ...at) ? at : null;
}

// ---------- for the machines that are left ----------

const SITE = FERRY.site, CREW = FERRY.crew;

/** Does something stand in the way there? round (of S.rounds): bare: also what it could throw over; hovers: not the land itself. */
interface GroundPlace extends Point { z: number; face: number }
interface SearchRound { level: number; step: number; bare?: boolean; hovers?: boolean }
function isBarred({ map }: World, [positionX, positionY]: Pair, radius: number, { bare, hovers }: {bare?: boolean, hovers?: boolean}) {
  let barred = surfaceAt(map, positionX, positionY) === SURFACE_ID.water;
  obstaclesNear(map, positionX, positionY, radius, (obstacle) => { barred ||= bare || !(SITE.gives.includes(obstacle.kind) || (hovers && SITE.land.includes(obstacle.kind))); });
  return barred;
}

/** Where the machines gather behind its ramp, from the foot of it back. */
const yard = (at: GroundPlace) => [
  [0, 0], [CREW.behind, 0], [CREW.behind, CREW.file * 1.5], [CREW.behind, -CREW.file * 1.5],
  [CREW.behind + CREW.row * 2, 0]
].map(([back, beside]) => footOf(at, beside, back));
const underHull = (at: GroundPlace) => SITE.body.map(([offsetX, offsetY]) => alongHull(at, offsetX, offsetY)), aroundIt = (at: GroundPlace) => SITE.wings.map(([offsetX, offsetY]) => alongHull(at, offsetX, offsetY));

/** All that it throws over as it comes down: circles [x, y, r]. */
export const throwsOver = (at: GroundPlace) => [
  ...underHull(at).map((point) => [...point, SITE.clear]),
  ...aroundIt(at).map((point) => [...point, SITE.reach]), ...yard(at).map((point) => [...point, CREW.file])
];

/** Can machines gather behind its ramp and walk up it? */
const hasWayUp = (world: World, at: GroundPlace, { step, bare }: SearchRound) => yard(at).every((point) => !isBarred(world, point, CREW.file / 2, { bare }) && Math.abs(heightAt(world.map, ...point) - at.z) < step);

/** How its hull stands there with that heading: {x, y, z (as high as the highest ground under it), face, hovers}, or null. */
function standsAt(world: World, positionX: number, positionY: number, face: number, round: SearchRound) {
  const { map } = world, { level, bare, hovers } = round, at = { x: positionX, y: positionY, face, z: 0, hovers: !!hovers }, spots = underHull(at);
  if (spots.some((point) => isBarred(world, point, SITE.clear, round) || isLittered(map, ...point, 0))) return null;
  const ground = spots.map((point) => heightAt(map, ...point));
  at.z = Math.max(...ground);
  if (at.z - Math.min(...ground) > level || !clearOfRock(map, positionX, positionY, face, PICKUP.hull.top - PICKUP.hover)) return null;
  const wrong = aroundIt(at).some((point) => isHigh(
    map, ...point, SITE.reach, SITE.low, bare ? [] : [...SITE.gives, ...(hovers ? SITE.land : [])]
  )) || SITE.over.some(([offsetX, offsetY]) => isRoofed(map, ...alongHull(at, offsetX, offsetY), SITE.under));
  return wrong ? null : at;
}

/** Is (x, y) as far from the others, the player and the edge as it should be, and free of what no heading gets round? */
function isFree(world: World, positionX: number, positionY: number, round: SearchRound) {
  const { arena: { w: width, h: height }, player: player, carriers } = world;
  if (positionX < SITE.edge || positionY < SITE.edge || positionX > width - SITE.edge || positionY > height - SITE.edge || dist2(positionX, positionY, player.x, player.y) < SITE.player ** 2 || carriers.some((carrier) => outbound(carrier) && dist2(positionX, positionY, carrier.x, carrier.y) < SITE.apart ** 2)) return false;
  return !isBarred(world, [positionX, positionY], SITE.clear, round) && !underRoof(world, positionX, positionY) && !isOver(world, positionX, positionY) && !byWreck(world, positionX, positionY);
}

/**
 * Looks for where a carrier with a hold comes down for `crew`, as near to all of them as it can, its ramp toward them. Step generator, one place a step: it returns {x, y, z, face, hovers}, or null when there is no room for one now.
 */
export function* seekPlace(world: World, crew: Ally[]) {
  const count = crew.length, mx = crew.reduce((sum, ally) => sum + ally.x, 0) / count, my = crew.reduce((sum, ally) => sum + ally.y, 0) / count;
  const mid = crew.reduce((best, ally) => (dist2(ally.x, ally.y, mx, my) < dist2(best.x, best.y, mx, my) ? ally : best)), { x: cx, y: cy } = mid, out = shutOut(world, mid);
  for (const round of SITE.rounds) for (let slot = 1; slot <= round.rings; slot++) {
    for (let index = 0; index < SITE.turns; index++) {
      const angle = ((index + (slot % 2) / 2) / SITE.turns) * TAU, radius = SITE.ring * slot, positionX = cx + Math.cos(angle) * radius, positionY = cy + Math.sin(angle) * radius;
      if (!isFree(world, positionX, positionY, round) || shutOut(world, { x: positionX, y: positionY }) !== out) continue;
      for (const face of headings(Math.atan2(positionY - my, positionX - mx), SITE.headings, TAU)) {
        const at = standsAt(world, positionX, positionY, face, round);
        if (at && clearToBoard(world, at) && hasWayUp(world, at, round)) return at;
      }
      yield;
    }
  }
  return null;
}

/** Where one with a grip comes down for a tank, which drives there: [x, y]. */
export function gripPlace(world: World, ally: Ally) {
  for (const room of FERRY.grip.rooms) {
    const at = landingGround(world, ally.x, ally.y, room, FERRY.grip.search, null, (positionX, positionY) => clearToLand(world, positionX, positionY) && !byWreck(world, positionX, positionY));
    if (at) return at;
  }
  return [ally.x, ally.y];
}
