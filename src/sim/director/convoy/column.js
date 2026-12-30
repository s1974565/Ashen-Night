// How the convoy's carriers drive (CONVOY.drive): one behind the other along the road, the first one behind the player, short of what shuts the road and of ground that a strike marks.
import { CONVOY, ENEMIES } from '../../../config/index.js';
import { clamp, dist2, lerp } from '../../../core/math.js';
import { blowShell } from '../../combat.js';
import { heightAt } from '../../terrain.js';
import { markedAt } from '../flight.js';
import { nearestOn, onRoad, setOnRoad } from './road.js';

const C = CONVOY, D = C.drive, LOOK = 40; // LOOK: how far ahead and behind the slope is felt

function crowded(world, t) {
  const { reach, count } = D.swarm;
  let n = 0;
  world.forEnemiesNear(t.x, t.y, reach, (e) => { if (!e.dead && !ENEMIES[e.type].static && dist2(e.x, e.y, t.x, t.y) < reach * reach) n++; });
  return n > count;
}

/** The first of them follows the player: × its speed, by how far they are ahead of it, or behind the last one. */
export function behindPlayer(world, left) {
  const { near, far, lost, wait } = D.follow, least = world.convoy.index < C.blocks.length ? D.follow.least : D.follow.home, p = world.player, at = nearestOn(world.convoy.road, p.x, p.y), ahead = at - left[0].s, behind = left.at(-1).s - at;
  if (behind > lost[0]) return lerp(least, wait, clamp((behind - lost[0]) / (lost[1] - lost[0]), 0, 1));
  const k = clamp((ahead - near) / (far - near), 0, 1);
  return lerp(least, 1, k * k * (3 - 2 * k));
}

/** The first of them waits for a column that has come apart: × its speed. */
export function gather({ convoy: { length } }, count) {
  const [from, to] = D.close, whole = (count - 1) * (D.gap + D.headway * D.speed);
  return count > 1 ? lerp(1, D.slack, clamp((length / whole - from) / (to - from), 0, 1)) : 1;
}

/** What the engine gives here: less uphill, and in the thick of the swarm. */
export function pace(world, t) {
  const { map, convoy: { road } } = world, a = onRoad(road, t.s + LOOK), b = onRoad(road, t.s - LOOK);
  const slope = (heightAt(map, a.x, a.y) - heightAt(map, b.x, b.y)) / (2 * LOOK);
  return D.speed * clamp(1 - slope * D.climb, D.least, 1) * (crowded(world, t) ? D.swarm.slow : 1);
}

/** Where strikes lie across the road from the last carrier on: [from, to] along it, each with the room the drivers leave before it. */
export function marked(world, last) {
  const { off, ahead, step } = C.heed, { road, lead } = world.convoy, list = [];
  if (!world.beacons.length && !world.strikes.length && !world.fields.length) return list;
  for (let s = last.s, open = null; s <= Math.min(lead + ahead, road.end); s += step) {
    const { x, y } = onRoad(road, s);
    if (!markedAt(world, x, y, off)) open = null;
    else if (open) open[1] = s;
    else list.push(open = [s, s]);
  }
  return list;
}

/** How far carrier t may go for that: to the edge of the marked ground before it. One that is on it gets off it by itself (flight.js). */
export function heed(t, grounds) {
  const near = grounds.find(([, to]) => to > t.s);
  return near ? Math.max(0, near[0] - 2 * C.heed.step - t.s) : Infinity;
}

/** The drivers say so once when a strike of the player's holds them up, and again only after they have driven on. */
export function tellWait(world, c, first, room) {
  if (room > D.gap) { if (first.v > D.speed * 0.3) c.waits = false; return; }
  if (c.waits || c.phase === 'ready' || world.trucks.some((t) => t.flee)) return;
  c.waits = true;
  world.events.emit('convoyWaits', { x: first.x, y: first.y });
}

/** The way free before carrier t, behind `before`, the one it follows (none: as far as the road is). */
const roomFor = (t, before, free) => (before ? before.s - t.s - D.gap - D.headway * t.v : free - t.s);

const towards = (from, to, most) => from + clamp(to - from, -most, most);

/** One step of carrier t behind `before`, at most at speed `most`; free: how far along the road the way is free, held: how far it may go for a strike (heed). */
export function drive(world, t, { before, free, held }, most, dt) {
  const room = roomFor(t, before, free), backing = before && before.v < -4 && room < 0; // the one before it comes backwards: it makes room
  const want = clamp(Math.min(held, room) * 1.1, backing ? -C.flee.reverse : 0, most); // eases off as the gap closes
  t.v = towards(t.v, want, (want > t.v === t.v >= 0 ? D.accel : D.brake) * dt);
  t.s = Math.max(C.inside, t.s + t.v * dt);
  t.lat = towards(t.lat, t.side * D.weave, Math.abs(t.v) * 0.2 * dt);
  t.yaw = towards(t.yaw, 0, Math.min(1, Math.abs(t.v) / 40) * C.flee.straighten * dt);
  setOnRoad(world.convoy.road, t);
  if (t.v > C.plough.from) plough(world, t);
}

/** What the bumper meets: the small ones of the swarm go under it, a wreck is shoved off the road. */
function plough(world, t) {
  const { ahead, reach, maxMass, damage, ap, knock } = C.plough, c = Math.cos(t.heading), s = Math.sin(t.heading), x = t.x + c * ahead, y = t.y + s * ahead;
  world.forEnemiesNear(x, y, reach + 20, (e) => {
    const def = ENEMIES[e.type], r = reach + def.radius, out = (e.x - x) * -s + (e.y - y) * c < 0 ? -1 : 1;
    if (e.dead || def.flying || def.mass > maxMass || dist2(e.x, e.y, x, y) > r * r) return;
    blowShell(world, e, ap, damage, c * 0.5 - s * out, s * 0.5 + c * out, knock, 'ally');
  });
  for (const w of world.trucks) if (w.state === 'lost' && dist2(w.x, w.y, x, y) < (t.radius + reach) ** 2) w.push = Math.sign(w.lat || 1);
}

/** A lost one rolls out of the column until it stands beside the road. */
export function rollOut(world, t, dt) {
  const { off, brake, shift } = C.wreck, moving = t.v > 0 || t.push;
  if (!moving || Math.abs(t.lat) >= off) return;
  t.v = Math.max(0, t.v - brake * dt);
  t.s += t.v * dt;
  t.lat = towards(t.lat, off * Math.sign(t.lat || t.side), shift * dt);
  setOnRoad(world.convoy.road, t);
}
