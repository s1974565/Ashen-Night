// Where the carriers come down or hang once a night is won: open, level ground with nothing over it and nobody and nothing under it, for the one that takes the player home (lift.js) and for those that fetch the
// machines that are left (ferry.js).
import { CARRIER, FERRY, PICKUP as P, PLATFORM, SURFACE_ID } from '../../config/index.js';
import { alongHull, footOf, outbound } from '../../core/carrier.js';
import { TAU, clamp, dist2 } from '../../core/math.js';
import { isBusy, isLittered, isPeopled, isRoofed, landingGround } from '../clearsky.js';
import { underRoof } from '../roof.js';
import { shutOut } from '../sites.js';
import { heightAt, obstaclesNear, openGround, overlapsObstacle, surfaceAt, unevenness } from '../terrain.js';

const { room: R } = P;

/** People, up or fallen, and what drives or stands for the night's work: no carrier hangs over any of it. */
const isOver = (world, x, y) => isPeopled(world, x, y, P.people) || isBusy(world, x, y, P.span) || world.platforms.some((o) => dist2(o.x, o.y, x, y) < (P.r + PLATFORM.ramp) ** 2);

/** Does something taller than `low` stand within r of (x, y)? but: kinds that do not count. */
function isHigh(map, x, y, r, low, but = []) {
  let high = false;
  obstaclesNear(map, x, y, r, (o) => { high ||= (o.height ?? 0) > low && !but.includes(o.kind); });
  return high;
}

/** The largest machines that still lie there as the carrier comes. */
const wrecks = ({ remains, time }) => remains.filter((o) => o.until >= time + CARRIER.arrive);

/** Does one of them lie so near that a hull could not hang clear of it? */
const byWreck = (world, x, y) => wrecks(world).some((o) => dist2(x, y, o.x, o.y) < (o.r + P.hull.along[0]) ** 2);

/** Does one of them lie in the line from the player to there? */
function isHidden(world, x, y) {
  const { player: p } = world, dx = x - p.x, dy = y - p.y, l2 = dx * dx + dy * dy || 1;
  return wrecks(world).some((o) => {
    const k = clamp(((o.x - p.x) * dx + (o.y - p.y) * dy) / l2, 0, 1);
    return dist2(p.x + dx * k, p.y + dy * k, o.x, o.y) < o.r ** 2;
  });
}

/** How much open room there is around (x, y), up to R.wanted: no wall, no high rock and no wreck in it. */
function roomAround(world, x, y) {
  const { map } = world, top = heightAt(map, x, y) + R.rise;
  let room = wrecks(world).reduce((least, o) => Math.min(least, Math.hypot(x - o.x, y - o.y) - o.r), R.wanted);
  obstaclesNear(map, x, y, R.wanted, (o, off) => { if ((o.height ?? 0) > P.low) room = Math.min(room, off); });
  for (let r = R.step; r < room; r += R.step) for (let i = 0; i < R.turns; i++) {
    const a = (i / R.turns) * TAU;
    if (heightAt(map, x + Math.cos(a) * r, y + Math.sin(a) * r) > top) return r;
  }
  return Math.max(0, room);
}

/** Is its hull clear of rock, which is no obstacle but the land itself, over (x, y) with this heading? top: how high over the ground there. */
function clearOfRock(map, x, y, face, top) {
  const { along: [long, wide] } = P.hull, most = heightAt(map, x, y) + top, at = { x, y, face };
  const clear = (u, v) => heightAt(map, ...alongHull(at, u, v)) < most;
  return [-1, -0.5, 0, 0.5, 1].every((k) => clear(long * k, wide) && clear(long * k, -wide)) && clear(long, 0) && clear(-long, 0);
}

/** `n` headings, the nearest to `wish` first, over `span` radians in all. */
const headings = (wish, n, span) => Array.from({ length: n }, (_, i) => wish + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (span / n));

