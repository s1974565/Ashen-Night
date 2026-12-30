// Helpers shared by the parts of the HUD: distances, bearings and enemy sizes.
import { ENEMIES, HUD } from '../../config/index.js';
import { angleDiff, angleTo, clamp } from '../../core/math.js';
import { hullOf } from '../../sim/combat.js';
import { T } from '../../text/index.js';

export const RAD2DEG = 180 / Math.PI;
/** Seconds left, as shown. */
export const seconds = (t) => T.hud.seconds(Math.max(0, Math.ceil(t)));
/** Metres as shown: far ones in steps, so that the number stays readable while walking. */
export function metres(d) {
  const m = d / HUD.unitsPerMetre, { from, step } = HUD.coarse;
  return m < from ? Math.round(m) : Math.round(m / step) * step;
}

/** What is left of a whole in percent, as shown: 0 only when nothing is left. */
export const percentLeft = (part, whole = 1) => clamp(Math.ceil((part / whole) * 100), 0, 100);
/** The same of a hull or a building. */
export const healthLeft = ({ hp, maxHp }) => percentLeft(hp, maxHp);
/** What a turret of the player's side still has: its ammunition, or its armour where it never runs dry. */
export const turretLeft = (s) => (Number.isFinite(s.maxAmmo) ? T.hud.support.ammo(percentLeft(s.ammo, s.maxAmmo)) : T.hud.support.hull(healthLeft(hullOf(s))));
/** How bad it is for a hull or a building: how many of the shares `warnAt` it is down to, 0 fine. */
export const stageOf = ({ hp, maxHp }, warnAt) => warnAt.filter((share) => hp / maxHp <= share).length;

/** A night of the story, not one of the modes beside it. */
export const isStoryNight = (w) => Number.isInteger(w.missionId);
/** Are the parts found here kept? Only in the story itself, not in a night played again. */
export const keepsParts = (w) => isStoryNight(w) && !w.replay;

/** Angle of (x, y) seen from (px, py), relative to yaw: 0 ahead, + to the right. */
export const relAngle = (yaw, px, py, x, y) => angleDiff(yaw, angleTo(px, py, x, y));

/** The word for a relAngle. */
function dirWord(a) {
  const d = Math.abs(a) * RAD2DEG, { dir } = T.hud;
  if (d < 40) return dir.ahead;
  if (d < 110) return a > 0 ? dir.right : dir.left;
  return d >= 155 ? dir.behind : a > 0 ? dir.behindRight : dir.behindLeft;
}

/** The word for the direction of (x, y) for a player looking along p.aim. */
export const dirTo = (p, x, y) => dirWord(relAngle(p.aim, p.x, p.y, x, y));

/** The compass point of a sim angle (-90°, toward -y, is north). */
export const compassWord = (a) => T.hud.points[((Math.round((a + Math.PI / 2) / (Math.PI / 4)) % 8) + 8) % 8];

export const enemyRadius = (e) => ENEMIES[e.type]?.radius ?? 12;
/** Height of the marker over an enemy: just above its body. */
export const enemyTop = (e) => (ENEMIES[e.type]?.height ?? enemyRadius(e) * 2) * 1.05;

/** Lies flat in the ground: no dot among the machines and no threat until somebody comes near (targets.js shows the nearest). */
export const isBuried = (e) => !!ENEMIES[e.type].flat;

/** Where the assault under way climbs out: at the places of a horde, at every one of world.heads, or at the middle of its line. */
export const assaultSpots = (w) => w.assault.sites ?? w.heads ?? [[w.assault.x, w.assault.y]];
