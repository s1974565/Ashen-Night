import type { HeightAt } from '../types.ts';
import type { Water } from '../../sim/terrain.ts';
// The meshes of water as lists that grow: {pos, depth, uv, flow, wild (0..1: how white), index, glints [x, y, z, ...]} for a lake, a river and the sheet that comes down where a door stands.
import { RENDER } from '../../config/index.ts';
import { insidePolygon, polylineDist } from '../../core/geom.ts';
import { smoothstep } from '../../core/math.ts';
import { hash2 } from '../../core/noise.ts';

export type WaterBody = Water & { far?: boolean; arch?: boolean; pts?: number[][]; still?: boolean };
export type River = Extract<WaterBody, { kind: 'river' }>;
interface WaterMesh { pos: number[]; depth: number[]; uv: number[]; flow: number[]; wild: number[]; index: number[]; glints: number[] }

const sceneWater = RENDER.water, GLINT = sceneWater.glints, DEEP = sceneWater.far.deep[1];

/** Grid over the lake outline (padded under the banks); per vertex: depth, world uv, drift. Yields per row. */
export function* lakeMesh(body: Extract<Water, { kind: 'lake' }>, cell: number, hAt: HeightAt) {
  const poly = body.poly, pad = sceneWater.pad;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [posX, posY] of poly) { x0 = Math.min(x0, posX); y0 = Math.min(y0, posY); x1 = Math.max(x1, posX); y1 = Math.max(y1, posY); }
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell);
  const keep = new Uint8Array((nx + 1) * (ny + 1));
  const buf: WaterMesh = { pos: [], depth: [], uv: [], flow: [], wild: [], index: [], glints: [] };
  const dr = [sceneWater.drift[0] / sceneWater.tile, sceneWater.drift[1] / sceneWater.tile];
  for (let row = 0, index = 0; row <= ny; row++) {
    for (let column = 0; column <= nx; column++, index++) {
      const posX = x0 + column * cell, posY = y0 + row * cell;
      keep[index] = insidePolygon(poly, posX, posY) || polylineDist(poly, posX, posY, true) < pad ? 1 : 0;
      buf.pos.push(posX, body.level, posY);
      buf.depth.push(body.level - hAt(posX, posY));
      buf.uv.push(posX / sceneWater.tile, posY / sceneWater.tile);
      buf.wild.push(0);
      buf.flow.push(dr[0], dr[1], 0, 1); // xy: uv scroll per second; zw: the uv v axis in world xz
    }
    yield;
  }
  for (let row = 0; row < ny; row++) for (let column = 0; column < nx; column++) {
    const angle = row * (nx + 1) + column, color = angle + nx + 1;
    if (keep[angle] || keep[angle + 1] || keep[color] || keep[color + 1]) buf.index.push(angle, color, angle + 1, angle + 1, color, color + 1);
  }
  const area = (x1 - x0) * (y1 - y0);
  for (let index = 0, count = Math.round((area / 10000) * GLINT.density * GLINT.lake); index < count; index++) {
    const posX = x0 + hash2(index, 1, 9) * (x1 - x0), posY = y0 + hash2(index, 2, 9) * (y1 - y0);
    if (insidePolygon(poly, posX, posY) && body.level - hAt(posX, posY) > 4) buf.glints.push(posX, body.level + GLINT.lift, posY);
  }
  return buf;
}

