// Water from map.water: lakes (outline polygons) and rivers (centreline + half width) as meshes at their level, carrying the
// water depth per vertex for shoreline foam and fade, flowing normals along rivers, rain rings, fresnel sky reflection and the
// key light's glint path; frozen lakes (frost or ice surface) turn into cracked ice.
import { RENDER, SURFACE_ID } from '../config/index.js';
import { insidePolygon, polylineDist } from '../core/geom.js';
import { lerp } from '../core/math.js';
import { hash2 } from '../core/noise.js';
import { GROUND_COMMON } from './groundglsl.js';
import { finishGeometry } from './geometry.js';
import { twinklePoints, twinkleMaterial } from './sky/twinkle.js';

const W = RENDER.water, GLINT = W.glints;

/** Step generator: water meshes for one map, { group, update(time) }. helpers: { hAt, sAt, env, look }. */
export function* buildWater(ctx, water, { hAt, sAt, env, look }) {
  const { THREE, materials } = ctx;
  const group = new THREE.Group();
  group.name = 'water';
  const Q = ctx.quality, glintPts = [];
  for (const body of water) {
    const ice = isFrozen(body, sAt, look);
    const buf = yield* (body.kind === 'lake' ? lakeMesh : riverMesh)(body, Q.waterCell, hAt);
    if (!buf.index.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
    geo.setAttribute('wdepth', new THREE.Float32BufferAttribute(buf.depth, 1));
    geo.setAttribute('wuv', new THREE.Float32BufferAttribute(buf.uv, 2));
    geo.setAttribute('wflow', new THREE.Float32BufferAttribute(buf.flow, 4));
    geo.setIndex(buf.index);
    yield* finishGeometry(THREE, geo);
    const mesh = new THREE.Mesh(geo, materials.keep(ice ? 'ice' : 'water', () => waterMaterial(THREE, materials, env, ice)));
    mesh.receiveShadow = true;
    mesh.renderOrder = -1;
    mesh.name = body.kind;
    group.add(mesh);
    if (!ice) glintPts.push(...buf.glints);
    yield;
  }
  let glints = null;
  if (glintPts.length && look.time !== 'dusk') {
    const n = glintPts.length / 3, size = new Float32Array(n), phase = new Float32Array(n);
    for (let i = 0; i < n; i++) { size[i] = lerp(...GLINT.size, hash2(i, 3, 3)); phase[i] = hash2(i, 4, 3) * 100; }
    glints = twinklePoints(THREE, new Float32Array(glintPts), size, phase, materials.keep('water-glints',
      () => twinkleMaterial(THREE, { color: GLINT.color, map: materials.textures.softDot, attenuate: true, sharp: GLINT.sharp, speed: GLINT.speed })));
    glints.material.uniforms.gain.value = 1 - look.cloudy * GLINT.overcast;
    group.add(glints);
  }
  return {
    group,
    /** Glints twinkle; the surface itself animates from the shared gEnv time. */
    update(t) {
      if (!glints) return;
      glints.material.uniforms.time.value = t;
      glints.material.uniforms.pixelRatio.value = ctx.renderer.getPixelRatio();
    },
  };
}

/** A lake freezes over in frost, and any water body whose bed the surface grid marks mostly as ice. */
function isFrozen(body, sAt, look) {
  const pts = body.poly || body.pts;
  let ice = 0, n = 0;
  for (const [x, y] of pts) { n++; if (sAt(x, y) === SURFACE_ID.ice) ice++; }
  return ice / Math.max(1, n) > W.ice.from || (look.biome === 'frost' && body.kind === 'lake');
}

/** Grid over the lake outline (padded under the banks); per vertex: depth, world uv, drift. Yields per row. */
function* lakeMesh(body, cell, hAt) {
  const poly = body.poly, pad = W.pad;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell);
  const keep = new Uint8Array((nx + 1) * (ny + 1));
  const buf = { pos: [], depth: [], uv: [], flow: [], index: [], glints: [] };
  const dr = [W.drift[0] / W.tile, W.drift[1] / W.tile];
  for (let j = 0, i = 0; j <= ny; j++) {
    for (let k = 0; k <= nx; k++, i++) {
      const x = x0 + k * cell, y = y0 + j * cell;
      keep[i] = insidePolygon(poly, x, y) || polylineDist(poly, x, y, true) < pad ? 1 : 0;
      buf.pos.push(x, body.level, y);
      buf.depth.push(body.level - hAt(x, y));
      buf.uv.push(x / W.tile, y / W.tile);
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

/** Ribbon along the river centreline (padded under the banks); per vertex: depth, uv along the flow, flow direction. Yields every few points. */
function* riverMesh(body, cell, hAt) {
  const pts = body.pts, half = body.half + W.pad, cols = 10;
  const buf = { pos: [], depth: [], uv: [], flow: [], index: [], glints: [] };
  const line = [];
  let v = 0;
  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, ay] = pts[s], [bx, by] = pts[s + 1], len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.ceil(len / cell));
    for (let k = s === 0 ? 0 : 1; k <= n; k++) line.push({ x: ax + ((bx - ax) * k) / n, y: ay + ((by - ay) * k) / n, v: v + (len * k) / n });
    v += len;
  }
  const flow = W.flow / W.tile;
  for (const [i, p] of line.entries()) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, tx = (b.x - a.x) / l, ty = (b.y - a.y) / l;
    for (let c = 0; c < cols; c++) {
      const u = (c / (cols - 1)) * 2 - 1, x = p.x - ty * u * half, y = p.y + tx * u * half;
      buf.pos.push(x, body.level, y);
      buf.depth.push(body.level - hAt(x, y));
      buf.uv.push((u * half) / W.tile, p.v / W.tile);
      buf.flow.push(0, -flow, tx, ty);
    }
    if (i) for (let c = 0; c < cols - 1; c++) {
      const a0 = (i - 1) * cols + c, b0 = i * cols + c;
      buf.index.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); // faces up
    }
    if (hash2(i, 5, 11) < (GLINT.density * cell) / 100) {
      const u = (hash2(i, 6, 11) * 2 - 1) * body.half * 0.9;
      buf.glints.push(p.x - ty * u, body.level + GLINT.lift, p.y + tx * u);
    }
    if (i % 32 === 0) yield;
  }
  return buf;
}

