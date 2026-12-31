import type { EnemyType, Enemy, TideSend, Tide, World, SendOptions, TideFormation } from './types.ts';
// The tide (config/missions/tide.ts): tens of thousands of the swarm on their way in from the horizon. world.tide, null on nights without one:
// {clock (s they have walked), pace (0..1 of their speed), left (bodies out there), came (that became machines), x0, y0, ux, uy, born (clock at which each set off, its
// place then and its heading), kind (index in TIDE.types), worth (× what each pays), lead (0..1: how early it runs ahead), ran (goes up when somebody has run, for the renderer), alive (0 | 1), free (slots nobody has), home (null until dawn, then 1 for who has turned back), sends, setOff and lost (go up when somebody sets off or is gone, for the renderer)}.
// Where a body is follows from the clock alone, so one that only walks costs nothing. Every blast reaches them (combat/tidal.ts).
import { ENEMY_AI, TIDE } from '../config/index.ts';
import { approach, clamp, dist2, lerp } from '../core/math.ts';
import { hash2, valueNoise } from '../core/noise.ts';
import { offPlateau } from '../core/world/plateau.ts';
import { placeOf, take } from './combat.ts';
import { roomLeft, spawnEnemy, stillness, worthNow } from './enemies.ts';
import { drawKind } from './kinds.ts';

const { types: TYPES, clumps: CLUMPS, run: RUN } = TIDE, SPEED = ENEMY_AI.march.speed;
const SHARES = 4; // every body is looked at once in so many steps

export function createTide(): Tide {
  const count = TIDE.room, floats = () => new Float32Array(count);
  return { clock: 0, pace: 1, left: 0, came: 0, limit: 0, x0: floats(), y0: floats(), ux: floats(), uy: floats(), born: floats(), worth: floats(), lead: floats(), ran: 0, kind: new Uint8Array(count), alive: new Uint8Array(count),
    free: Array.from({ length: count }, (_, slot) => count - 1 - slot), home: null, sends: [], setOff: 0, lost: 0, turn: 0, wait: 0, sentAt: 0 };
}

/**
 * Let `n` bodies of `mix` set off over `over` s of the tide's own clock, from angle `from` to `to`, `r` out (from the horizon by default); without `n`, `rate` a second
 * until it is ended (over = 0). Returns the send, which may be changed on the way.
 */
export function sendTide(world: World, { n: count = Infinity, over = Infinity, rate = count / over, mix, from, to, r: radius = TIDE.far }: SendOptions): TideSend {
  const send = { left: count, over, rate, mix, from, to, r: radius, due: 0, worth: worthNow(world) };
  const sends = world.tide!.sends;
  // Give finite orders a slot before a continuous stream can fill the horizon.
  const stream = Number.isFinite(count) ? sends.findIndex(other => !Number.isFinite(other.left)) : -1;
  if (stream < 0) sends.push(send);
  else sends.splice(stream, 0, send);
  return send;
}

/** One sets off at `angle`, `radius` units out. */
function setOff(world: World, tide: Tide, angle: number, radius: number, kind: EnemyType, worth: number, thick: number) {
  const slot = tide.free.pop();
  if (slot === undefined) return;
  const { x: worldX, y: worldY } = world.map.plateau!, x0 = worldX + Math.sin(angle) * radius, y0 = worldY - Math.cos(angle) * radius, aimAngle = angle * TIDE.squeeze;
  const dx = worldX + Math.sin(aimAngle) * TIDE.aim - x0, dy = worldY - Math.cos(aimAngle) * TIDE.aim - y0, distance = Math.hypot(dx, dy);
  tide.x0[slot] = x0;
  tide.y0[slot] = y0;
  tide.ux[slot] = dx / distance;
  tide.uy[slot] = dy / distance;
  tide.born[slot] = tide.clock;
  tide.kind[slot] = TYPES.indexOf(kind);
  tide.worth[slot] = worth;
  tide.lead[slot] = clamp(thick * 1.3 - 0.45 + hash2(slot, 7, 19) * 0.6, 0, 1);
  tide.alive[slot] = 1;
  if (slot >= tide.limit) tide.limit = slot + 1;
  tide.left++;
}

