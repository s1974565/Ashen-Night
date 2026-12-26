// Helpers shared by the parts of the HUD: distances, bearings and enemy sizes.
import { ENEMIES, HUD } from '../../config/index.js';
import { angleDiff, angleTo, clamp } from '../../core/math.js';

export const RAD2DEG = 180 / Math.PI;
/** Metres as shown: far ones in steps, so that the number stays readable while walking. */
export function metres(d) {
  const m = d / HUD.unitsPerMetre, { from, step } = HUD.coarse;
  return m < from ? Math.round(m) : Math.round(m / step) * step;
}

/** What is left of a whole in percent, as shown: 0 only when nothing is left. */
export const percentLeft = (part, whole = 1) => clamp(Math.ceil((part / whole) * 100), 0, 100);
/** The same of a hull or a building. */
export const healthLeft = ({ hp, maxHp }) => percentLeft(hp, maxHp);

/** A night of the story, not one of the modes beside it. */
export const isStoryNight = (w) => Number.isInteger(w.missionId);

/** Angle of (x, y) seen from (px, py), relative to yaw: 0 ahead, + to the right. */
export const relAngle = (yaw, px, py, x, y) => angleDiff(yaw, angleTo(px, py, x, y));

/** Korean direction for a relAngle. */
function dirWord(a) {
  const d = Math.abs(a) * RAD2DEG, side = a > 0 ? '오른쪽' : '왼쪽';
  return d < 40 ? '정면' : d < 110 ? side : d < 155 ? `${side} 뒤편` : '뒤쪽';
}

/** Korean direction of (x, y) for a player looking along p.aim. */
export const dirTo = (p, x, y) => dirWord(relAngle(p.aim, p.x, p.y, x, y));

const POINTS = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];

/** Korean compass point of a sim angle (-90°, toward -y, is north). */
export const compassWord = (a) => POINTS[((Math.round((a + Math.PI / 2) / (Math.PI / 4)) % 8) + 8) % 8];

export const enemyRadius = (e) => ENEMIES[e.type]?.radius ?? 12;
/** Height of the marker over an enemy: just above its body. */
export const enemyTop = (e) => (ENEMIES[e.type]?.height ?? enemyRadius(e) * 2) * 1.05;

/** Lies flat in the ground: no dot among the machines and no threat until somebody comes near (targets.js shows the nearest). */
export const isBuried = (e) => !!ENEMIES[e.type].flat;

/** Where the assault under way climbs out: at every one of world.heads, or at the middle of its line. */
export const assaultSpots = (w) => w.heads ?? [[w.assault.x, w.assault.y]];

/** The boss while it stands, or null. */
export const liveBoss = (w) => (w.boss && !w.boss.dead ? w.boss : null);
export const bossName = (w) => ENEMIES[w.boss?.type]?.name || '거상';
