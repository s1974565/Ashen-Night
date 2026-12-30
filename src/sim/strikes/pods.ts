import type { Pair, Aimed, Beacon, Pod, World } from '../types.ts';
import type { StrikeByKind } from '../../config/index.ts';
import type { Obstacle } from '../terrain.ts';
// Where what is called from the ship comes down. One pod steers for the open ground nearest to its beacon. The turrets of a call come down apart from each other around it, each where it sees far toward where
// the swarm comes from and has no other turret in its line of fire (STRIKE_RULES.sentry.sites).
import { PLAYER, STRIKE_RULES, TURRETS } from '../../config/index.ts';
import { TAU } from '../../core/math.ts';
import { isPeopled, isRoofed, landingGround } from '../clearsky.ts';
import { underRoof, underSky } from '../roof.ts';
import { clearOfShields } from '../shields.ts';
import { heightAt, lineOfSight, overlapsObstacle, unevenness, wallBetween, walledOff, wallsAround } from '../terrain.ts';

import { explode } from '../combat.ts';
import { calledForce } from '../squad/room.ts';
import { spawnAlly } from '../allies.ts';
import { addSentry, callSentry } from '../sentries.ts';

const { over: OVER, sites: SITES, gun: { height: MUZZLE } } = STRIKE_RULES.sentry;

/** Open ground at or near (x, y), nobody on it, where the player can reach what a pod brings: [x, y]. */
const podSite = (world: World, worldX: number, worldY: number) => landingGround(world, ...clearOfShields(world, ...underSky(world, worldX, worldY)), PLAYER.mech.radius, STRIKE_RULES.podSearch);

/** The ways the swarm comes from, seen from (x, y) (rad): from the nearest places it sets out from, else from its front, else ahead along the throw. */
function bearings({ heads, front }: World, { x: worldX, y: worldY, dirX, dirY }: Aimed) {
  const far = ([hx, hy]: readonly number[]) => Math.hypot(hx - worldX, hy - worldY);
  if (heads?.length) return heads.slice().sort((start, end) => far(start) - far(end)).slice(0, SITES.heads).map(([hx, hy]) => Math.atan2(hy - worldY, hx - worldX));
  return [front ?? Math.atan2(dirY, dirX)];
}

/** Can a turret stand at (x, y), on the same side of every wall as the beacon and about as high? */
function stands(world: World, beacon: Aimed, worldX: number, worldY: number) {
  const { map, arena: { w: width, h: height }, frontier } = world, margin = STRIKE_RULES.edgeMargin;
  const [cx, cy] = clearOfShields(world, worldX, worldY);
  return worldX > margin && worldX < width - margin && worldY > Math.max(margin, (frontier ?? 0) + margin) && worldY < height - margin && cx === worldX && cy === worldY && !overlapsObstacle(map, worldX, worldY, SITES.room)
    && unevenness(map, worldX, worldY, SITES.room) < SITES.level && Math.abs(heightAt(map, worldX, worldY) - heightAt(map, beacon.x, beacon.y)) < SITES.off
    && !walledOff(map, beacon.x, beacon.y, worldX, worldY) && !isRoofed(map, worldX, worldY, SITES.sky) && !isPeopled(world, worldX, worldY, SITES.sky) && !underRoof(world, worldX, worldY);
}

/** How much a turret at (x, y) sees of the ground around the ways `ways` (0..1). */
function sightFrom({ map }: World, walls: Obstacle[], ways: number[], worldX: number, worldY: number) {
  const foot = heightAt(map, worldX, worldY);
  let seen = 0;
  for (const way of ways) for (const turn of SITES.fan) for (const distance of SITES.looks) {
    const tx = worldX + Math.cos(way + turn) * distance, ty = worldY + Math.sin(way + turn) * distance, ground = heightAt(map, tx, ty);
    if (lineOfSight(map, worldX, worldY, tx, ty, OVER + Math.max(0, foot - ground) / 2) && !wallBetween(walls, worldX, worldY, foot + MUZZLE, tx, ty, ground + SITES.mark)) seen++;
  }
  return seen / (ways.length * SITES.fan.length * SITES.looks.length);
}

/** Is either of two turrets, `dx`, `dy` apart, in the other's line of fire along the way a? */
function inLine(dx: number, dy: number, angle: number) {
  const ahead = Math.abs(dx * Math.cos(angle) + dy * Math.sin(angle));
  return ahead < SITES.far && Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle)) < SITES.wide;
}

