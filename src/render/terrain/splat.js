// The ground look of one map, baked per surface-grid cell into splat textures: biome palette, slope rock, crease shading,
// scorch, wet banks and snowline.
import { RENDER, SURFACE_ID } from '../../config/index.js';
import { growthLook } from '../../core/growth.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { fbm, hash2, valueNoise } from '../../core/noise.js';
import { heightAt, sampleGrid, surfaceAt } from '../../sim/terrain.js';
import { channels } from '../look.js';

const T = RENDER.terrain;
const NATURAL = new Set(['ash', 'grass', 'dirt', 'field', 'sand', 'rock', 'snow', 'mud', 'gravel']);
export const WATERY = new Set([SURFACE_ID.water, SURFACE_ID.shallow, SURFACE_ID.ice]);

/**
 * Everything the splat bake needs, evaluated once per surface-grid node (texels interpolate between nodes): ground height,
 * slope (1 - n.y), curvature (laplacian, + = valley), chamfer distance to water, boundary jitter, palette variation, burn and
 * wear noise; plus the ploughed-row angle per cell. Yields per grid row.
 */
export function* analyseGrid(map, scorch) {
  const Sg = map.surface, { cols, rows, cell } = Sg, n = cols * rows;
  const f = () => new Float32Array(n);
  const z = f(), slope = f(), curv = f(), wd = f(), jx = f(), jy = f(), vary = f(), burn = f(), wear = f();
  const V = T.variation, SC = T.scorch, [JA, JB] = T.jitterNoise;
  const wobble = (x, y, seedA, seedB) => valueNoise(x * JA, y * JA, seedA) - 0.5 + (valueNoise(x * JB, y * JB, seedB) - 0.5) * 0.5;
  for (let r = 0, i = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++, i++) {
      const x = Sg.x0 + c * cell, y = Sg.y0 + r * cell;
      z[i] = heightAt(map, x, y);
      jx[i] = wobble(x, y, 3, 4);
      jy[i] = wobble(x, y, 8, 6);
      vary[i] = clamp(fbm(x * V.scale, y * V.scale, 11, 3) * 0.7 + valueNoise(x * V.fine, y * V.fine, 12) * 0.3, 0, 1);
      if (scorch) burn[i] = fbm(x * SC.scale + 31, y * SC.scale - 17, 13, 3);
      wear[i] = valueNoise(x * T.wearNoise, y * T.wearNoise, 21);
    }
    yield (r / rows) * 0.7;
  }
  const at = (c, r) => z[clamp(r, 0, rows - 1) * cols + clamp(c, 0, cols - 1)];
  for (let r = 0, i = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++, i++) {
      const dx = (at(c + 1, r) - at(c - 1, r)) / (2 * cell), dy = (at(c, r + 1) - at(c, r - 1)) / (2 * cell);
      slope[i] = 1 - 1 / Math.sqrt(1 + dx * dx + dy * dy);
      curv[i] = (at(c + 1, r) + at(c - 1, r) + at(c, r + 1) + at(c, r - 1) - 4 * at(c, r)) / cell;
      wd[i] = WATERY.has(Sg.data[i]) ? 0 : 1e9;
    }
    yield 0.7 + (r / rows) * 0.2;
  }
  yield* waterDistance(Sg, wd);
  return { node: { z, slope, curv, wd, jx, jy, vary, burn, wear }, rows: yield* fieldRowAngles(Sg) };
}

/** Chamfer distance: spreads `wd` (0 on watery cells, huge elsewhere) into units to the nearest watery cell. */
function* waterDistance(Sg, wd) {
  const { cols, rows, cell } = Sg;
  const d1 = cell, d2 = cell * Math.SQRT2;
  const relax = (i, j, d) => { if (wd[j] + d < wd[i]) wd[i] = wd[j] + d; };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (c > 0) relax(i, i - 1, d1);
      if (r > 0) { relax(i, i - cols, d1); if (c > 0) relax(i, i - cols - 1, d2); if (c < cols - 1) relax(i, i - cols + 1, d2); }
    }
    yield;
  }
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = cols - 1; c >= 0; c--) {
      const i = r * cols + c;
      if (c < cols - 1) relax(i, i + 1, d1);
      if (r < rows - 1) { relax(i, i + cols, d1); if (c < cols - 1) relax(i, i + cols + 1, d2); if (c > 0) relax(i, i + cols - 1, d2); }
    }
    yield;
  }
}