/** Ribbon along the river centreline, whose points are [x, y, half width, level, how white, how deep in the middle] (padded under the banks); per vertex: depth, uv along the flow, flow direction. Yields every few points. */
export function* riverMesh(body: River, cell: number, hAt: HeightAt) {
  const pts = body.pts, widest = pts.reduce((material, point) => Math.max(material, point[2] ?? body.half), 0), cols = Math.max(10, Math.ceil((2 * (widest + sceneWater.pad)) / (cell * 1.6)));
  const buf: WaterMesh = { pos: [], depth: [], uv: [], flow: [], wild: [], index: [], glints: [] };
  const line = [], calm = body.wild ?? 0;
  let across = 0;
  for (let side = 0; side < pts.length - 1; side++) {
    const [ax, ay, ah = body.half, al = body.level, aw = calm, ad = DEEP] = pts[side], [bx, by, bh = body.half, bl = body.level, bw = calm, bd = DEEP] = pts[side + 1], len = Math.hypot(bx - ax, by - ay);
    const count = Math.max(1, Math.ceil(len / cell));
    for (let offset = side === 0 ? 0 : 1; offset <= count; offset++) line.push({
      x: ax + ((bx - ax) * offset) / count, y: ay + ((by - ay) * offset) / count,
      half: ah + ((bh - ah) * offset) / count, level: al + ((bl - al) * offset) / count,
      wild: aw + ((bw - aw) * offset) / count, deep: ad + ((bd - ad) * offset) / count,
      v: across + (len * offset) / count
    });
    across += len;
  }
  const flow = sceneWater.flow / sceneWater.tile;
  for (const [index, point] of line.entries()) {
    const start = line[Math.max(0, index - 1)], end = line[Math.min(line.length - 1, index + 1)];
    const length = Math.hypot(end.x - start.x, end.y - start.y) || 1, tx = (end.x - start.x) / length, ty = (end.y - start.y) / length, half = point.half + (body.far ? 0 : sceneWater.pad);
    for (let column = 0; column < cols; column++) {
      const along = (column / (cols - 1)) * 2 - 1, posX = point.x - ty * along * half, posY = point.y + tx * along * half + (body.arch && index === 0 ? sceneWater.far.arch - sceneWater.far.R * (1 - Math.sqrt(1 - ((along * half) / sceneWater.far.R) ** 2)) : 0);
      buf.pos.push(posX, point.level, posY);
      buf.depth.push(body.far ? point.deep * (1 - Math.abs(along) ** 6) : point.level - hAt(posX, posY));
      buf.uv.push((along * half) / sceneWater.tile, point.v / sceneWater.tile);
      buf.flow.push(0, body.still ? -flow * 0.1 : -flow, tx, ty);
      buf.wild.push(point.wild + (1 - point.wild) * Math.max(
        smoothstep(1.4 * body.half, 3 * body.half, point.half),
        body.sluice ? sceneWater.foam.sluice[1] * (1 - smoothstep(0, sceneWater.foam.sluice[0], across - point.v)) : 0
      ));
    }
    if (index) for (let column = 0; column < cols - 1; column++) {
      const a0 = (index - 1) * cols + column, b0 = index * cols + column;
      buf.index.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); // faces up
    }
    if (!body.far && hash2(index, 5, 11) < (GLINT.density * cell) / 100) {
      const along = (hash2(index, 6, 11) * 2 - 1) * point.half * 0.9;
      buf.glints.push(point.x - ty * along, body.level + GLINT.lift, point.y + tx * along);
    }
    if (index % 32 === 0) yield;
  }
  return buf;
}

/** Where a door stands the water of the reach above comes down to this one: a sheet of it, seen once the door is up. */
export function weir(buf: WaterMesh, body: River, water: WaterBody[]) {
  const { pts } = body;
  const [posX, posY, half] = pts[pts.length - 1], [bx, by] = pts[pts.length - 3];
  const length = Math.hypot(posX - bx, posY - by), tx = (posX - bx) / length, ty = (posY - by) / length;
  const above = water.find((reach) => {
    if (reach === body || reach.far) return false;
    const start = reach.pts?.[0];
    return start && Math.hypot(start[0] - posX, start[1] - posY) < 5;
  });
  if (!above) return;
  const count = 24, rows = 6;
  const first = buf.pos.length / 3, flow = sceneWater.flow / sceneWater.tile;
  for (let row = 0; row <= rows; row++) for (let index = 0; index <= count; index++) {
    const progress = row / rows, along = ((index / count) * 2 - 1) * (half + 4), out = 4 - sceneWater.foam.fall * progress;
    buf.pos.push(posX + tx * out - ty * along, above.level + (body.level - above.level) * progress * progress + 0.5, posY + ty * out + tx * along);
    buf.depth.push(30);
    buf.uv.push(along / sceneWater.tile, -(progress * 60) / sceneWater.tile);
    buf.flow.push(0, -flow * 2, tx, ty);
    buf.wild.push(0.8);
    if (index < count && row < rows) { const angle = first + row * (count + 1) + index, second = angle + count + 1; buf.index.push(angle, second, angle + 1, angle + 1, second, second + 1); }
  }
}
