import type { EnemyDef, Enemy, World } from '../types.ts';
import type { Structure } from '../director.ts';
import type { Point } from '../../core/math.ts';
// What a giant of the swarm goes for, and where it stands to strike at it. It goes for one of two: the player, once they are near or have hurt it, or a gate of the line that is held (world.defence; without one, whoever senses.ts
// picks). It walks there on ground it can walk on (nav/wide.ts), stops, turns and strikes. Before a gate the first of them has the place at the gate itself and the others stand in rows behind it; one that walks up behind
// another waits. Where it gets no farther (a wall, a dome, another one) it stands and strikes from there, and thinks again.
// def.siege: {ahead: how far in front of the gate it stands, along: where beside its middle, near: within so much of that place, aim: rad off facing it}. hold: so near to whom it goes for it stops.
// On e: after ('player' | 'gate' | null: whom it goes for) until it thinks again (minds), row (its place in the rows), headway {x, y, t}, rests (it stands until then), leant (when something last held it).
import { ENEMIES, ENEMY_AI as AI } from '../../config/index.ts';
import { alongGate, behindGate, besideGate } from '../../core/world/gate.ts';
import { angleDiff, clamp, dist } from '../../core/math.ts';
import { radiusOf } from './body.ts';
import { lookAt } from './marks.ts';
import { seen, steer } from './senses.ts';

const STANDS = AI.stands;

/** The gate (or, at the end, the core) of the held line that is nearest to it, or null. */
function wantedSite(world: World, enemy: Enemy) {
  const defence = world.defence;
  if (!defence) return null;
  const up = defence.stands[defence.index].sites.filter((structure) => structure.hp > 0);
  return up.length ? up.reduce((structure, otherStructure) => (Math.abs(otherStructure.x - enemy.x) < Math.abs(structure.x - enemy.x) ? otherStructure : structure)) : null;
}

/** Whom it goes for, for `minds` s at least: the player where there is no gate, else once they are near, or within `far` and have just hurt it. */
function choose(world: World, enemy: Enemy, gate: Structure | null) {
  if (enemy.after === 'gate' && !gate) enemy.minds = 0;
  if (world.time < enemy.minds) return;
  const { player, time } = world, distance = dist(player.x, player.y, enemy.x, enemy.y), hurt = time - enemy.foughtAt < STANDS.grudge && distance < STANDS.far;
  const after = gate ? (player.mode !== 'dropping' && (distance < STANDS.near || hurt) ? 'player' : 'gate') : null;
  if (after !== enemy.after) enemy.row = null;
  enemy.after = after;
  enemy.minds = time + STANDS.minds;
}

/** Those who stand before that gate, or are on their way there. */
const besiegers = (world: World, gate: Structure) => world.bigEnemies.filter((other) => !other.dead && !other.abroad && ENEMIES[other.type].strides && other.site === gate);

/** Its place in the rows before the gate: the first that nobody has. A giant that is larger than it takes that at the gate from it. */
function takePlace(world: World, enemy: Enemy, gate: Structure) {
  if (enemy.site !== gate) enemy.row = null;
  enemy.site = gate;
  const others = besiegers(world, gate).filter((other) => other !== enemy), size = radiusOf(enemy);
  if (enemy.row !== null && !others.some((other) => other.row === enemy.row && radiusOf(other) > size)) {
    if (enemy.row === 0 || others.some((other) => other.row === 0)) return; // else the one at the gate has fallen, and the next steps up
  }
  const smaller = (other: Enemy) => radiusOf(other) < size;
  enemy.row = 0;
  while (others.some((other) => other.row === enemy.row && !smaller(other))) enemy.row++;
}

/** Where that is: [x, y]. The first at the gate, then two at a time, `apart` from each other. */
function placeOf(world: World, enemy: Enemy, gate: Structure, { ahead, along = 0 }: { ahead: number; along?: number }) {
  const { row } = enemy;
  if (!row) return besideGate(gate, clamp(along, -gate.half, gate.half), -ahead);
  const deep = Math.ceil(row / 2), side = row % 2 ? -1 : 1, back = -ahead - deep * STANDS.apart;
  return [side, -side, 0].map((factor) => besideGate(gate, (factor * STANDS.apart) / 2, back)).find(([worldX, worldY]) => world.nav.wide.open(worldX, worldY)) ?? besideGate(gate, 0, back);
}