/** Ploughed fields run along their long axis: flood-fill each field patch and take its principal direction (radians). */
function* fieldRowAngles(Sg) {
  const F = SURFACE_ID.field, n = Sg.cols * Sg.rows;
  const angle = new Float32Array(n), seen = new Uint8Array(n), stack = [];
  for (let s = 0; s < n; s++) {
    if (seen[s] || Sg.data[s] !== F) continue;
    const cells = [];
    stack.push(s);
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop(), c = i % Sg.cols, r = (i / Sg.cols) | 0;
      if (cells.push(i) % 1024 === 0) yield;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dc, rr = r + dr, j = rr * Sg.cols + cc;
        if (cc < 0 || rr < 0 || cc >= Sg.cols || rr >= Sg.rows || seen[j] || Sg.data[j] !== F) continue;
        seen[j] = 1;
        stack.push(j);
      }
    }
    let mx = 0, my = 0;
    for (const i of cells) { mx += i % Sg.cols; my += (i / Sg.cols) | 0; }
    mx /= cells.length; my /= cells.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const i of cells) { const dx = (i % Sg.cols) - mx, dy = ((i / Sg.cols) | 0) - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    let a = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    if (Math.abs(sxx - syy) + Math.abs(sxy) < cells.length * 0.5) a = valueNoise(mx * 0.37, my * 0.37, 5) * Math.PI; // round patch: any way
    for (const i of cells) angle[i] = (a + Math.PI) % Math.PI;
    yield;
  }
  return { ...Sg, data: angle };
}

function splatTexture(THREE, data, w, h, format, colorSpace, nearest) {
  const t = new THREE.DataTexture(data, w, h, format, THREE.UnsignedByteType);
  t.colorSpace = colorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter;
  t.minFilter = nearest ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = !nearest;
  t.anisotropy = nearest ? 1 : 4;
  t.needsUpdate = true;
  return t;
}

/**
 * Bake the ground look into three textures over the surface grid: A = albedo (sRGB) + roughness, B = puddle capacity, snow
 * capacity, row angle (where the swarm's growth creeps over the ground: how its strands glow, there are no fields then), wear; I = surface id per texel (nearest) for the shader's detail patterns. Boundaries are jittered by
 * noise so they read organic. Yields per texel row.
 */