/** Water (or ice) shading: depth colour and fade, shore foam, two flowing normal layers, rain rings, fresnel sky. */
function waterMaterial(THREE, materials, env, ice) {
  const I = W.ice, F = W.foam;
  const color = (hex) => ({ value: new THREE.Color(hex) });
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: ice ? I.rough : W.roughness, metalness: 0, transparent: !ice, depthWrite: true,
  });
  const u = {
    wDeep: color(W.deep), wShallow: color(W.shallow), wMurk: color(W.murk), wFoam: color(F.color), wIce: color(I.color), wCrack: color(I.crack),
    wNormal: { value: materials.textures.waterNormal },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, env, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>',
        '#include <common>\nattribute float wdepth;\nattribute vec2 wuv;\nattribute vec4 wflow;'
        + '\nvarying float vWDepth;\nvarying vec2 vWUv;\nvarying vec4 vWFlow;\nvarying vec3 vWPos;')
      .replace('#include <project_vertex>',
        '#include <project_vertex>\nvWDepth = wdepth;\nvWUv = wuv;\nvWFlow = wflow;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vWDepth;
        varying vec2 vWUv;
        varying vec4 vWFlow;
        varying vec3 vWPos;
        uniform vec3 wDeep, wShallow, wMurk, wFoam, wIce, wCrack;
        uniform sampler2D wNormal;
        ${GROUND_COMMON}
        #define wTime gEnv.w`)
      .replace('#include <map_fragment>', `
        float d = vWDepth;
        vec2 p = vWPos.xz;
        float near = 1.0 - smoothstep(300.0, 2600.0, length(vViewPosition));
        vec3 wc;
        float wa = 1.0, foam = 0.0;
        #ifdef ICE
          float crack = (1.0 - smoothstep(0.0, 0.025, abs(gNoise(p * 0.012) - 0.5))) + (1.0 - smoothstep(0.0, 0.02, abs(gNoise(p * 0.045 + 7.0) - 0.5))) * 0.7;
          float frost = smoothstep(0.35, 0.75, gNoise(p * 0.02 + 3.0));
          wc = mix(wIce * (0.85 + 0.25 * gNoise(p * 0.06)), wCrack, clamp(crack, 0.0, 1.0) * 0.6);
          wc = mix(wc, gSnowCol, max(frost * 0.45, 1.0 - smoothstep(0.0, 10.0, d)));
          wa = smoothstep(-2.0, 1.0, d);
        #else
          float k = smoothstep(${W.depthFade[0].toFixed(1)}, ${W.depthFade[1].toFixed(1)}, d);
          wc = mix(mix(wMurk, wShallow, smoothstep(0.0, 6.0, d)), wDeep, k);
          wa = clamp(smoothstep(-0.5, 3.0, d) * (0.55 + 0.4 * k), 0.0, 0.95);
          float fn = gNoise(p * ${F.scale.toFixed(3)} + vec2(wTime * ${F.speed.toFixed(2)}, -wTime * ${(F.speed * 0.7).toFixed(2)}));
          float fn2 = gNoise(p * ${(F.scale * 3.1).toFixed(3)} - wTime * 0.4);
          foam = (1.0 - smoothstep(0.0, ${F.width.toFixed(1)} * (0.6 + fn), d)) * smoothstep(-0.8, 0.6, d) * smoothstep(0.25, 0.65, fn2 * 0.6 + fn * 0.5) * ${F.amount.toFixed(2)};
          wc = mix(wc, wFoam, foam);
          wa = max(wa, foam);
        #endif
        diffuseColor.rgb = wc;
        diffuseColor.a = wa;`)
      .replace('#include <normal_fragment_maps>', `
        {
          vec2 t = vec2(0.0);
          #ifndef ICE
            vec2 fl = vWFlow.xy * wTime;
            vec3 n1 = texture2D(wNormal, vWUv - fl).xyz * 2.0 - 1.0;
            vec3 n2 = texture2D(wNormal, vWUv * 0.63 + vec2(0.31, 0.17) - fl * 0.6 + vec2(wTime * 0.004, 0.0)).xyz * 2.0 - 1.0;
            vec2 tn = (n1.xy + n2.xy) * ${(W.normalScale * 0.5).toFixed(3)} * (0.4 + 0.6 * near);
            vec2 along = vWFlow.zw, across = vec2(along.y, -along.x);
            t = across * tn.x + along * tn.y;
          #else
            t = (vec2(gNoise(p * 0.05), gNoise(p * 0.05 + 4.0)) - 0.5) * 0.08;
          #endif
          float rainK = 1.0;
          #ifdef ICE
            rainK = 0.0;
          #endif
          vec3 nn = normal;
          normal = gApplyNormal(nn, t, 1.0, vWPos, near * rainK);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 vv = vViewPosition * inversesqrt(max(dot(vViewPosition, vViewPosition), 1e-6));
          float f = 1.0 - clamp(dot(normal, vv), 0.0, 1.0);
          float f5 = f * f * f * f * f;
          #ifdef ICE
            totalEmissiveRadiance += gSkyRefl * (0.1 + f5) * ${I.sky.toFixed(2)};
          #else
            totalEmissiveRadiance += gSkyRefl * (0.08 + 0.92 * f5) * ${W.sky.toFixed(2)} * (1.0 - foam);
          #endif
        }`);
  };
  if (ice) mat.defines = { ICE: '' };
  mat.customProgramCacheKey = () => (ice ? 'ash-ice-v6' : 'ash-water-v6');
  return mat;
}

/** Water surface height at (x, y) from map.water (lakes by outline, rivers within half + bank), or null outside water. */
export function waterLevelAt(map, x, y, bank = 40) {
  let level = null;
  for (const w of map?.water || []) {
    const hit = w.poly ? insidePolygon(w.poly, x, y) : w.pts ? polylineDist(w.pts, x, y) <= w.half + bank : false;
    if (hit && (level === null || w.level > level)) level = w.level;
  }
  return level;
}
