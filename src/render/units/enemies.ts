// Poses of the swarm.
import type { Enemy } from '../../sim/types.ts';
import type { Pose } from './pose.ts';
import type { Track } from './track.ts';
import type { GameMap } from '../../sim/terrain.ts';
import type { HeightAt } from '../types.ts';
import { noteMaw } from './maw.ts';
import { ENEMIES, VISUALS } from '../../config/index.ts';
import { approach, lerp } from '../../core/math.ts';
import { languageOf, risen, stampOf, stepStance } from '../../sim/enemies.ts';
import { heightAt } from '../../sim/terrain.ts';
import { ACT, hitFlash } from './pose.ts';

const ANIM = VISUALS.enemyAnim, { bare: BARE } = VISUALS.material;

/**
 * Writes an enemy's pose: how it holds itself (sim/enemies/stance.ts: its own stance, or for one of the many small ones that in its track), and over that what only shows: hit flash, stun, glow, thinned armour, trembling, how far a sound has it.
 */
export function poseEnemy(pose: Pose, enemy: Enemy, track: Track, map: GameMap, groundAt: HeightAt, dt: number, time: number) {
  const def = ENEMIES[enemy.type], vis = VISUALS.enemies[enemy.type], poise = vis.poise ?? 1, stunned = enemy.stun > 0;
  const animation: ReturnType<typeof languageOf> & { fold?: number; shake?: number } = languageOf(enemy);
  const stance = enemy.stance ?? track.stance;
  if (!enemy.stance) stepStance(stance, enemy, map, dt, time, track.batch.height);
  track.phase = stance.phase;
  const out = enemy.abroad ? groundAt(enemy.x, enemy.y) - heightAt(map, enemy.x, enemy.y) : 0; // beyond the ground of the map it stands on the land as it is drawn there
  pose.x = stance.x; pose.y = stance.y + out - stance.under; pose.z = stance.z;
  pose.yaw = stance.yaw; pose.pitch = stance.pitch; pose.roll = stance.roll;
  pose.sx = stance.sx; pose.sy = stance.sy; pose.sz = stance.sx;
  pose.amp = stance.amp; pose.phase = stance.phase;
  pose.atk = ACT[stance.act as keyof typeof ACT] + stance.atk - stance.sag;
  pose.open = stance.open;
  pose.flash = hitFlash(enemy, track, dt, def.radius);
  pose.stun = stunned ? 1 : 0;
  pose.bare = Math.min(1, enemy.bare / BARE.fade);
  pose.glow = vis.glow * (stance.glow ?? (animation.glow ?? 1) * (stunned ? ANIM.stunGlow : 1));
  if (vis.blink) pose.glow *= 1 - vis.blink.dim * (0.5 + 0.5 * Math.sin(time * vis.blink.rate + (enemy.id || 0)));
  pose.glow *= lerp(ANIM.rise.dark, 1, risen(enemy));
  pose.fold = animation.fold || 0;
  if (enemy.slabs) track.char += (vis.scorched![enemy.slabs - 1] - track.char) * (vis.settle ? approach(vis.settle, dt) : 1); // its hull blackens and its fires sink with every slab it loses
  pose.char = track.char;

  const stamp = stampOf(enemy), rears = stamp && stance.stateT < stamp.windup;
  const shake = rears ? 0 : (animation.shake || 0) * ANIM.shake * stance.sx * poise, id = enemy.id || 0;
  pose.x += Math.sin(time * ANIM.shakeRate + id) * shake;
  pose.z += Math.cos(time * ANIM.shakeRate * 1.3 + id) * shake;
  pose.rapt = enemy.rapt || 0;
  if (vis.maw) noteMaw(enemy, pose, vis.maw, stance.act === 'attack' ? stance.atk : 0);
}
