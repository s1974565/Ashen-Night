// What wears the outer wall of Reedwater down on its first night (RAMPART.wear): nothing falls there by the clock. The colossi burn into it (cutters.js), chargers run into it, bombers go off at
// its foot, whoever is held up by it gnaws at it, the harder the more of them press from behind, and the player's own strikes hit it like everything of ours. Every harm falls on the third of a piece it was done to (obstacle.scars), so that
// one sees where it is about to give way (render/props/wallscars.js); a piece whose hull is gone falls (rampart.js).
// piece.harm: {cause: how much of its hull it took}, obstacle.off: how many parts each of its thirds has shed.
// Events: plateFalls {id (of the obstacle), third, part, x, y (at its foot), aim}, wallRam {x, y} (a charger runs into it), chargersRam {x, y} (the first), wallWorn {x, y} (the first piece is down
// to `cracks` of its hull).
import { ENEMIES, RAMPART as R } from '../../config/index.js';
import { NORTH, angleDiff } from '../../core/math.js';
import { hitObstacle } from '../combat.js';
import { latchWall } from '../grip.js';
import { held, isNear, wayThrough } from './holdout.js';

const { r: RADIUS, thick, foot, each, reach } = R.outer, FACE = RADIUS + thick + foot, W = R.wear;
const LEAST2 = (RADIUS - R.ram.from) ** 2, MOST2 = (RADIUS + R.ram.from) ** 2; // so near a charger runs at it; nobody farther off matters here
const crowd = new Float32Array((2 * reach + 1) * 3); // who gnaws at each third of each piece or presses on those who do, by weight
const PRESS = Math.max(W.near, W.press);

/** Takes `share` of the hull of a piece at (x, y). */
export function wearWall(world, p, share, x, y, cause) {
  if (p.wall.dead) return;
  p.harm[cause] = (p.harm[cause] ?? 0) + share;
  hitObstacle(world, p.wall, share * p.wall.maxHp, cause, x, y, 'raw');
}

/** Another part of a third comes off each time its harm passes one of `sheds`. */
function shed(world, { wall, x, y, aim }) {
  if (wall.dead) return;
  const { off } = wall;
  wall.scars.forEach((harm, i) => {
    if (!(harm >= W.sheds[off[i]])) return;
    const along = ((i + 0.5) / wall.scars.length - 0.5) * 2 * wall.hw, out = thick + foot;
    world.events.emit('plateFalls', { id: wall.id, third: i, part: off[i]++, x: x + Math.cos(wall.rot) * along + Math.cos(aim) * out, y: y + Math.sin(wall.rot) * along + Math.sin(aim) * out, aim });
  });
}

/** Once in the night, as the first piece is about to go; once the night is won nobody pushes any more. */
function tellOfCracks(world, r) {
  if (r.said.has('cracks') || r.broken || world.after) return;
  const p = r.pieces.find((q) => q.wall.hp < q.wall.maxHp * W.cracks);
  if (!p) return;
  r.said.add('cracks');
  world.events.emit('wallWorn', { x: p.x, y: p.y });
}

/** The large ones go for the nearest hole. */
function leadThrough(world, r, ring) {
  const holes = r.pieces.filter((p) => p.wall.dead).map((p) => p.aim);
  for (const e of world.bigEnemies) {
    const { strides, radius } = ENEMIES[e.type];
    if (strides && !e.dead) e.through = wayThrough(e, ring, FACE + radius, holes);
  }
}

/** Nobody is squeezed through what still stands (holdout.js), chargers run straight at it, and all who lean on it do something to it. */
export function siegeWall(world, r, dt) {
  const ring = { x: R.middle[0] * world.arena.w, y: R.middle[1] * world.arena.h, r: RADIUS }, at = (k) => r.pieces[k + reach];
  crowd.fill(0);
  leadThrough(world, r, ring);
  for (const e of world.enemies) {
    const { x, y } = e, dx = x - ring.x, dy = y - ring.y, d2 = dx * dx + dy * dy;
    if (d2 < LEAST2 || d2 > MOST2) continue;
    const { flying, radius, dashSpeed, mass, fuseRange } = ENEMIES[e.type];
    if (flying) continue;
    const d = Math.hypot(dx, dy), face = FACE + radius, near = isNear(d, RADIUS, face + W.near), presses = d > RADIUS && d < face + PRESS;
    if (!near && !presses && !dashSpeed) {
      e.atWall = false;
      continue;
    }
    const along = angleDiff(NORTH, Math.atan2(dy, dx)) / each, k = Math.round(along), p = at(k), hole = p?.wall.dead;
    if (dashSpeed) e.batters = e.afield && !hole ? [-dx / d, -dy / d] : null;
    if (isNear(d, RADIUS, face) && held(world, e, ring, dx, dy, d, face, hole) && e.state === 'dash') ram(world, r, p, e, dx / d, dy / d, x, y);
    e.atWall = near && !!p && !hole && !!e.afield && d < face + W.near;
    if (e.atWall && !fuseRange && world.time - e.gripAt > 1) latchWall(world, e, p.wall);
    if (presses && p && !hole && !fuseRange) crowd[(k + reach) * 3 + Math.min(2, Math.floor((along - k + 0.5) * 3))] += Math.min(W.most, mass);
    else if (e.atWall && fuseRange && e.state === 'fuse' && e.st <= dt) wearWall(world, p, W.burst, e.x, e.y, 'burst');
  }
  for (let i = 0; i < crowd.length; i++) {
    const k = Math.floor(i / 3) - reach, a = NORTH + (k + (i % 3 - 1) / 3) * each;
    if (crowd[i]) wearWall(world, at(k), crowd[i] * (1 + crowd[i] / W.pack) * W.teeth * dt, ring.x + Math.cos(a) * FACE, ring.y + Math.sin(a) * FACE, 'teeth');
  }
  for (const p of r.pieces) shed(world, p);
  tellOfCracks(world, r);
}

/** A charger runs into the wall at (x, y): it is stunned as at any other (e.blocked) and thrown back, and the whole stretch booms. */
function ram(world, r, p, e, ux, uy, x, y) {
  e.blocked = true;
  e.kx += ux * R.ram.back;
  e.ky += uy * R.ram.back;
  if (p) wearWall(world, p, W.ram, x, y, 'ram');
  world.events.emit('wallRam', { x, y });
  if (r.said.has('ram')) return;
  r.said.add('ram');
  world.events.emit('chargersRam', { x, y });
}
