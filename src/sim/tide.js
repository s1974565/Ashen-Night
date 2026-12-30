// The tide (config/tide.js): tens of thousands of the swarm on their way in from the horizon. world.tide, null on nights without one:
// {clock (s they have walked), pace (0..1 of their speed), left (bodies out there), came (that became machines), x0, y0, ux, uy, born (clock at which each set off, its
// place then and its heading), kind (index in TIDE.types), worth (× what each pays), lead (0..1: how early it runs ahead), ran (goes up when somebody has run, for the renderer), alive (0 | 1), free (slots nobody has), home (null until dawn, then 1 for who has turned back), sends, setOff and lost (go up when somebody sets off or is gone, for the renderer)}.
// Where a body is follows from the clock alone, so one that only walks costs nothing. Every blast reaches them (combat/tidal.js).
import { ENEMY_AI, TIDE } from '../config/index.js';
import { approach, clamp, dist2, lerp } from '../core/math.js';
import { hash2, valueNoise } from '../core/noise.js';
import { offPlateau } from '../core/plateau.js';
import { placeOf, take } from './combat.js';
import { roomLeft, spawnEnemy, stillness, worthNow } from './enemies.js';
import { drawKind } from './kinds.js';

const { types: TYPES, clumps: CLUMPS, run: RUN } = TIDE, SPEED = ENEMY_AI.march.speed;
const SHARES = 4; // every body is looked at once in so many steps

export function createTide() {
  const n = TIDE.room, floats = () => new Float32Array(n);
  return { clock: 0, pace: 1, left: 0, came: 0, x0: floats(), y0: floats(), ux: floats(), uy: floats(), born: floats(), worth: floats(), lead: floats(), ran: 0, kind: new Uint8Array(n), alive: new Uint8Array(n),
    free: Array.from({ length: n }, (_, i) => n - 1 - i), home: null, sends: [], setOff: 0, lost: 0, turn: 0, wait: 0, sentAt: 0 };
}

/**
 * Let `n` bodies of `mix` set off over `over` s of the tide's own clock, from angle `from` to `to`, `r` out (from the horizon by default); without `n`, `rate` a second
 * until it is ended (over = 0). Returns the send, which may be changed on the way.
 */
export function sendTide(world, { n = Infinity, over = Infinity, rate = n / over, mix, from, to, r = TIDE.far }) {
  const send = { left: n, over, rate, mix, from, to, r, due: 0, worth: worthNow(world) };
  world.tide.sends.push(send);
  return send;
}

/** One sets off at angle `a`, `r` out. */
function setOff(world, tide, a, r, kind, worth, thick) {
  const i = tide.free.pop();
  if (i === undefined) return;
  const { x, y } = world.map.plateau, x0 = x + Math.sin(a) * r, y0 = y - Math.cos(a) * r, b = a * TIDE.squeeze;
  const dx = x + Math.sin(b) * TIDE.aim - x0, dy = y - Math.cos(b) * TIDE.aim - y0, d = Math.hypot(dx, dy);
  tide.x0[i] = x0;
  tide.y0[i] = y0;
  tide.ux[i] = dx / d;
  tide.uy[i] = dy / d;
  tide.born[i] = tide.clock;
  tide.kind[i] = TYPES.indexOf(kind);
  tide.worth[i] = worth;
  tide.lead[i] = clamp(thick * 1.3 - 0.45 + hash2(i, 7, 19) * 0.6, 0, 1);
  tide.alive[i] = 1;
  tide.left++;
}

/** Those who set off in these `dt` s of the tide's clock: more of them in some places than in others. */
function advanceSends(world, tide, dt) {
  const { rng } = world;
  let any = false;
  tide.sends = tide.sends.filter((s) => {
    s.due += Math.min(s.rate * dt, s.left);
    for (; s.due >= 1; s.due--) {
      const a = rng.range(s.from, s.to), thick = valueNoise(a * CLUMPS.across + 40, tide.clock * CLUMPS.along, 23);
      s.left--;
      any = true;
      if (rng.chance(clamp((thick - 0.3) * 2.5, CLUMPS.least, 1))) setOff(world, tide, a, s.r + rng.next() * TIDE.spread, drawKind(world, s.mix), s.worth, thick);
    }
    s.over -= dt;
    return s.over > 0 && s.left >= 1;
  });
  if (any) tide.setOff++;
}

/** How far body i at `d` from the middle and `off` from the player still runs before it has to wait for room, in units. */
const runLeft = (tide, i, d, off) => { const own = 1 - tide.lead[i]; return Math.min(d - lerp(...RUN.to, own), off - lerp(...RUN.off, own)); };

const [FROM, FROM1] = RUN.from, [TO, TO1] = RUN.to, [OFF, OFF1] = RUN.off;

/**
 * Those in front run on ahead of the others when the field is full (TIDE.run). open: 0..1, how much room there is; walks: 0..1 of the pace of all. Returns how many are. Everything is written out: everybody is looked at in every step.
 */
function runAhead({ player: p, map: { plateau } }, tide, dt, open, walks) {
  const { alive, x0, y0, ux, uy, born, lead, clock } = tide, wait = 1 - open, slow = 1 / RUN.slow, cx = plateau.x, cy = plateau.y, px = p.x, py = p.y, far2 = FROM1 * FROM1;
  let n = 0;
  for (let i = 0; i < TIDE.room; i++) {
    if (alive[i] === 0) continue;
    const way = (clock - born[i]) * SPEED, x = x0[i] + ux[i] * way, y = y0[i] + uy[i] * way, dx = x - cx, dy = Math.min(0, y - cy), d2 = dx * dx + dy * dy;
    if (d2 > far2) continue;
    const d = Math.sqrt(d2), l = lead[i], away = Math.min(1, (FROM + (FROM1 - FROM) * l - d) * slow);
    if (away <= 0) continue;
    n++;
    const off = Math.sqrt((x - px) * (x - px) + (y - py) * (y - py)), left = Math.min(d - TO1 + (TO1 - TO) * l, off - OFF1 + (OFF1 - OFF) * l) * slow;
    const go = open + wait * Math.max(0, Math.min(1, left)), pace = (walks + (1 - walks) * away) * go;
    born[i] -= (pace - walks) * dt;
  }
  tide.ran++;
  return n;
}

