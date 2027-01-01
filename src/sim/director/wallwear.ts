import type { Enemy, World } from '../types.ts';
import type { Circle } from '../terrain.ts';
import type { Piece, Rampart } from './types.ts';
// What wears the outer wall of Reedwater down on its first night (RAMPART.wear): nothing falls there by the clock. The colossi burn into it (cutters.ts), chargers run into it, bombers go off at
// its foot, whoever is held up by it gnaws at it, the harder the more of them press from behind, and the player's own strikes hit it like everything of ours. Every harm falls on the third of a piece it was done to (obstacle.scars), so that
// one sees where it is about to give way (render/props/wallscars.ts); a piece whose hull is gone falls (rampart.ts).
// piece.harm: {cause: how much of its hull it took}, obstacle.off: how many parts each of its thirds has shed.
// Events: plateFalls {id (of the obstacle), third, part, x, y (at its foot), aim}, wallRam {x, y} (a charger runs into it), chargersRam {x, y} (the first), wallWorn {x, y} (the first piece is down
// to `cracks` of its hull).
import { ENEMIES, RAMPART } from '../../config/index.ts';
import { NORTH, angleDiff } from '../../core/math.ts';
import { hitObstacle } from '../combat.ts';
import { latchWall } from '../grip.ts';
import { held, isNear, wayThrough } from './holdout.ts';

const { r: RADIUS, thick, foot, each, reach } = RAMPART.outer, FACE = RADIUS + thick + foot, WEAR = RAMPART.wear;
const LEAST2 = (RADIUS - RAMPART.ram.from) ** 2, MOST2 = (RADIUS + RAMPART.ram.from) ** 2; // so near a charger runs at it; nobody farther off matters here
const crowd = new Float32Array((2 * reach + 1) * 3); // who gnaws at each third of each piece or presses on those who do, by weight
const PRESS = Math.max(WEAR.near, WEAR.press);

/** Takes `share` of the hull of a piece at (x, y). */
export function wearWall(world: World, piece: Piece, share: number, positionX: number, positionY: number, cause: string) {
  if (piece.wall.dead) return;
  share *= world.diff.enemyDmg.allies;
  piece.harm[cause] = (piece.harm[cause] ?? 0) + share;
  hitObstacle(world, piece.wall, share * piece.wall.maxHp, cause, positionX, positionY, 'raw');
}

/** Another part of a third comes off each time its harm passes one of `sheds`. */
function shed(world: World, { wall, x: positionX, y: positionY, aim }: Piece) {
  if (wall.dead) return;
  const { off } = wall;
  wall.scars!.forEach((harm, index) => {
    if (!(harm >= WEAR.sheds[off![index]])) return;
    const along = ((index + 0.5) / wall.scars!.length - 0.5) * 2 * wall.hw!, out = thick + foot;
    world.events.emit(
      'plateFalls',
      { id: wall.id, third: index, part: off![index]++, x: positionX + Math.cos(wall.rot) * along + Math.cos(aim) * out, y: positionY + Math.sin(wall.rot) * along + Math.sin(aim) * out, aim }
    );
  });
}

/** Once in the night, as the first piece is about to go; once the night is won nobody pushes any more. */
function tellOfCracks(world: World, rampart: Rampart) {
  if (rampart.said.has('cracks') || rampart.broken || world.after) return;
  const piece = rampart.pieces.find((piece) => piece.wall.hp < piece.wall.maxHp * WEAR.cracks);
  if (!piece) return;
  rampart.said.add('cracks');
  world.events.emit('wallWorn', { x: piece.x, y: piece.y });
}

/** The large ones go for the nearest hole. */
function leadThrough(world: World, rampart: Rampart, ring: Circle) {
  let holes: number[] | undefined;
  for (const enemy of world.bigEnemies) {
    const { strides, radius } = ENEMIES[enemy.type];
    if (!strides || enemy.dead) continue;
    if (!holes) {
      holes = [];
      for (const piece of rampart.pieces) if (piece.wall.dead) holes.push(piece.aim);
    }
    enemy.through = wayThrough(enemy, ring, FACE + radius, holes);
  }
}