/** The places [x, y] of n turrets around beacon b {x, y, dirX, dirY}. */
function turretSites(world: World, beacon: Aimed, count: number) {
  const ways = bearings(world, beacon), walls = wallsAround(world.map, beacon.x, beacon.y, SITES.reach + SITES.looks[SITES.looks.length - 1]), spots = [], sites: Pair[] = [];
  for (let radius = 0; radius <= SITES.reach; radius += SITES.step) for (let index = 0, samples = Math.max(1, Math.round((TAU * radius) / SITES.step)); index < samples; index++) {
    const worldX = beacon.x + Math.cos((index / samples) * TAU) * radius, worldY = beacon.y + Math.sin((index / samples) * TAU) * radius;
    if (stands(world, beacon, worldX, worldY)) spots.push({ x: worldX, y: worldY, worth: sightFrom(world, walls, ways, worldX, worldY) - (SITES.stray * radius) / SITES.reach });
  }
  const others = [
    ...world.sentries.filter((sentry) => !sentry.mount),
    ...world.beacons.flatMap((otherBeacon) => otherBeacon.pods ?? [])
  ].map(({ x: worldX, y: worldY }) => [worldX, worldY]); // those that stand, and what is still on its way down
  while (sites.length < count) {
    let best: Pair | null = null, most = -Infinity;
    for (const { x: worldX, y: worldY, worth } of spots) {
      if (others.some(([ox, oy]) => Math.hypot(ox - worldX, oy - worldY) < SITES.apart)) continue;
      const crossed = others.reduce((sum, [ox, oy]) => sum + ways.filter((angle) => inLine(ox - worldX, oy - worldY, angle)).length, 0) / ways.length;
      if (worth - crossed * SITES.lane > most) [best, most] = [[worldX, worldY], worth - crossed * SITES.lane];
    }
    const angle = Math.atan2(beacon.dirY, beacon.dirX) + TAU / 4 + (sites.length / count) * TAU; // nowhere so good: beside the beacon, wherever there is room
    const site = best ?? podSite(world, beacon.x + Math.cos(angle) * SITES.apart, beacon.y + Math.sin(angle) * SITES.apart);
    sites.push(site);
    others.push(site);
  }
  return sites;
}

type DropDef = StrikeByKind['sentry' | 'squad' | 'resupply' | 'mechdrop'];

function landPod(world: World, id: string, def: DropDef, x: number, y: number, big = false) {
  explode(world, x, y, def.dropRadius, def.dropDamage, {
    ap: STRIKE_RULES.podAp, friendly: true, friendlyFrac: def.friendlyFrac, knock: big ? STRIKE_RULES.bigPodKnock : STRIKE_RULES.podKnock, source: 'pod',
  });
  world.events.emit('pod', { id, x, y, big });
}

/** One pod by the beacon; returns where it stands: [x, y]. */
export function dropPod(world: World, beacon: Beacon, def: DropDef, big = false) {
  const site = podSite(world, beacon.x, beacon.y);
  landPod(world, beacon.id, def, ...site, big);
  return site;
}

type MultiDrop = StrikeByKind['sentry' | 'squad'];

/** Assign every pod its site, arrival time and contents once, while the beacon counts down. */
function planPods(world: World, beacon: Beacon, def: MultiDrop): Pod[] {
  const { brings } = beacon;
  if (def.kind === 'sentry') {
    const guns = brings?.guns ?? def.guns;
    const sites = brings ? [podSite(world, beacon.x, beacon.y)] : turretSites(world, beacon, guns.length);
    return sites.map(([x, y], index) => ({ x, y, after: index * def.podGap, gun: guns[index] }));
  }

  const force = brings?.force ?? calledForce(world), podCount = brings?.pods ?? def.pods;
  const pods = Array.from({ length: podCount }, (_, index) => {
    const angle = Math.atan2(beacon.dirY, beacon.dirX) + (index / podCount) * TAU;
    const [x, y] = podSite(world, beacon.x + Math.cos(angle) * def.podSpread, beacon.y + Math.sin(angle) * def.podSpread);
    const crew: string[] = [];
    return { x, y, after: index * def.podGap, crew };
  });
  let nextPod = 0;
  for (const [type, count] of Object.entries(force)) {
    for (let member = 0; member < count; member++) pods[nextPod++ % podCount].crew.push(type);
  }
  return pods;
}

/** Drop each pod on its own beat. Keep the beacon until the last one lands. */
export function updatePods(world: World, beacon: Beacon, def: MultiDrop, dt: number) {
  const pods = beacon.pods ??= planPods(world, beacon, def);
  beacon.timer -= dt;
  if (beacon.timer > 0) return true;
  const { brings } = beacon, aim = Math.atan2(beacon.dirY, beacon.dirX);
  for (const pod of pods) {
    if (pod.landed || beacon.timer + pod.after > 0) continue;
    pod.landed = true;
    const { x, y, gun, crew } = pod;
    landPod(world, beacon.id, def, x, y);
    if (gun !== undefined) {
      if (brings) addSentry(world, { ...TURRETS[gun], ammo: undefined }, x, y, { aim, given: true });
      else callSentry(world, TURRETS[gun], x, y, aim);
    } else if (def.kind === 'squad') {
      crew.forEach((type, index) => {
        const angle = (index / crew.length) * TAU;
        spawnAlly(world, type, x + Math.cos(angle) * def.ring, y + Math.sin(angle) * def.ring, {
          mode: brings?.mode ?? 'follow', returned: brings?.returned, guard: brings?.guard, called: !brings,
        });
      });
    }
  }
  return pods.some((pod) => !pod.landed);
}
