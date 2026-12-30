// Helpers shared by the parts of the HUD: distances, bearings and enemy sizes.
import { ENEMIES, HUD } from '../../config/index.ts';
import { angleDiff, angleTo, clamp } from '../../core/math.ts';
import { hullOf } from '../../sim/combat.ts';
import { T } from '../../text/index.ts';
import type { World, Enemy, Player, Sentry } from '../../sim/types.ts';

interface Hull { hp: number; maxHp: number }

export const RAD2DEG = 180 / Math.PI;
/** Seconds left, as shown. */
export const seconds = (duration: number) => T.hud.seconds(Math.max(0, Math.ceil(duration)));
/** Metres as shown: far ones in steps, so that the number stays readable while walking. */
export function metres(distance: number) {
  const metresAway = distance / HUD.unitsPerMetre, { from, step } = HUD.coarse;
  return metresAway < from ? Math.round(metresAway) : Math.round(metresAway / step) * step;
}

/** What is left of a whole in percent, as shown: 0 only when nothing is left. */
export const percentLeft = (part: number, whole = 1) => clamp(Math.ceil((part / whole) * 100), 0, 100);
/** The same of a hull or a building. */
export const healthLeft = ({ hp, maxHp }: Hull) => percentLeft(hp, maxHp);
/** What a turret of the player's side still has: its ammunition, or its armour where it never runs dry. */
export const turretLeft = (sentry: Sentry) => (Number.isFinite(sentry.maxAmmo) ? T.hud.support.ammo(percentLeft(sentry.ammo, sentry.maxAmmo)) : T.hud.support.hull(healthLeft(hullOf(sentry))));
/** How bad it is for a hull or a building: how many of the shares `warnAt` it is down to, 0 fine. */
export const stageOf = ({ hp, maxHp }: Hull, warnAt: readonly number[]) => warnAt.filter((share) => hp / maxHp <= share).length;

/** A night of the story, not one of the modes beside it. */
export const isStoryNight = (world: World) => Number.isInteger(world.missionId);
/** Are the parts found here kept? Only in the story itself, not in a night played again. */
export const keepsParts = (world: World) => isStoryNight(world) && !world.replay;

/** Angle of (x, y) seen from (px, py), relative to yaw: 0 ahead, + to the right. */
export const relAngle = (yaw: number, px: number, py: number, pointX: number, pointY: number) => angleDiff(yaw, angleTo(px, py, pointX, pointY));

/** The word for a relAngle. */
function dirWord(angle: number) {
  const distance = Math.abs(angle) * RAD2DEG, { dir } = T.hud;
  if (distance < 40) return dir.ahead;
  if (distance < 110) return angle > 0 ? dir.right : dir.left;
  return distance >= 155 ? dir.behind : angle > 0 ? dir.behindRight : dir.behindLeft;
}

/** The word for the direction of (x, y) for a player looking along p.aim. */
export const dirTo = (player: Player, pointX: number, pointY: number) => dirWord(relAngle(player.aim, player.x, player.y, pointX, pointY));

/** The compass point of a sim angle (-90°, toward -y, is north). */
export const compassWord = (angle: number) => T.hud.points[((Math.round((angle + Math.PI / 2) / (Math.PI / 4)) % 8) + 8) % 8];

export const enemyRadius = (enemy: Pick<Enemy, 'type'>) => ENEMIES[enemy.type]?.radius ?? 12;
/** Height of the marker over an enemy: just above its body. */
export const enemyTop = (enemy: Pick<Enemy, 'type'>) => (ENEMIES[enemy.type]?.height ?? enemyRadius(enemy) * 2) * 1.05;

/** Lies flat in the ground: no dot among the machines and no threat until somebody comes near (targets.ts shows the nearest). */
export const isBuried = (enemy: Pick<Enemy, 'type'>) => !!ENEMIES[enemy.type].flat;

/** Where the assault under way climbs out: at the places of a horde, at every one of world.heads, or at the middle of its line. */
export const assaultSpots = (assault: NonNullable<World['assault']>, heads: World['heads']) => assault.sites ?? heads ?? [[assault.x, assault.y]];
