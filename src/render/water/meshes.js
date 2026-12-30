// The meshes of water as lists that grow: {pos, depth, uv, flow, wild (0..1: how white), index, glints [x, y, z, ...]} for a lake, a river and the sheet that comes down where a door stands.
import { RENDER } from '../../config/index.js';
import { insidePolygon, polylineDist } from '../../core/geom.js';
import { smoothstep } from '../../core/math.js';
import { hash2 } from '../../core/noise.js';

const W = RENDER.water, GLINT = W.glints, DEEP = W.far.deep[1];

/** Grid over the lake outline (padded under the banks); per vertex: depth, world uv, drift. Yields per row. */
export function* lakeMesh(body, cell, hAt) {
  const poly = body.poly, pad = W.pad;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell);
  const keep = new Uint8Array((nx + 1) * (ny + 1));
  const buf = { pos: [], depth: [], uv: [], flow: [], wild: [], index: [], glints: [] };
  const dr = [W.drift[0] / W.tile, W.drift[1] / W.tile];
  for (let j = 0, i = 0; j <= ny; j++) {
    for (let k = 0; k <= nx; k++, i++) {
      const x = x0 + k * cell, y = y0 + j * cell;
      keep[i] = insidePolygon(poly, x, y) || polylineDist(poly, x, y, true) < pad ? 1 : 0;
      buf.pos.push(x, body.level, y);
      buf.depth.push(body.level - hAt(x, y));
      buf.uv.push(x / W.tile, y / W.tile);
      buf.wild.push(0);
      buf.flow.push(dr[0], dr[1], 0, 1); // xy: uv scroll per second; zw: the uv v axis in world xz
    }
    yield;
  }
  for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) {
    const a = j * (nx + 1) + k, c = a + nx + 1;
    if (keep[a] || keep[a + 1] || keep[c] || keep[c + 1]) buf.index.push(a, c, a + 1, a + 1, c, c + 1);
  }
  const area = (x1 - x0) * (y1 - y0);
  for (let i = 0, n = Math.round((area / 10000) * GLINT.density * GLINT.lake); i < n; i++) {
    const x = x0 + hash2(i, 1, 9) * (x1 - x0), y = y0 + hash2(i, 2, 9) * (y1 - y0);
    if (insidePolygon(poly, x, y) && body.level - hAt(x, y) > 4) buf.glints.push(x, body.level + GLINT.lift, y);
  }
  return buf;
}

/** Ribbon along the river centreline, whose points are [x, y, half width, level, how white, how deep in the middle] (padded under the banks); per vertex: depth, uv along the flow, flow direction. Yields every few points. */
export function* riverMesh(body, cell, hAt) {
  const pts = body.pts, widest = pts.reduce((m, p) => Math.max(m, p[2] ?? body.half), 0), cols = Math.max(10, Math.ceil((2 * (widest + W.pad)) / (cell * 1.6)));
  const buf = { pos: [], depth: [], uv: [], flow: [], wild: [], index: [], glints: [] };
  const line = [], calm = body.wild ?? 0;
  let v = 0;
  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, ay, ah = body.half, al = body.level, aw = calm, ad = DEEP] = pts[s], [bx, by, bh = body.half, bl = body.level, bw = calm, bd = DEEP] = pts[s + 1], len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.ceil(len / cell));
    for (let k = s === 0 ? 0 : 1; k <= n; k++) line.push({ x: ax + ((bx - ax) * k) / n, y: ay + ((by - ay) * k) / n, half: ah + ((bh - ah) * k) / n, level: al + ((bl - al) * k) / n, wild: aw + ((bw - aw) * k) / n, deep: ad + ((bd - ad) * k) / n, v: v + (len * k) / n });
    v += len;
  }
  const flow = W.flow / W.tile;
  for (const [i, p] of line.entries()) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, tx = (b.x - a.x) / l, ty = (b.y - a.y) / l, half = p.half + (body.far ? 0 : W.pad);
    for (let c = 0; c < cols; c++) {
      const u = (c / (cols - 1)) * 2 - 1, x = p.x - ty * u * half, y = p.y + tx * u * half + (body.arch && i === 0 ? W.far.arch - W.far.R * (1 - Math.sqrt(1 - ((u * half) / W.far.R) ** 2)) : 0);
      buf.pos.push(x, p.level, y);
      buf.depth.push(body.far ? p.deep * (1 - Math.abs(u) ** 6) : p.level - hAt(x, y));
      buf.uv.push((u * half) / W.tile, p.v / W.tile);
      buf.flow.push(0, body.still ? -flow * 0.1 : -flow, tx, ty);
      buf.wild.push(p.wild + (1 - p.wild) * Math.max(smoothstep(1.4 * body.half, 3 * body.half, p.half), body.sluice ? W.foam.sluice[1] * (1 - smoothstep(0, W.foam.sluice[0], v - p.v)) : 0));
    }
    if (i) for (let c = 0; c < cols - 1; c++) {
      const a0 = (i - 1) * cols + c, b0 = i * cols + c;
      buf.index.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); // faces up
    }
    if (!body.far && hash2(i, 5, 11) < (GLINT.density * cell) / 100) {
      const u = (hash2(i, 6, 11) * 2 - 1) * p.half * 0.9;
      buf.glints.push(p.x - ty * u, body.level + GLINT.lift, p.y + tx * u);
    }
    if (i % 32 === 0) yield;
  }
  return buf;
}

/** Where a door stands the water of the reach above comes down to this one: a sheet of it, seen once the door is up. */
export function weir(buf, body, water) {
  const [x, y, half] = body.pts.at(-1), [bx, by] = body.pts.at(-3), l = Math.hypot(x - bx, y - by), tx = (x - bx) / l, ty = (y - by) / l;
  const above = water.find((b) => b !== body && !b.far && Math.hypot(b.pts?.[0][0] - x, b.pts?.[0][1] - y) < 5), n = 24, rows = 6;
  if (!above) return;
  const first = buf.pos.length / 3, flow = W.flow / W.tile;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
    const t = j / rows, u = ((i / n) * 2 - 1) * (half + 4), out = 4 - W.foam.fall * t;
    buf.pos.push(x + tx * out - ty * u, above.level + (body.level - above.level) * t * t + 0.5, y + ty * out + tx * u);
    buf.depth.push(30);
    buf.uv.push(u / W.tile, -(t * 60) / W.tile);
    buf.flow.push(0, -flow * 2, tx, ty);
    buf.wild.push(0.8);
    if (i < n && j < rows) { const a = first + j * (n + 1) + i, b = a + n + 1; buf.index.push(a, b, a + 1, a + 1, b, b + 1); }
  }
}