/** Nobody is squeezed through what still stands (holdout.ts), chargers run straight at it, and all who lean on it do something to it. */
export function siegeWall(world: World, rampart: Rampart, deltaTime: number) {
  const ring = { x: RAMPART.middle[0] * world.arena.w, y: RAMPART.middle[1] * world.arena.h, r: RADIUS }, at = (slot: number) => rampart.pieces[slot + reach];
  crowd.fill(0);
  leadThrough(world, rampart, ring);
  for (const enemy of world.enemies) {
    const { x: positionX, y: positionY } = enemy, dx = positionX - ring.x, dy = positionY - ring.y, d2 = dx * dx + dy * dy;
    if (d2 < LEAST2 || d2 > MOST2) continue;
    const { flying, radius, dashSpeed, mass, fuseRange } = ENEMIES[enemy.type];
    if (flying) continue;
    const distance = Math.hypot(dx, dy), face = FACE + radius, near = isNear(distance, RADIUS, face + WEAR.near), presses = distance > RADIUS && distance < face + PRESS;
    if (!near && !presses && !dashSpeed) {
      enemy.atWall = false;
      continue;
    }
    const along = angleDiff(NORTH, Math.atan2(dy, dx)) / each, slot = Math.round(along), piece = at(slot), hole = piece?.wall.dead;
    if (dashSpeed) enemy.batters = enemy.afield && !hole ? [-dx / distance, -dy / distance] : null;
    if (isNear(distance, RADIUS, face) && held(world, enemy, ring, dx, dy, distance, face, !!hole) && enemy.state === 'dash') ram(
      world, rampart, piece, enemy, dx / distance, dy / distance, positionX, positionY
    );
    enemy.atWall = near && !!piece && !hole && !!enemy.afield && distance < face + WEAR.near;
    if (enemy.atWall && !fuseRange && world.time - enemy.gripAt > 1) latchWall(world, enemy, piece.wall);
    if (presses && piece && !hole && !fuseRange) crowd[(slot + reach) * 3 + Math.min(2, Math.floor((along - slot + 0.5) * 3))] += Math.min(WEAR.most, mass);
    else if (enemy.atWall && fuseRange && enemy.state === 'fuse' && enemy.st <= deltaTime) wearWall(world, piece, WEAR.burst, enemy.x, enemy.y, 'burst');
  }
  for (let index = 0; index < crowd.length; index++) {
    if (!crowd[index]) continue;
    const slot = Math.floor(index / 3) - reach, angle = NORTH + (slot + (index % 3 - 1) / 3) * each;
    wearWall(world, at(slot), crowd[index] * (1 + crowd[index] / WEAR.pack) * WEAR.teeth * deltaTime, ring.x + Math.cos(angle) * FACE, ring.y + Math.sin(angle) * FACE, 'teeth');
  }
  for (const piece of rampart.pieces) shed(world, piece);
  tellOfCracks(world, rampart);
}

/** A charger runs into the wall at (x, y): it is stunned as at any other (e.blocked) and thrown back, and the whole stretch booms. */
function ram(world: World, rampart: Rampart, piece: Piece, enemy: Enemy, ux: number, uy: number, positionX: number, positionY: number) {
  enemy.blocked = true;
  enemy.kx += ux * RAMPART.ram.back;
  enemy.ky += uy * RAMPART.ram.back;
  if (piece) wearWall(world, piece, WEAR.ram, positionX, positionY, 'ram');
  world.events.emit('wallRam', { x: positionX, y: positionY });
  if (rampart.said.has('ram')) return;
  rampart.said.add('ram');
  world.events.emit('chargersRam', { x: positionX, y: positionY });
}
