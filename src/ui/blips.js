// Glyphs on the canvases: targets (hud/targets.js) on radar, compass and tactical map, anchors on the previews of the menus.
import { HUD_COLORS } from '../config/ui.js';
import { TAU } from '../core/math.js';

const HALO = 'rgba(0,0,0,0.7)';

/** A closed path through [x, y] corners, in units of r around (x, y). */
function corners(ctx, points, x, y, r) {
  ctx.moveTo(x + points[0][0] * r, y + points[0][1] * r);
  for (let i = 1; i < points.length; i++) ctx.lineTo(x + points[i][0] * r, y + points[i][1] * r);
  ctx.closePath();
}
const DIAMOND = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const TRIANGLE = [[0, -1], [1, 0.8], [-1, 0.8]];
const POST = [[-1, -0.8], [1, -0.8], [1, 0.2], [0, 1.1], [-1, 0.2]]; // a shield
const HEXAGON = Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU), Math.sin((i / 6) * TAU)]);

const GATE = [[-1, -0.9], [1, -0.9], [1, 0.9], [0.45, 0.9], [0.45, -0.1], [-0.45, -0.1], [-0.45, 0.9], [-1, 0.9]]; // two posts and a lintel
const FURNACE = [[-0.35, -1.2], [0.35, -1.2], [0.4, -0.3], [1, 0.4], [0.7, 1], [-0.7, 1], [-1, 0.4], [-0.4, -0.3]]; // a belly under its chimney

/** Paths by the shape a target or anchor names. */
const SHAPES = {
  diamond: (ctx, x, y, r) => corners(ctx, DIAMOND, x, y, r),
  hive: (ctx, x, y, r) => corners(ctx, HEXAGON, x, y, r),
  triangle: (ctx, x, y, r) => corners(ctx, TRIANGLE, x, y, r),
  post: (ctx, x, y, r) => corners(ctx, POST, x, y, r),
  gate: (ctx, x, y, r) => corners(ctx, GATE, x, y, r),
  furnace: (ctx, x, y, r) => corners(ctx, FURNACE, x, y, r),
  dot: (ctx, x, y, r) => ctx.arc(x, y, r, 0, TAU),
  pod: (ctx, x, y, r) => ctx.arc(x, y, r, 0, TAU),
  fortress: (ctx, x, y, r) => corners(ctx, HEXAGON, x, y, r),
};
/** What fills the shapes that are outlines, as dots [x, y, radius] in units of r: a base's core, and the furnaces of a large one around it. */
const INSIDE = {
  pod: [[0, 0, 0.4]],
  hive: [[0, 0, 0.5]],
  fortress: [[0, 0, 0.3], [0, -0.62, 0.2], [0.54, 0.31, 0.2], [-0.54, 0.31, 0.2]],
};

/** The glyph of t {shape, color, blip, done?} at (x, y); one that is done stays as a dim, crossed-out outline. */
export function paintBlip(ctx, t, x, y, r = t.blip) {
  const hollow = t.done || INSIDE[t.shape]
  ctx.beginPath();
  SHAPES[t.shape](ctx, x, y, r);
  ctx.strokeStyle = HALO;
  ctx.lineWidth = hollow ? 4 : 1.5;
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle = t.done ? HUD_COLORS.done : t.color;
  if (hollow) { ctx.lineWidth = 1.75; ctx.stroke(); } else ctx.fill();
  if (t.done) {
    ctx.beginPath();
    ctx.moveTo(x - r, y + r); ctx.lineTo(x + r, y - r);
    ctx.stroke();
  } else if (INSIDE[t.shape]) {
    ctx.beginPath();
    for (const [dx, dy, size] of INSIDE[t.shape]) {
      ctx.moveTo(x + (dx + size) * r, y + dy * r);
      ctx.arc(x + dx * r, y + dy * r, size * r, 0, TAU);
    }
    ctx.fill();
  }
}

/** An arrowhead with its tip at (x, y), pointing along screen angle a: the target lies further that way. */
export function paintPointer(ctx, t, x, y, a, r = t.blip) {
  const c = Math.cos(a), s = Math.sin(a), back = r * 1.7, half = r * 1.05;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - c * back - s * half, y - s * back + c * half);
  ctx.lineTo(x - c * back * 0.7, y - s * back * 0.7);
  ctx.lineTo(x - c * back + s * half, y - s * back - c * half);
  ctx.closePath();
  ctx.strokeStyle = HALO;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = t.color;
  ctx.fill();
}

/** A gate seen from above: a bar between two points. */
export function paintSpan(ctx, color, x0, y0, x1, y1, width) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = HALO;
  ctx.lineWidth = width + 3;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** The side that something looks out over: a thick arc of half-angle `spread` around angle a, r px from (x, y). */
export function paintFront(ctx, t, x, y, r, a, spread) {
  ctx.beginPath();
  ctx.arc(x, y, r, a - spread, a + spread);
  ctx.strokeStyle = t.color;
  ctx.lineWidth = 3;
  ctx.stroke();
}

/** The ground a target covers, r px wide, where that is more than its glyph shows. */
export function paintReach(ctx, t, x, y, r) {
  if (r < t.blip + 3) return;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.strokeStyle = t.color;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.globalAlpha = 1;
}
