// Whoever has begun to attack something stays with it (ENEMY_AI.grip). e.grip: what it is at, and whom it goes for: one of the player's side, a wall that bars its way (e.wall), the player, or null while it
// is on its way and takes whoever enemies/senses.js picks. The giants and what is rooted have a mind of their own, and people who run are no hold.
import { ENEMIES, ENEMY_AI as AI } from '../config/index.js';
import { behindGate } from '../core/gate.js';
import { clamp, dist2 } from '../core/math.js';
import { walledOff } from './terrain.js';

const G = AI.grip;

/** The spot of a wall or a dome `o` that e bites at, as something to go for: {o, x, y (inside it, straight ahead of e), seals}. */
function wallAt(e, o) {
  const wall = e.wall ??= { kind: 'wall', wall: true, o: null, x: 0, y: 0, radius: 0, seals: false };
  wall.o = o;
  wall.seals = !!o.seals;
  if (o.hw) {
    const c = Math.cos(o.rot), s = Math.sin(o.rot), dx = e.x - o.x, dy = e.y - o.y, lx = dx * c + dy * s, ly = dy * c - dx * s;
    const u = o.hw >= o.hh ? clamp(lx, -o.hw, o.hw) : 0, v = o.hw >= o.hh ? 0 : clamp(ly, -o.hh, o.hh);
    wall.x = o.x + u * c - v * s;
    wall.y = o.y + u * s + v * c;
  } else {
    wall.x = o.x;
    wall.y = o.y;
  }
  return wall;
}

/** It bites or shoots at whom it goes for. */
export function latch(world, e) {
  if (e.tk === 'person' || e.tk === 'resident') return;
  e.grip = e.target ?? world.player;
  e.gripAt = world.time;
}

function holdOn(world, e, o) {
  e.grip = e.target = wallAt(e, o);
  e.tk = 'wall';
  e.gripAt = world.time;
}

/** Has it struck at what it is at a moment ago? Then nobody it brushes against draws it off. */
export const isBusy = (world, e) => e.grip !== null && e.grip === e.target && !e.grip.wall && world.time - e.gripAt < 2 * AI.contactRate;

/** It bites at a wall, and those who push behind it on their way to the player bite there too as soon as they get at it. A wall with a hole in it holds nobody: they go for that. */
export function latchWall(world, e, o) {
  if (ENEMIES[e.type].sight || (o.seals && world.holes)) return;
  const fresh = e.grip?.o !== o;
  holdOn(world, e, o);
  if (!fresh) return;
  world.forEnemiesNear(e.x, e.y, G.behind, (b) => {
    const def = ENEMIES[b.type];
    if (b.grip || b.dead || b.post || def.sight || def.flying || !(def.damage > 0) || b.tk !== 'player' || dist2(b.x, b.y, e.x, e.y) > G.behind ** 2) return;
    holdOn(world, b, o);
    Object.assign(b.wall, { x: e.wall.x, y: e.wall.y });
  });
}

/** Is the player near enough to turn it from what it is at? Not through a wall that still stands, nor through the gate it is at. */
function pulled(world, e, d2) {
  if (d2 >= (G.pulls[e.type] ?? G.pull) ** 2 || (e.grip.half && behindGate(e.grip, e.x, e.y) > 0 !== behindGate(e.grip, world.player.x, world.player.y) > 0)) return false;
  return !walledOff(world.map, e.x, e.y, world.player.x, world.player.y);
}

/** Does it go on with what it is at? d2: how far off the player is, squared (Infinity: not there). */
export function keeps(world, e, d2) {
  if (e.grip === world.player) {
    if (d2 < G.letGo ** 2) {
      e.target = null;
      e.tk = 'player';
      return true;
    }
  } else if (e.grip === e.target && world.time - e.gripAt < G.idle && !(e.grip.seals && world.holes)) {
    if (!pulled(world, e, d2)) return true;
    e.grip = world.player;
    e.target = null;
    e.tk = 'player';
    return true;
  }
  if (e.grip === e.target) e.target = null; // it looks around anew
  e.grip = null;
  return false;
}
