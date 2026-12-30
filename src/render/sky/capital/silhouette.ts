import { texture } from '../../../theme/effects.ts';
import type { Mass } from './plan.ts';
// The capital flat, for the 2D backdrop of the menu and the story scenes: the same towers as on the horizon of the nights, drawn once.
import { CAPITAL, RENDER } from '../../../config/index.ts';
import { clamp, lerp } from '../../../core/math.ts';
import { hash2 } from '../../../core/noise.ts';
import { channels } from '../../look.ts';
import { capitalPlan } from './plan.ts';

const capital = RENDER.sky.capital, sceneFlat = capital.flat;

const rgb = (color: readonly number[], angle = 1) => `rgba(${color.map(Math.round).join(',')},${angle})`;
const mix = (start: readonly number[], end: readonly number[], progress: number) => start.map((across, index) => lerp(across, end[index], progress));
const WARM = channels(capital.warm), COOL = channels(capital.cool), GLOW = channels(capital.glow.color), WALL = channels(sceneFlat.wall), AIR = channels(sceneFlat.air);

/** Half the width of a mass at height y, and its middle there. */
function sliceAt({ rings }: Mass, posY: number) {
  const index = Math.max(1, rings.findIndex((ring) => ring.y >= posY)), lo = rings[index - 1], hi = rings[index], progress = clamp((posY - lo.y) / Math.max(1, hi.y - lo.y), 0, 1);
  return [lerp(lo.x, hi.x, progress), lerp(lo.w, hi.w, progress) / 2];
}

/** A canvas with the city on it, its foot along the lower edge; `width` of it in pixels, its height is F.aspect times that. */
export function capitalPicture(width: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round(width * sceneFlat.aspect);
  const localColor = canvas.getContext('2d')!;
  const scale = width / sceneFlat.across, posX = width / 2, posY = canvas.height, { masses } = capitalPlan(sceneFlat.density);
  let scaleFactor = scale; // pixels to a metre, less for what stands farther back
  const toX = (material: number) => posX - material * scaleFactor, toY = (material: number) => posY - material * scaleFactor; // seen from the north: east is on the left
  const glow = (cx: number, cy: number, radius: number, color: readonly number[], angle: number, flat = 1) => {
    localColor.save();
    localColor.translate(cx, cy);
    localColor.scale(1, flat);
    const geometry = localColor.createRadialGradient(0, 0, 0, 0, 0, radius);
    geometry.addColorStop(0, rgb(color, angle));
    geometry.addColorStop(1, rgb(color, 0));
    localColor.fillStyle = geometry;
    localColor.fillRect(-radius, -radius, 2 * radius, 2 * radius);
    localColor.restore();
  };
  glow(posX, posY, width * 0.5, GLOW, 0.3, sceneFlat.aspect * 1.7);
  const row = Math.max(2, sceneFlat.row * scaleFactor);
  for (const middle of masses) {
    const top = middle.rings[middle.rings.length - 1], back = middle.z - capital.middle, near = clamp((sceneFlat.deep - back) / (sceneFlat.deep + CAPITAL.radius / capital.unit), 0, 1);
    if (!middle.wall && top.y < sceneFlat.least) continue;
    if (middle.wall && Math.abs(middle.x) > sceneFlat.across / 2) continue;
    scaleFactor = (scale * sceneFlat.from) / (sceneFlat.from + back);
    localColor.fillStyle = rgb(middle.arm ? mix(WALL, WARM, 0.28) : mix(AIR, WALL, near ** 0.7)); // the Lantern's arms stand in the light of its flame
    localColor.beginPath();
    middle.rings.forEach((ring) => localColor.lineTo(toX(ring.x + ring.w / 2), toY(ring.y)));
    [...middle.rings].reverse().forEach((ring) => localColor.lineTo(toX(ring.x - ring.w / 2), toY(ring.y)));
    localColor.fill();
    if (middle.wall) continue;
    const hue = mix(WARM, COOL, hash2(Math.floor(middle.seed * 1e6), 1, 71) ** 1.6), bright = (0.2 + 0.7 * hash2(Math.floor(middle.seed * 1e6), 2, 71) ** 3) * (0.25 + 0.75 * near);
    for (let py = row; py < top.y * scaleFactor; py += row) {
      if (middle.arm && py / scaleFactor > capital.arms[0]) break;
      const lit = middle.glow === 1 ? 0.95 : bright * (0.3 + hash2(Math.floor(middle.seed * 1e6), Math.floor(py / row), 72)), [mid, half] = sliceAt(middle, py / scaleFactor);
      localColor.fillStyle = rgb(middle.glow === 1 ? WARM : hue, Math.min(1, lit));
      localColor.fillRect(toX(mid + half * 0.86), posY - py, half * 1.72 * scaleFactor, middle.glow === 1 ? row + 0.5 : row * 0.45);
    }
  }
  scaleFactor = scale;
  const haze = localColor.createLinearGradient(0, toY(2600), 0, posY);
  haze.addColorStop(0, rgb(GLOW, 0));
  haze.addColorStop(1, rgb(mix(AIR, GLOW, 0.35), 0.75));
  localColor.fillStyle = haze;
  localColor.fillRect(0, toY(2600), width, 2600 * scaleFactor);
  glow(toX(0), toY(capital.flame * capital.tall), width * 0.022, [255, 226, 176], 1);
  localColor.globalCompositeOperation = 'destination-in'; // thinning out toward its ends
  const ends = localColor.createLinearGradient(0, 0, width, 0);
  for (const [at, angle] of [[0, 0], [0.2, 1], [0.8, 1], [1, 0]]) ends.addColorStop(at, `rgba(${texture.mask},${angle})`);
  localColor.fillStyle = ends;
  localColor.fillRect(0, 0, width, posY);
  return canvas;
}
