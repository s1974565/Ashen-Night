// Glyphs on the canvases: targets (hud/targets.ts) on radar, compass and tactical map, anchors on the previews of the menus.
import { HUD_COLORS } from '../config/presentation/ui.ts';
import { TAU } from '../core/math.ts';
import { mapColors } from '../theme/canvas.ts';

export interface Blip { shape: string; blip: number; color: string; done?: boolean }
type Brush = CanvasRenderingContext2D;

/** A closed path through [x, y] corners, in units of r around (x, y). */
function corners(ctx: Brush, points: number[][], pointX: number, pointY: number, radius: number) {
  ctx.moveTo(pointX + points[0][0] * radius, pointY + points[0][1] * radius);
  for (let index = 1; index < points.length; index++) ctx.lineTo(pointX + points[index][0] * radius, pointY + points[index][1] * radius);
  ctx.closePath();
}
const DIAMOND = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const TRIANGLE = [[0, -1], [1, 0.8], [-1, 0.8]];
const POST = [[-1, -0.8], [1, -0.8], [1, 0.2], [0, 1.1], [-1, 0.2]]; // a shield
const HEXAGON = Array.from({ length: 6 }, (_, index) => [Math.cos((index / 6) * TAU), Math.sin((index / 6) * TAU)]);
const GATE = [[-1, -0.9], [1, -0.9], [1, 0.9], [0.45, 0.9], [0.45, -0.1], [-0.45, -0.1], [-0.45, 0.9], [-1, 0.9]]; // two posts and a lintel
const FURNACE = [[-0.35, -1.2], [0.35, -1.2], [0.4, -0.3], [1, 0.4], [0.7, 1], [-0.7, 1], [-1, 0.4], [-0.4, -0.3]]; // a belly under its chimney

/** Paths by the shape a target or anchor names. */
const SHAPES: Record<string, (ctx: Brush, pointX: number, pointY: number, radius: number) => void> = {
  diamond: (ctx, pointX, pointY, radius) => corners(ctx, DIAMOND, pointX, pointY, radius),
  hive: (ctx, pointX, pointY, radius) => corners(ctx, HEXAGON, pointX, pointY, radius),
  triangle: (ctx, pointX, pointY, radius) => corners(ctx, TRIANGLE, pointX, pointY, radius),
  post: (ctx, pointX, pointY, radius) => corners(ctx, POST, pointX, pointY, radius),
  gate: (ctx, pointX, pointY, radius) => corners(ctx, GATE, pointX, pointY, radius),
  furnace: (ctx, pointX, pointY, radius) => corners(ctx, FURNACE, pointX, pointY, radius),
  dot: (ctx, pointX, pointY, radius) => ctx.arc(pointX, pointY, radius, 0, TAU),
  pod: (ctx, pointX, pointY, radius) => ctx.arc(pointX, pointY, radius, 0, TAU),
  fortress: (ctx, pointX, pointY, radius) => corners(ctx, HEXAGON, pointX, pointY, radius),
};
/** What fills the shapes that are outlines, as dots [x, y, radius] in units of r: a base's core, and the furnaces of a large one around it. */
const INSIDE: Record<string, number[][]> = {
  pod: [[0, 0, 0.4]],
  hive: [[0, 0, 0.5]],
  fortress: [[0, 0, 0.3], [0, -0.62, 0.2], [0.54, 0.31, 0.2], [-0.54, 0.31, 0.2]],
};

/** The glyph of t {shape, color, blip, done?} at (x, y); one that is done stays as a dim, crossed-out outline. */
export function paintBlip(ctx: Brush, blip: Blip, pointX: number, pointY: number, radius = blip.blip) {
  const hollow = blip.done || INSIDE[blip.shape];
  ctx.beginPath();
  SHAPES[blip.shape](ctx, pointX, pointY, radius);
  ctx.strokeStyle = mapColors.blipHalo;
  ctx.lineWidth = hollow ? 4 : 1.5;
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle = blip.done ? HUD_COLORS.done : blip.color;
  if (hollow) { ctx.lineWidth = 1.75; ctx.stroke(); } else ctx.fill();
  if (blip.done) {
    ctx.beginPath();
    ctx.moveTo(pointX - radius, pointY + radius); ctx.lineTo(pointX + radius, pointY - radius);
    ctx.stroke();
  } else if (INSIDE[blip.shape]) {
    ctx.beginPath();
    for (const [dx, dy, size] of INSIDE[blip.shape]) {
      ctx.moveTo(pointX + (dx + size) * radius, pointY + dy * radius);
      ctx.arc(pointX + dx * radius, pointY + dy * radius, size * radius, 0, TAU);
    }
    ctx.fill();
  }
}

/** An arrowhead with its tip at (x, y), pointing along screen angle a: the target lies further that way. */
export function paintPointer(ctx: Brush, blip: Pick<Blip, 'color' | 'blip'>, pointX: number, pointY: number, angle: number, radius = blip.blip) {
  const cosine = Math.cos(angle), sine = Math.sin(angle), back = radius * 1.7, half = radius * 1.05;
  ctx.beginPath();
  ctx.moveTo(pointX, pointY);
  ctx.lineTo(pointX - cosine * back - sine * half, pointY - sine * back + cosine * half);
  ctx.lineTo(pointX - cosine * back * 0.7, pointY - sine * back * 0.7);
  ctx.lineTo(pointX - cosine * back + sine * half, pointY - sine * back - cosine * half);
  ctx.closePath();
  ctx.strokeStyle = mapColors.blipHalo;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = blip.color;
  ctx.fill();
}

/** A gate seen from above: a bar between two points. */
export function paintSpan(ctx: Brush, color: string, x0: number, y0: number, x1: number, y1: number, width: number) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = mapColors.blipHalo;
  ctx.lineWidth = width + 3;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** The side that something looks out over: a thick arc of half-angle `spread` around angle a, r px from (x, y). */
export function paintFront(ctx: Brush, blip: Blip, pointX: number, pointY: number, radius: number, angle: number, spread: number) {
  ctx.beginPath();
  ctx.arc(pointX, pointY, radius, angle - spread, angle + spread);
  ctx.strokeStyle = blip.color;
  ctx.lineWidth = 3;
  ctx.stroke();
}

/** The ground a target covers, r px wide, where that is more than its glyph shows. */
export function paintReach(ctx: Brush, blip: Blip, pointX: number, pointY: number, radius: number) {
  if (radius < blip.blip + 3) return;
  ctx.beginPath();
  ctx.arc(pointX, pointY, radius, 0, TAU);
  ctx.strokeStyle = blip.color;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.globalAlpha = 1;
}