/** How it can hang there clear of rock: the heading nearest to one that looks over the field, or null. Bow and stern are as long. */
export function headingAt({ map, arena: { w, h } }, x, y) {
  const { turns, top } = P.hull;
  return headings(Math.atan2(h / 2 - y, w / 2 - x), turns, Math.PI).find((a) => clearOfRock(map, x, y, a, top)) ?? null;
}

/** What speaks against a place, the less the better; Infinity: not there, or no less than `least`. best: how far from the player it is best (null: that does not matter). strict: less than all of it is asked for when no place has it; off: not by a wreck; near: there is a way there that `nav` knows (none does from a place that only a jump gets out of). */
function against(world, x, y, best, { strict, off, near }, least) {
  const { map, nav, player: p, arena: { w, h } } = world, d = Math.hypot(x - p.x, y - p.y);
  if (x < P.edge || y < P.edge || x > w - P.edge || y > h - P.edge) return Infinity;
  if (surfaceAt(map, x, y) === SURFACE_ID.water || overlapsObstacle(map, x, y, strict ? P.clear : P.clear / 2) || isOver(world, x, y) || underRoof(world, x, y)) return Infinity;
  if (shutOut(world, { x, y }) && !shutOut(world)) return Infinity; // on the other side of a shut door
  const steep = unevenness(map, x, y, P.foot);
  if (steep > P.level * (strict ? 1 : 3)) return Infinity;
  const way = near ? nav.way(x, y) : nav.dist(x, y);
  if (!(way < d * P.detour) || (off && byWreck(world, x, y))) return Infinity;
  if (isRoofed(map, x, y, strict ? P.under : P.under / 2) || (strict && isHigh(map, x, y, P.span, P.low))) return Infinity;
  const walled = headingAt(world, x, y) === null ? P.hull.walled : 0;
  if (walled && strict) return Infinity;
  const cost = (best === null ? 0 : Math.abs(d - best) + (way - d) * 0.5) + steep * 8 + walled + (isHidden(world, x, y) || byWreck(world, x, y) ? P.hidden : 0);
  return cost < least ? cost + (R.wanted - roomAround(world, x, y)) * R.worth : Infinity;
}

const BOTH = [true, false], LOOKS = BOTH.flatMap((near) => BOTH.flatMap((off) => BOTH.map((strict) => ({ strict, off, near })))); // what is asked of a place, less with every look

/** Open, level ground where a carrier can hang low, [x, y]: near the player, or by the place that the map has for it. */
export function pickupSpot(world) {
  const { player: p, map: { anchors: { pickup } } } = world, [cx, cy] = pickup ?? [p.x, p.y], [lo, hi] = pickup ? P.around : P.near;
  for (const look of LOOKS) {
    let best = null, least = Infinity;
    for (let k = 0; k < P.rings; k++) {
      const d = lo + ((hi - lo) * k) / (P.rings - 1);
      for (let i = 0; i < P.turns; i++) {
        const a = p.aim + (i / P.turns) * TAU, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, far = pickup ? d : 0, cost = against(world, x, y, pickup ? null : P.best, look, least - far) + far;
        if (cost < least) { least = cost; best = [x, y]; }
      }
    }
    if (best) return best;
  }
  return openGround(world.map, clamp(cx, P.edge, world.arena.w - P.edge), clamp(cy, P.edge, world.arena.h - P.edge), p.radius, CARRIER.search);
}

// ---------- for the machines that are left ----------

const S = FERRY.site, C = FERRY.crew;

/** Does something stand in the way there? round (of S.rounds): bare: also what it could throw over; hovers: not the land itself. */
function isBarred({ map }, [x, y], r, { bare, hovers }) {
  let barred = surfaceAt(map, x, y) === SURFACE_ID.water;
  obstaclesNear(map, x, y, r, (o) => { barred ||= bare || !(S.gives.includes(o.kind) || (hovers && S.land.includes(o.kind))); });
  return barred;
}