/** Another one is so near on the way it is about to go that it has to wait. Of two that are in each other's way the one that came first goes. */
function isBehind(world: World, enemy: Enemy, ux: number, uy: number) {
  for (const other of world.bigEnemies) {
    if (other === enemy || other.dead || other.abroad || other.prowl || !ENEMIES[other.type].strides) continue;
    const dx = other.x - enemy.x, dy = other.y - enemy.y, distance = Math.hypot(dx, dy), room = radiusOf(other) + radiusOf(enemy) + STANDS.gap;
    if (distance < room && dx * ux + dy * uy > distance * STANDS.inWay && !(other.waits === enemy && enemy.id < other.id)) return ((enemy.waits = other), true);
  }
  enemy.waits = null;
  return false;
}

/** Something has just stopped it, a wall or a dome: it strikes at that and leaves off pushing. */
export const leans = (world: World, enemy: Enemy) => world.time - enemy.leant < STANDS.leans;

/** It stands and turns to (x, y). */
function standAt(enemy: Enemy, worldX: number, worldY: number) {
  steer.x = worldX - enemy.x;
  steer.y = worldY - enemy.y;
  steer.speed = 0;
  enemy.headway = null;
}

/** It walks that way, turning first and walking then. Where that brings it nowhere it stops for a while. */
function walk(world: World, enemy: Enemy, def: EnemyDef, [ux, uy]: readonly number[], to: Point) {
  const { time } = world;
  if (leans(world, enemy) || isBehind(world, enemy, ux, uy)) return void standAt(enemy, to.x, to.y);
  steer.x = ux;
  steer.y = uy;
  const ahead = Math.cos(angleDiff(enemy.facing, Math.atan2(uy, ux)));
  steer.speed = Math.max(STANDS.turning, ahead);
  if (ahead < 0.7) return void (enemy.headway = null); // it still turns
  const from = (enemy.headway ??= { x: enemy.x, y: enemy.y, t: time });
  if (time - from.t < STANDS.patience) return;
  if (dist(enemy.x, enemy.y, from.x, from.y) < def.speed * STANDS.patience * STANDS.least) {
    enemy.rests = time + STANDS.rests;
    enemy.minds = 0;
  }
  enemy.headway = null;
}

/** What it does while it does not strike. Sets where it goes or turns (steer), what its strikes are for (seen), and e.siege once it stands at the gate and faces it. */
export function goFor(world: World, enemy: Enemy, def: EnemyDef) {
  const gate = wantedSite(world, enemy), { player, nav } = world;
  choose(world, enemy, gate);
  enemy.siege = null;
  if (enemy.after === 'player') lookAt(world, enemy, { t: player, kind: 'player' });
  else if (gate) lookAt(world, enemy, { t: gate, kind: 'site' });
  else enemy.site = null;
  const { x: worldX, y: worldY, d: distance } = seen, beyond = gate && (enemy.after === 'gate' || behindGate(gate, player.x, player.y) > -gate.radius); // whom it cannot get at but through the gate
  if (world.time < enemy.rests) return void standAt(enemy, worldX, worldY);
  if (!beyond) {
    if (enemy.site) enemy.site = enemy.row = null;
    if (distance < def.hold!) return void standAt(enemy, worldX, worldY);
    return void walk(world, enemy, def, seen.kind === 'player' ? nav.wide.toPlayer(enemy.x, enemy.y) : nav.wide.toOurs(enemy.x, enemy.y), seen);
  }
  takePlace(world, enemy, gate);
  const [px, py] = placeOf(world, enemy, gate, def.siege!), far = dist(px, py, enemy.x, enemy.y);
  if (far > def.siege!.near) return void walk(world, enemy, def, nav.wide.to({ x: px, y: py }, enemy.x, enemy.y), seen);
  if (enemy.row) return void standAt(enemy, worldX, worldY);
  const progress = clamp(alongGate(gate, enemy.x, enemy.y), -gate.half, gate.half), [gx, gy] = besideGate(gate, progress);
  standAt(enemy, gx, gy);
  if (!gate.sealed && Math.abs(angleDiff(enemy.facing, Math.atan2(gy - enemy.y, gx - enemy.x))) < def.siege!.aim) enemy.siege = gate;
}
