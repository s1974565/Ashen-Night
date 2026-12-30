// Where what is called from the ship comes down. One pod steers for the open ground nearest to its beacon. The turrets of a call come down apart from each other around it, each where it sees far toward where
// the swarm comes from and has no other turret in its line of fire (STRIKE_RULES.sentry.sites).
import { PLAYER, STRIKE_RULES } from '../config/index.js';
import { TAU } from '../core/math.js';
import { isPeopled, isRoofed, landingGround } from './clearsky.js';
import { underRoof, underSky } from './roof.js';
import { clearOfShields } from './shields.js';
import { heightAt, lineOfSight, overlapsObstacle, unevenness, wallBetween, walledOff, wallsAround } from './terrain.js';

const { over: OVER, sites: S, gun: { height: MUZZLE } } = STRIKE_RULES.sentry;

/** Open ground at or near (x, y), nobody on it, where the player can reach what a pod brings: [x, y]. */
export const podSite = (world, x, y) => landingGround(world, ...clearOfShields(world, ...underSky(world, x, y)), PLAYER.mech.radius, STRIKE_RULES.podSearch);

/** The ways the swarm comes from, seen from (x, y) (rad): from the nearest places it sets out from, else from its front, else ahead along the throw. */
function bearings({ heads, front }, { x, y, dirX, dirY }) {
  const far = ([hx, hy]) => Math.hypot(hx - x, hy - y);
  if (heads?.length) return heads.slice().sort((a, b) => far(a) - far(b)).slice(0, S.heads).map(([hx, hy]) => Math.atan2(hy - y, hx - x));
  return [front ?? Math.atan2(dirY, dirX)];
}

/** Can a turret stand at (x, y), on the same side of every wall as the beacon and about as high? */
function stands(world, b, x, y) {
  const { map, arena: { w, h }, frontier } = world, m = STRIKE_RULES.edgeMargin;
  const [cx, cy] = clearOfShields(world, x, y);
  return x > m && x < w - m && y > Math.max(m, (frontier ?? 0) + m) && y < h - m && cx === x && cy === y && !overlapsObstacle(map, x, y, S.room)
    && unevenness(map, x, y, S.room) < S.level && Math.abs(heightAt(map, x, y) - heightAt(map, b.x, b.y)) < S.off
    && !walledOff(map, b.x, b.y, x, y) && !isRoofed(map, x, y, S.sky) && !isPeopled(world, x, y, S.sky) && !underRoof(world, x, y);
}

/** How much a turret at (x, y) sees of the ground around the ways `ways` (0..1). */
function sightFrom({ map }, walls, ways, x, y) {
  const foot = heightAt(map, x, y);
  let seen = 0;
  for (const way of ways) for (const turn of S.fan) for (const d of S.looks) {
    const tx = x + Math.cos(way + turn) * d, ty = y + Math.sin(way + turn) * d, ground = heightAt(map, tx, ty);
    if (lineOfSight(map, x, y, tx, ty, OVER + Math.max(0, foot - ground) / 2) && !wallBetween(walls, x, y, foot + MUZZLE, tx, ty, ground + S.mark)) seen++;
  }
  return seen / (ways.length * S.fan.length * S.looks.length);
}

/** Is either of two turrets, `dx`, `dy` apart, in the other's line of fire along the way a? */
function inLine(dx, dy, a) {
  const ahead = Math.abs(dx * Math.cos(a) + dy * Math.sin(a));
  return ahead < S.far && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) < S.wide;
}

/** The places [x, y] of n turrets around beacon b {x, y, dirX, dirY}. */
export function turretSites(world, b, n) {
  const ways = bearings(world, b), walls = wallsAround(world.map, b.x, b.y, S.reach + S.looks.at(-1)), spots = [], sites = [];
  for (let r = 0; r <= S.reach; r += S.step) for (let i = 0, m = Math.max(1, Math.round((TAU * r) / S.step)); i < m; i++) {
    const x = b.x + Math.cos((i / m) * TAU) * r, y = b.y + Math.sin((i / m) * TAU) * r;
    if (stands(world, b, x, y)) spots.push({ x, y, worth: sightFrom(world, walls, ways, x, y) - (S.stray * r) / S.reach });
  }
  const others = [...world.sentries.filter((s) => !s.mount), ...world.beacons.flatMap((o) => o.pods ?? [])].map(({ x, y }) => [x, y]); // those that stand, and what is still on its way down
  while (sites.length < n) {
    let best = null, most = -Infinity;
    for (const { x, y, worth } of spots) {
      if (others.some(([ox, oy]) => Math.hypot(ox - x, oy - y) < S.apart)) continue;
      const crossed = others.reduce((sum, [ox, oy]) => sum + ways.filter((a) => inLine(ox - x, oy - y, a)).length, 0) / ways.length;
      if (worth - crossed * S.lane > most) [best, most] = [[x, y], worth - crossed * S.lane];
    }
    const a = Math.atan2(b.dirY, b.dirX) + TAU / 4 + (sites.length / n) * TAU; // nowhere so good: beside the beacon, wherever there is room
    sites.push(best ?? podSite(world, b.x + Math.cos(a) * S.apart, b.y + Math.sin(a) * S.apart));
    others.push(sites.at(-1));
  }
  return sites;
}