/** Clumping changes the angle of arrival without consuming a body on a rejected angle. */
function advanceSends(world: World, tide: Tide, dt: number) {
  const { rng } = world;
  const before = tide.left;
  tide.sends = tide.sends.filter(send => {
    const finite = Number.isFinite(send.left);
    if (!finite && send.over <= 0) return false;
    send.over -= dt;
    send.due = send.over <= 0 ? send.left : Math.min(send.left, send.due + send.rate * dt);
    while (send.due >= 1 && tide.free.length) {
      let angle = 0, thick = 0;
      for (let attempt = 0; attempt < 6; attempt++) {
        angle = rng.range(send.from, send.to);
        thick = valueNoise(angle * CLUMPS.across + 40, tide.clock * CLUMPS.along, 23);
        if (rng.chance(clamp((thick - 0.3) * 2.5, CLUMPS.least, 1))) break;
      }
      setOff(world, tide, angle, send.r + rng.next() * TIDE.spread, drawKind(world, send.mix), send.worth, thick);
      send.left--;
      send.due--;
    }
    if (!finite) send.due %= 1;
    return send.left > 0;
  });
  if (tide.left !== before) tide.setOff++;
}

const runLeft = (tide: Tide, slot: number, distance: number, off: number) => { const own = 1 - tide.lead[slot]; return Math.min(distance - lerp(...RUN.to, own), off - lerp(...RUN.off, own)); };

const [FROM, FROM1] = RUN.from, [TO, TO1] = RUN.to, [OFF, OFF1] = RUN.off;

/**
 * Those in front run on ahead of the others when the field is full (TIDE.run). open: 0..1, how much room there is; walks: 0..1 of the pace of all. Returns how many are. Everything is written out: everybody is looked at in every step.
 */
function runAhead({ player, map: { plateau } }: World, tide: Tide, dt: number, open: number, walks: number) {
  const { alive, x0, y0, ux, uy, born, lead, clock } = tide, wait = 1 - open, slow = 1 / RUN.slow, cx = plateau!.x, cy = plateau!.y, px = player.x, py = player.y, far2 = FROM1 * FROM1;
  let count = 0;
  for (let slot = 0; slot < tide.limit; slot++) {
    if (alive[slot] === 0) continue;
    const way = (clock - born[slot]) * SPEED, worldX = x0[slot] + ux[slot] * way, worldY = y0[slot] + uy[slot] * way, dx = worldX - cx, dy = Math.min(0, worldY - cy), d2 = dx * dx + dy * dy;
    if (d2 > far2) continue;
    const distance = Math.sqrt(d2), leadShare = lead[slot], away = Math.min(1, (FROM + (FROM1 - FROM) * leadShare - distance) * slow);
    if (away <= 0) continue;
    count++;
    const off = Math.sqrt((worldX - px) * (worldX - px) + (worldY - py) * (worldY - py)), left = Math.min(distance - TO1 + (TO1 - TO) * leadShare, off - OFF1 + (OFF1 - OFF) * leadShare) * slow;
    const go = open + wait * Math.max(0, Math.min(1, left)), pace = (walks + (1 - walks) * away) * go;
    born[slot] -= (pace - walks) * dt;
  }
  tide.ran++;
  return count;
}

/** Those at the door become machines, where they are, as far as the field has room; the less there is, the farther in they are by then. */
function letIn(world: World, tide: Tide) {
  const { ux, uy, alive } = tide, player = world.player, { plateau } = world.map, door2 = TIDE.door ** 2, near2 = TIDE.near ** 2;
  let room = roomLeft(world);
  const open = clamp(room / TIDE.ease, 0, 1);
  for (let slot = tide.turn; slot < tide.limit && room > 0; slot += SHARES) {
    if (!alive[slot] || tide.home?.[slot]) continue;
    const { x: worldX, y: worldY } = placeOf(tide, slot);
    const off2 = dist2(worldX, worldY, player.x, player.y), d2 = dist2(worldX, worldY, plateau!.x, plateau!.y);
    if (!(d2 < door2 || off2 < near2) || !world.inArena(worldX, worldY, ENEMY_AI.bounds / 2)) continue;
    if (open < 1 && !tide.home && runLeft(tide, slot, Math.sqrt(d2), Math.sqrt(off2)) > RUN.slow + open * TIDE.door) continue;
    const enemy = spawnEnemy(world, TYPES[tide.kind[slot]], worldX, worldY, { march: true, walked: true, worth: tide.worth[slot] });
    enemy.facing = Math.atan2(uy[slot], ux[slot]);
    enemy.vx = ux[slot] * SPEED;
    enemy.vy = uy[slot] * SPEED;
    take(tide, slot);
    tide.came++;
    room--;
  }
  tide.turn = (tide.turn + 1) % SHARES;
}

