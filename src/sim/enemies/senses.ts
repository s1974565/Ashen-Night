import type { EnemyDef, Target, TargetKind, Enemy, World } from '../types.ts';
import type { Obstacle } from '../terrain.ts';
// What a machine goes after and the way it wants to go. Behaviours read the sensed target (`seen`) and write the wanted
// heading (`steer`); both are scratch, refilled for each machine (no allocation in the hot loop).
import { ENEMIES, ENEMY_AI as AI } from '../../config/index.ts';
import { clamp, dist2, norm } from '../../core/math.ts';
import { nearestOn } from '../../core/world/gate.ts';
import { nearestOfOurs } from '../quarry.ts';
import { keeps } from '../grip.ts';
import { luredBy, wayTo } from '../lure.ts';
import { hasRounds } from '../sentries.ts';
import { radiusOf, roll } from './body.ts';

// the target: what, its nearest point, which kind, distance, direction, radius, how high over the ground it is aimed at (marks.ts), can it be hit
export const seen = { t: null as Target | null, x: 0, y: 0, kind: 'player' as TargetKind, d: 0, ux: 1, uy: 0, r: 0, up: 0, ok: true };
export const steer = { x: 0, y: 0, speed: 0 }; // wanted heading and speed multiplier (of def.speed)

function gone(target: Target) {
  if ('empty' in target && !hasRounds(target)) return true;
  return target.dead || target.hp! <= 0 || (target.wall && (target.o!.dead || (target.o as Obstacle & { open?: boolean }).open || target.o!.hp <= 0)) || (target.kind === 'truck' && target.state !== 'driving') || (target.kind === 'train' && target.state !== 'stand');
}

function goFor(enemy: Enemy, target: Target | null, kind: TargetKind) {
  enemy.target = target;
  enemy.tk = kind;
}

export function pickTarget(world: World, enemy: Enemy, def: EnemyDef) {
  const player = world.player, d2 = player.mode === 'dropping' ? Infinity : dist2(player.x, player.y, enemy.x, enemy.y);
  if (enemy.target && gone(enemy.target)) enemy.target = enemy.grip = null;
  if (enemy.grip && keeps(world, enemy, d2)) return void (enemy.retarget = roll(world, AI.grip.look));
  enemy.retarget = roll(world, AI.retarget);
  const angry = world.time < enemy.grudge;
  enemy.sees = player.mode !== 'dropping' && (angry || !def.sight || Math.sqrt(d2) < def.sight * (enemy.sees ? AI.sightKeep : 1));
  if (enemy.sees && (angry || def.sight)) return goFor(enemy, null, 'player');
  if (def.boss) {
    // Beyond sight a giant keeps its mark unless a much nearer one appears. People are never held.
    const current = enemy.tk === 'resident' || enemy.tk === 'person' ? null : enemy.target;
    const at = current && nearestOn(current, enemy.x, enemy.y);
    const within = at ? Math.hypot(at.x - enemy.x, at.y - enemy.y) * AI.bossTarget.swap : Infinity;
    const { t, kind } = nearestOfOurs(world, enemy, Infinity, within);
    if (t || !current) goFor(enemy, t, kind);
    return;
  }
  const lure = enemy.lure && luredBy(enemy, Math.sqrt(d2));
  if (lure) return goFor(enemy, lure.t, lure.kind as TargetKind);
  const remaining = enemy.retaliationUntil - world.time;
  if (remaining > 0) enemy.retarget = Math.min(enemy.retarget, remaining);
  const { t, kind } = nearestOfOurs(world, enemy, d2);
  goFor(enemy, t, kind);
}

export function sense(world: World, enemy: Enemy) {
  if (enemy.target ? gone(enemy.target) : enemy.sees && world.player.mode === 'dropping') {
    const def = ENEMIES[enemy.type];
    if (!def.boss && !def.static) {
      enemy.grip = null;
      pickTarget(world, enemy, def);
    } else if (enemy.target) {
      enemy.target = enemy.grip = null;
      enemy.tk = 'player';
      enemy.retarget = 0;
    }
  }
  const target = enemy.target || world.player;
  ({ x: seen.x, y: seen.y } = nearestOn(target, enemy.x, enemy.y));
  const dx = seen.x - enemy.x, dy = seen.y - enemy.y;
  const distance = Math.hypot(dx, dy);
  seen.t = target;
  seen.kind = enemy.tk;
  seen.r = radiusOf(target);
  seen.up = 0;
  seen.d = distance;
  seen.ux = distance > 1e-6 ? dx / distance : 1;
  seen.uy = distance > 1e-6 ? dy / distance : 0;
  seen.ok = enemy.target !== null ? !enemy.target.wall : world.player.mode !== 'dropping';
}

/** Head for the target: ground units follow a flow field around buildings, the one toward the player or the one toward the rest of the player's side. */
export function seek(world: World, enemy: Enemy, def: EnemyDef) {
  steer.x = seen.ux;
  steer.y = seen.uy;
  if (!def.flying && !def.strides && !enemy.scales && seen.kind !== 'person' && seen.kind !== 'wall' && (seen.kind === 'player' || seen.d > seen.r + AI.straight)) {
    const [dx, dy] = seen.kind === 'player' ? world.nav.dir(enemy.x, enemy.y) : wayTo(enemy) ?? world.nav.toOurs(enemy.x, enemy.y);
    if (dx || dy) { steer.x = dx; steer.y = dy; }
  }
  if (enemy.flank) arc(enemy);
}

/** Flankers swing wide: the heading turns toward their side, less and less as they close in. */
function arc(enemy: Enemy) {
  const FLANK = AI.flank;
  const angle = enemy.flank * FLANK.angle * clamp((seen.d - FLANK.close) / (FLANK.far - FLANK.close), 0, 1);
  if (!angle) return;
  const cosine = Math.cos(angle), sine = Math.sin(angle), worldX = steer.x;
  steer.x = worldX * cosine - steer.y * sine;
  steer.y = worldX * sine + steer.y * cosine;
}

/** Mix the heading with the perpendicular (orbiting or weaving); keeps it unit length. */
export function sidestep(enemy: Enemy, amount: number) {
  const px = -steer.y * enemy.orbit, py = steer.x * enemy.orbit;
  const [worldX, worldY] = norm(steer.x + px * amount, steer.y + py * amount);
  steer.x = worldX;
  steer.y = worldY;
}

/** In step with its pack while the target is far (AI.march); true while it is. */
export function march(world: World, enemy: Enemy, def: EnemyDef) {
  if (!enemy.march || seen.d <= AI.march.close) return (enemy.march = false);
  seek(world, enemy, def);
  return true;
}

export function inReach(def: EnemyDef) {
  return seen.d < seen.r + def.radius + AI.contactReach;
}