export function* bakeSplat(THREE, map, fields, pal, look, Q) {
  const Sg = map.surface, N = fields.node;
  const k = Math.min(Q.splat || 1, T.splatMax / Math.max(Sg.cols, Sg.rows));
  const w = Math.max(2, Math.round((Sg.cols - 1) * k) + 1), h = Math.max(2, Math.round((Sg.rows - 1) * k) + 1);
  const sx = ((Sg.cols - 1) * Sg.cell) / (w - 1), sy = ((Sg.rows - 1) * Sg.cell) / (h - 1);
  const A = new Uint8Array(w * h * 4), B = new Uint8Array(w * h * 4), I = new Uint8Array(w * h);
  const surf = { surface: Sg }, rowGrid = { surface: fields.rows };
  const V = T.variation, SC = T.scorch, SL = T.snowline, PD = T.puddle, J = T.jitter * Sg.cell * 2, R = look.B.relief;
  const rockCol = pal[SURFACE_ID.rock], snowCol = pal[SURFACE_ID.snow];
  const scorch = channels(SC.color), rim = channels(SC.rim);
  const col = [0, 0, 0];
  const mixIn = (c, t) => { col[0] += (c[0] - col[0]) * t; col[1] += (c[1] - col[1]) * t; col[2] += (c[2] - col[2]) * t; };
  const ash = look.B.settled && { ...T.settled, ...look.B.settled }; // it lies thicker in hollows and at the foot of slopes, and the swarm treads it away
  const scorchK = look.B.scorch, { strata } = look.B, layers = strata?.colors.map(channels);
  const { growth: GR } = look.B, creep = map.growth && GR && { A: channels(GR.colors[0]), B: channels(GR.colors[1]), rim: channels(GR.rim), vein: channels(GR.vein) };
  const cols = Sg.cols;
  let i00 = 0, u = 0, v = 0;
  const bil = (a) => lerp(lerp(a[i00], a[i00 + 1], u), lerp(a[i00 + cols], a[i00 + cols + 1], u), v);
  for (let j = 0, p = 0; j < h; j++) {
    for (let i = 0; i < w; i++, p++) {
      const x = Sg.x0 + i * sx, y = Sg.y0 + j * sy;
      const fx = Math.min((x - Sg.x0) / Sg.cell, cols - 1.001), fy = Math.min((y - Sg.y0) / Sg.cell, Sg.rows - 1.001);
      const c0 = Math.floor(fx), r0 = Math.floor(fy);
      u = fx - c0; v = fy - r0; i00 = r0 * cols + c0;
      // organic boundaries: low-frequency wobble plus a per-texel dither (the linear filter turns it into a soft edge)
      const d = hash2(i, j, 17);
      const jx = bil(N.jx) * J + (d - 0.5) * Sg.cell * 0.5, jy = bil(N.jy) * J + ((d * 97.3) % 1 - 0.5) * Sg.cell * 0.5;
      const id = surfaceAt(surf, x + jx, y + jy);
      const S = pal[id];
      const slope = bil(N.slope), curv = bil(N.curv), z = bil(N.z), vary = bil(N.vary);
      const vt = smoothstep(0.5 - V.amount * 0.5, 0.5 + V.amount * 0.5, vary);
      col[0] = lerp(S.A[0], S.B[0], vt); col[1] = lerp(S.A[1], S.B[1], vt); col[2] = lerp(S.A[2], S.B[2], vt);
      let rough = S.rough;
      const natural = NATURAL.has(S.name);
      if (layers && natural) { // the layers of a mine's walls, a little off the level and torn at their edges
        const t = (z + (vary - 0.5) * strata.step * 1.6 + jx * 0.12) / strata.step, show = Math.max(id === SURFACE_ID.rock ? 0.6 : 0, smoothstep(...strata.on, slope));
        if (show > 0) { // one runs into the next, or their edges would show the texels as teeth
          const n = Math.floor(t), over = smoothstep(1 - strata.soft, 1, t - n), layer = (i) => layers[((i % layers.length) + layers.length) % layers.length], a = layer(n), b = layer(n + 1);
          mixIn([lerp(a[0], b[0], over), lerp(a[1], b[1], over), lerp(a[2], b[2], over)], show * strata.amount);
        }
      }
      // rock on steep natural ground, snow above the biome's snowline
      const rk = layers ? 0 : smoothstep(T.rock[0], T.rock[1], slope) * S.rockSlope;
      if (rk > 0) { mixIn(vt > 0.5 ? rockCol.B : rockCol.A, rk); rough = lerp(rough, rockCol.rough, rk); }
      const sl = natural ? smoothstep(R.snowline, R.snowline + SL.rise, z + (vary - 0.5) * SL.wobble) * (1 - smoothstep(...SL.slope, slope)) : 0;
      if (sl > 0) { mixIn(snowCol.B, sl); rough = lerp(rough, snowCol.rough, sl); }
      // burnt patches on open natural ground (biome amount)
      if (scorchK > 0 && natural && S.name !== 'snow') {
        const burn = bil(N.burn), flat = 1 - smoothstep(...SC.slope, slope);
        mixIn(rim, (smoothstep(SC.from - SC.rimWidth, SC.from, burn) - smoothstep(SC.from, SC.to, burn)) * SC.rimAmount * flat * scorchK);
        mixIn(scorch, smoothstep(SC.from, SC.to, burn) * scorchK * flat);
      }
      let glow = 0, trodden = 0;
      if (creep) { // the swarm's growth: strands over the ground, then patches with a swollen rim, then nothing but it
        const { cover, vein } = growthLook(sampleGrid(map.growth, x, y), x + jx, y + jy);
        if (cover > 0) {
          const k = cover * GR.amount, t = vt * 0.7 + bil(N.wear) * 0.3;
          col[0] += (lerp(creep.A[0], creep.B[0], t) - col[0]) * k; col[1] += (lerp(creep.A[1], creep.B[1], t) - col[1]) * k; col[2] += (lerp(creep.A[2], creep.B[2], t) - col[2]) * k;
          mixIn(creep.rim, 4 * cover * (1 - cover) * GR.rimAmount);
          rough = lerp(rough, GR.rough, k);
        }
        if (vein > 0) { mixIn(creep.vein, vein * GR.veinAmount); rough = lerp(rough, GR.rough, vein); }
        glow = vein * (0.35 + 0.65 * cover);
        trodden = cover;
      }
      // darker banks toward water, shading in creases
      const bank = (1 - smoothstep(0, T.wetBank.range, bil(N.wd))) * (WATERY.has(id) ? 0 : 1);
      const crease = clamp(curv * T.crease.gain * 10, -T.crease.max * 0.4, T.crease.max);
      const shade = (1 - crease) * (1 - bank * T.wetBank.amount);
      const q = p * 4;
      A[q] = clamp(col[0] * shade, 0, 255);
      A[q + 1] = clamp(col[1] * shade, 0, 255);
      A[q + 2] = clamp(col[2] * shade, 0, 255);
      A[q + 3] = clamp(lerp(rough, T.wetBank.rough, bank * 0.5), 0, 1) * 255;
      const flat = 1 - smoothstep(0, PD.flat, slope);
      B[q] = clamp(S.porous * flat * clamp(PD.level + curv * PD.low, 0, 1) + bank * PD.bank, 0, 1) * 255;
      const hold = ash ? (ash.hold[0] + ash.hold[1] * smoothstep(...ash.hollow, curv)) * (1 - ash.grown * trodden) * (ash.deeper ? lerp(1, ash.deeper.by, smoothstep(ash.deeper.from, ash.deeper.to, y)) : 1) : 1;
      B[q + 1] = clamp(S.snow * hold * (1 - smoothstep(...T.snowSlope, slope)), 0, 1) * 255;
      B[q + 2] = creep ? glow * 255 : (surfaceAt(rowGrid, x + jx, y + jy) / Math.PI) * 255;
      B[q + 3] = bil(N.wear) * 255;
      I[p] = id;
    }
    yield j / h;
  }
  const tA = splatTexture(THREE, A, w, h, THREE.RGBAFormat, THREE.SRGBColorSpace, false);
  const tB = splatTexture(THREE, B, w, h, THREE.RGBAFormat, THREE.NoColorSpace, false);
  const tI = splatTexture(THREE, I, w, h, THREE.RedFormat, THREE.NoColorSpace, true);
  const span = [(w - 1) * sx, (h - 1) * sy];
  return { textures: [tA, tB, tI], tA, tB, tI, xf: [Sg.x0 - sx / 2, Sg.y0 - sy / 2, 1 / (span[0] + sx), 1 / (span[1] + sy)], texel: [1 / w, 1 / h] };
}