/** The sun is up: nobody sets off any more, and all but the nearest, a `share` of them, turn round and go back over the horizon. */
export function turnBack({ map: { plateau }, tide }: World, share: number) {
  if (!tide) return;
  const off = [];
  for (let slot = 0; slot < tide.limit; slot++) if (tide.alive[slot]) {
    const { x: worldX, y: worldY } = placeOf(tide, slot);
    off.push([offPlateau(plateau!, worldX, worldY), slot]);
  }
  off.sort((first, second) => first[0] - second[0]);
  tide.sends.length = 0;
  tide.home = new Uint8Array(TIDE.room);
  for (let rank = Math.round(off.length * share); rank < off.length; rank++) {
    const slot = off[rank][1];
    ({ x: tide.x0[slot], y: tide.y0[slot] } = placeOf(tide, slot));
    tide.ux[slot] *= -1;
    tide.uy[slot] *= -1;
    tide.born[slot] = tide.clock;
    tide.home[slot] = 1;
  }
  tide.setOff++;
}

/** How many are still on their way here once the others have turned back. */
export function stillComing({ tide }: World) {
  if (!tide?.home) return 0;
  let coming = 0;
  for (let slot = 0; slot < tide.limit; slot++) if (tide.alive[slot] && !tide.home[slot]) coming++;
  return coming;
}

/** Call visit(x, y) for each of those. */
export function eachComing({ tide }: World, visit: (worldX: number, worldY: number) => void) {
  if (!tide?.home || !tide.left) return;
  for (let slot = 0; slot < tide.limit; slot++) {
    if (!tide.alive[slot] || tide.home[slot]) continue;
    const { x: worldX, y: worldY } = placeOf(tide, slot);
    visit(worldX, worldY);
  }
}

/** After that they walk whether the field has room or not: who comes waits at the door for it, who goes is gone past the horizon. */
function lastOnes(world: World, tide: Tide, dt: number) {
  const { plateau } = world.map, full = roomLeft(world) <= 0;
  for (let slot = 0; slot < tide.limit; slot++) {
    if (!tide.alive[slot]) continue;
    const { x: worldX, y: worldY } = placeOf(tide, slot), distance = offPlateau(plateau!, worldX, worldY);
    if (tide.home![slot]) { if (distance > TIDE.far) take(tide, slot); } else if (full && distance < TIDE.door) tide.born[slot] += dt;
  }
  if (full) tide.setOff++;
}

export function updateTide(world: World, dt: number) {
  const { tide, map: { plateau } } = world;
  if (!tide) return;
  if (tide.home) {
    if (!tide.left) return;
    tide.clock += dt;
    lastOnes(world, tide, dt);
    return void letIn(world, tide);
  }
  const open = clamp(roomLeft(world) / TIDE.ease, 0, 1), awake = 1 - stillness(world, plateau!.x, plateau!.y - TIDE.door); // they stop for a sound as those at the door do
  const ahead = tide.left && open < 1 ? runAhead(world, tide, dt * awake, open, tide.pace) : TIDE.ahead, [least, most] = TIDE.full;
  tide.pace += (Math.max(open, lerp(most, least, Math.min(1, ahead / TIDE.ahead))) - tide.pace) * approach(TIDE.settle, dt);
  tide.clock += dt * tide.pace * awake;
  if ((tide.wait -= dt) <= 0) {
    advanceSends(world, tide, tide.clock - tide.sentAt);
    Object.assign(tide, { wait: TIDE.every, sentAt: tide.clock });
  }
  if (tide.left) letIn(world, tide);
}

/** `count` bosses walk in in one of the orders of TIDE.giants (`as`): their places {x, y, facing, gait}, neighbours never at one depth. */
export function wayIn({ rng, map: { plateau } }: World, count: number, as: TideFormation) {
  const { wide, stray, turn, squeeze } = TIDE.giants, { r: [near, far], gait, apart: most } = TIDE.giants[as], first = rng.next(), apart = Math.min(most, wide / Math.max(1, count - 1));
  return Array.from({ length: count }, (_, index) => {
    const angle = (index - (count - 1) / 2 + rng.range(-stray, stray)) * apart, radius = near + (far - near) * ((first + index * 0.618) % 1), aimAngle = angle * squeeze;
    const worldX = plateau!.x + Math.sin(angle) * radius, worldY = plateau!.y - Math.cos(angle) * radius;
    return {
      x: worldX, y: worldY,
      facing: Math.atan2(plateau!.y - Math.cos(aimAngle) * TIDE.aim - worldY, plateau!.x + Math.sin(aimAngle) * TIDE.aim - worldX) + rng.range(-turn, turn),
      gait: rng.range(...gait)
    };
  });
}

/** Has one that walks in come as far as it does unseen by the rest of the game: through the door of the tide, or over the border where there is none? */
export const isIn = (world: World, enemy: Enemy) => world.inArena(enemy.x, enemy.y) && (!world.tide || offPlateau(world.map.plateau!, enemy.x, enemy.y) < TIDE.door);
