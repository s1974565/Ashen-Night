// The capital flat, for the 2D backdrop of the menu and the story scenes: the same towers as on the horizon of the nights, drawn once.
import { CAPITAL, RENDER } from '../../../config/index.js';
import { clamp, lerp } from '../../../core/math.js';
import { hash2 } from '../../../core/noise.js';
import { channels } from '../../look.js';
import { capitalPlan } from './plan.js';

const C = RENDER.sky.capital, F = C.flat;

const rgb = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const WARM = channels(C.warm), COOL = channels(C.cool), GLOW = channels(C.glow.color), WALL = channels(F.wall), AIR = channels(F.air);

/** Half the width of a mass at height y, and its middle there. */
function sliceAt({ rings }, y) {
  const i = Math.max(1, rings.findIndex((r) => r.y >= y)), lo = rings[i - 1], hi = rings[i], t = clamp((y - lo.y) / Math.max(1, hi.y - lo.y), 0, 1);
  return [lerp(lo.x, hi.x, t), lerp(lo.w, hi.w, t) / 2];
}

/** A canvas with the city on it, its foot along the lower edge; `width` of it in pixels, its height is F.aspect times that. */
export function capitalPicture(width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round(width * F.aspect);
  const c = canvas.getContext('2d');
  const scale = width / F.across, x = width / 2, y = canvas.height, { masses } = capitalPlan(F.density);
  let k = scale; // pixels to a metre, less for what stands farther back
  const X = (m) => x - m * k, Y = (m) => y - m * k; // seen from the north: east is on the left
  const glow = (cx, cy, r, color, a, flat = 1) => {
    c.save();
    c.translate(cx, cy);
    c.scale(1, flat);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, rgb(color, a));
    g.addColorStop(1, rgb(color, 0));
    c.fillStyle = g;
    c.fillRect(-r, -r, 2 * r, 2 * r);
    c.restore();
  };
  glow(x, y, width * 0.5, GLOW, 0.3, F.aspect * 1.7);
  const row = Math.max(2, F.row * k);
  for (const m of masses) {
    const top = m.rings[m.rings.length - 1], back = m.z - C.middle, near = clamp((F.deep - back) / (F.deep + CAPITAL.radius / C.unit), 0, 1);
    if (!m.wall && top.y < F.least) continue;
    if (m.wall && Math.abs(m.x) > F.across / 2) continue;
    k = (scale * F.from) / (F.from + back);
    c.fillStyle = rgb(m.arm ? mix(WALL, WARM, 0.28) : mix(AIR, WALL, near ** 0.7)); // the Lantern's arms stand in the light of its flame
    c.beginPath();
    m.rings.forEach((r) => c.lineTo(X(r.x + r.w / 2), Y(r.y)));
    [...m.rings].reverse().forEach((r) => c.lineTo(X(r.x - r.w / 2), Y(r.y)));
    c.fill();
    if (m.wall) continue;
    const hue = mix(WARM, COOL, hash2(Math.floor(m.seed * 1e6), 1, 71) ** 1.6), bright = (0.2 + 0.7 * hash2(Math.floor(m.seed * 1e6), 2, 71) ** 3) * (0.25 + 0.75 * near);
    for (let py = row; py < top.y * k; py += row) {
      if (m.arm && py / k > C.arms[0]) break;
      const lit = m.glow === 1 ? 0.95 : bright * (0.3 + hash2(Math.floor(m.seed * 1e6), Math.floor(py / row), 72)), [mid, half] = sliceAt(m, py / k);
      c.fillStyle = rgb(m.glow === 1 ? WARM : hue, Math.min(1, lit));
      c.fillRect(X(mid + half * 0.86), y - py, half * 1.72 * k, m.glow === 1 ? row + 0.5 : row * 0.45);
    }
  }
  k = scale;
  const haze = c.createLinearGradient(0, Y(2600), 0, y);
  haze.addColorStop(0, rgb(GLOW, 0));
  haze.addColorStop(1, rgb(mix(AIR, GLOW, 0.35), 0.75));
  c.fillStyle = haze;
  c.fillRect(0, Y(2600), width, 2600 * k);
  glow(X(0), Y(C.flame * C.tall), width * 0.022, [255, 226, 176], 1);
  c.globalCompositeOperation = 'destination-in'; // thinning out toward its ends
  const ends = c.createLinearGradient(0, 0, width, 0);
  for (const [at, a] of [[0, 0], [0.2, 1], [0.8, 1], [1, 0]]) ends.addColorStop(at, `rgba(0,0,0,${a})`);
  c.fillStyle = ends;
  c.fillRect(0, 0, width, y);
  return canvas;
}