/** Those at the door become machines, where they are, as far as the field has room; the less there is, the farther in they are by then. */
function letIn(world, tide) {
  const { ux, uy, alive } = tide, p = world.player, { plateau } = world.map, door2 = TIDE.door ** 2, near2 = TIDE.near ** 2;
  let room = roomLeft(world);
  const open = clamp(room / TIDE.ease, 0, 1);
  for (let i = tide.turn; i < TIDE.room && room > 0; i += SHARES) {
    if (!alive[i] || tide.home?.[i]) continue;
    const { x, y } = placeOf(tide, i);
    const off2 = dist2(x, y, p.x, p.y), d2 = dist2(x, y, plateau.x, plateau.y);
    if (!(d2 < door2 || off2 < near2) || !world.inArena(x, y, ENEMY_AI.bounds / 2)) continue;
    if (open < 1 && !tide.home && runLeft(tide, i, Math.sqrt(d2), Math.sqrt(off2)) > RUN.slow + open * TIDE.door) continue;
    const e = spawnEnemy(world, TYPES[tide.kind[i]], x, y, { march: true, walked: true, worth: tide.worth[i] });
    e.facing = Math.atan2(uy[i], ux[i]);
    e.vx = ux[i] * SPEED;
    e.vy = uy[i] * SPEED;
    take(tide, i);
    tide.came++;
    room--;
  }
  tide.turn = (tide.turn + 1) % SHARES;
}

/** The sun is up: nobody sets off any more, and all but the nearest, a `share` of them, turn round and go back over the horizon. */
export function turnBack({ map: { plateau }, tide }, share) {
  if (!tide) return;
  const off = [];
  for (let i = 0; i < TIDE.room; i++) if (tide.alive[i]) off.push([offPlateau(plateau, placeOf(tide, i).x, placeOf(tide, i).y), i]);
  off.sort((a, b) => a[0] - b[0]);
  tide.sends.length = 0;
  tide.home = new Uint8Array(TIDE.room);
  for (const [, i] of off.slice(Math.round(off.length * share))) {
    ({ x: tide.x0[i], y: tide.y0[i] } = placeOf(tide, i));
    tide.ux[i] *= -1;
    tide.uy[i] *= -1;
    tide.born[i] = tide.clock;
    tide.home[i] = 1;
  }
  tide.setOff++;
}

/** How many are still on their way here once the others have turned back. */
export const stillComing = ({ tide }) => (tide?.home ? tide.left - tide.home.reduce((n, gone, i) => n + (gone && tide.alive[i]), 0) : 0);

/** Call visit(x, y) for each of those. */
export function eachComing({ tide }, visit) {
  if (!tide?.home || !tide.left) return;
  for (let i = 0; i < TIDE.room; i++) {
    if (!tide.alive[i] || tide.home[i]) continue;
    const { x, y } = placeOf(tide, i);
    visit(x, y);
  }
}

/** After that they walk whether the field has room or not: who comes waits at the door for it, who goes is gone past the horizon. */
function lastOnes(world, tide, dt) {
  const { plateau } = world.map, full = roomLeft(world) <= 0;
  for (let i = 0; i < TIDE.room; i++) {
    if (!tide.alive[i]) continue;
    const { x, y } = placeOf(tide, i), d = offPlateau(plateau, x, y);
    if (tide.home[i]) { if (d > TIDE.far) take(tide, i); } else if (full && d < TIDE.door) tide.born[i] += dt;
  }
  if (full) tide.setOff++;
}

export function updateTide(world, dt) {
  const { tide, map: { plateau } } = world;
  if (!tide) return;
  if (tide.home) {
    if (!tide.left) return;
    tide.clock += dt;
    lastOnes(world, tide, dt);
    return void letIn(world, tide);
  }
  const open = clamp(roomLeft(world) / TIDE.ease, 0, 1), awake = 1 - stillness(world, plateau.x, plateau.y - TIDE.door); // they stop for a sound as those at the door do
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
export function wayIn({ rng, map: { plateau } }, count, as) {
  const { wide, stray, turn, squeeze } = TIDE.giants, { r: [near, far], gait, apart: most } = TIDE.giants[as], first = rng.next(), apart = Math.min(most, wide / Math.max(1, count - 1));
  return Array.from({ length: count }, (_, k) => {
    const a = (k - (count - 1) / 2 + rng.range(-stray, stray)) * apart, r = near + (far - near) * ((first + k * 0.618) % 1), b = a * squeeze;
    const x = plateau.x + Math.sin(a) * r, y = plateau.y - Math.cos(a) * r;
    return { x, y, facing: Math.atan2(plateau.y - Math.cos(b) * TIDE.aim - y, plateau.x + Math.sin(b) * TIDE.aim - x) + rng.range(-turn, turn), gait: rng.range(...gait) };
  });
}

/** Has one that walks in come as far as it does unseen by the rest of the game: through the door of the tide, or over the border where there is none? */
export const isIn = (world, e) => world.inArena(e.x, e.y) && (!world.tide || offPlateau(world.map.plateau, e.x, e.y) < TIDE.door);