/** Where the machines gather behind its ramp, from the foot of it back. */
const yard = (at) => [[0, 0], [C.behind, 0], [C.behind, C.file * 1.5], [C.behind, -C.file * 1.5], [C.behind + C.row * 2, 0]].map(([back, beside]) => footOf(at, beside, back));
const underHull = (at) => S.body.map(([u, v]) => alongHull(at, u, v)), aroundIt = (at) => S.wings.map(([u, v]) => alongHull(at, u, v));

/** All that it throws over as it comes down: circles [x, y, r]. */
export const throwsOver = (at) => [...underHull(at).map((p) => [...p, S.clear]), ...aroundIt(at).map((p) => [...p, S.reach]), ...yard(at).map((p) => [...p, C.file])];

/** Can machines gather behind its ramp and walk up it? */
const hasWayUp = (world, at, { step, bare }) => yard(at).every((p) => !isBarred(world, p, C.file / 2, { bare }) && Math.abs(heightAt(world.map, ...p) - at.z) < step);

/** How its hull stands there with that heading: {x, y, z (as high as the highest ground under it), face, hovers}, or null. */
function standsAt(world, x, y, face, round) {
  const { map } = world, { level, bare, hovers } = round, at = { x, y, face, z: 0, hovers: !!hovers }, spots = underHull(at);
  if (spots.some((p) => isBarred(world, p, S.clear, round) || isLittered(map, ...p, 0))) return null;
  const ground = spots.map((p) => heightAt(map, ...p));
  at.z = Math.max(...ground);
  if (at.z - Math.min(...ground) > level || !clearOfRock(map, x, y, face, P.hull.top - P.hover)) return null;
  const wrong = aroundIt(at).some((p) => isHigh(map, ...p, S.reach, S.low, bare ? [] : [...S.gives, ...(hovers ? S.land : [])])) || S.over.some(([u, v]) => isRoofed(map, ...alongHull(at, u, v), S.under));
  return wrong ? null : at;
}

/** Is (x, y) as far from the others, the player and the edge as it should be, and free of what no heading gets round? */
function isFree(world, x, y, round) {
  const { arena: { w, h }, player: p, carriers } = world;
  if (x < S.edge || y < S.edge || x > w - S.edge || y > h - S.edge || dist2(x, y, p.x, p.y) < S.player ** 2 || carriers.some((c) => outbound(c) && dist2(x, y, c.x, c.y) < S.apart ** 2)) return false;
  return !isBarred(world, [x, y], S.clear, round) && !underRoof(world, x, y) && !isOver(world, x, y) && !byWreck(world, x, y);
}

/**
 * Looks for where a carrier with a hold comes down for `crew`, as near to all of them as it can, its ramp toward them. Step generator, one place a step: it returns {x, y, z, face, hovers}, or null when there is no room for one now.
 */
export function* seekPlace(world, crew) {
  const n = crew.length, mx = crew.reduce((sum, a) => sum + a.x, 0) / n, my = crew.reduce((sum, a) => sum + a.y, 0) / n;
  const mid = crew.reduce((best, a) => (dist2(a.x, a.y, mx, my) < dist2(best.x, best.y, mx, my) ? a : best)), { x: cx, y: cy } = mid, out = shutOut(world, mid);
  for (const round of S.rounds) for (let k = 1; k <= round.rings; k++) {
    for (let i = 0; i < S.turns; i++) {
      const a = ((i + (k % 2) / 2) / S.turns) * TAU, r = S.ring * k, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (!isFree(world, x, y, round) || shutOut(world, { x, y }) !== out) continue;
      for (const face of headings(Math.atan2(y - my, x - mx), S.headings, TAU)) {
        const at = standsAt(world, x, y, face, round);
        if (at && hasWayUp(world, at, round)) return at;
      }
      yield;
    }
  }
  return null;
}

/** Where one with a grip comes down for a tank, which drives there: [x, y]. */
export function gripPlace(world, a) {
  for (const room of FERRY.grip.rooms) {
    const at = landingGround(world, a.x, a.y, room, FERRY.grip.search, null, (x, y) => !byWreck(world, x, y));
    if (at) return at;
  }
  return [a.x, a.y];
}
