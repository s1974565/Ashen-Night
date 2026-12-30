import * as swatch from '../../theme/materials.ts';
import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { SurfacePalette, GroundLayers, GroundSplat } from './splat.ts';
// The ground material: library textures per surface on the baked splat, with wetness, puddles and snow.
import { SRGBColorSpace } from 'three';
import { RENDER, SURFACE, SURFACE_ID } from '../../config/index.ts';
import { GROUND_COMMON, armLayers } from '../groundglsl.ts';
import { channels } from '../look.ts';
import { f4 } from '../sky/haze.ts';
import { GIVES_WAY, givingWay } from './aloft.ts';
import { facesGLSL } from './faces.ts';

const terrain = RENDER.terrain;
const NSURF = SURFACE.length;

/** The ground material (made once per renderer), pointed at one map's splat and the texture library. faces: whether steep ground shows its ribs, and the snow between them, to eyes high above it. growth: the looks of the swarm's growth on it, where there is any; ragged: whether its border gives way to the land of the sky from high up (the land around a river that runs out of the field meets it by itself: downriver.ts). */
export function armGround(
  ctx: RenderContext, set: GroundLayers, splat: GroundSplat, pal: SurfacePalette,
  env: Record<string, Three.IUniform<unknown>>, growth: { glow: number; gain: number } | undefined,
  ragged: boolean, faces: boolean
) {
  const mat = ctx.materials.keep('ground', () => groundMaterial(ctx.THREE, env));
  const uniforms = mat.userData.uniforms;
  uniforms.gSplatA.value = splat.tA;
  uniforms.gSplatB.value = splat.tB;
  uniforms.gSplatI.value = splat.tI;
  uniforms.gXf.value.set(...splat.xf);
  uniforms.gRagged.value = ragged ? 1 : 0;
  uniforms.gFaces.value = faces ? 1 : 0;
  uniforms.gCrag.value.setRGB(...pal[SURFACE_ID.rock].A.map((angle, index) => (angle + pal[SURFACE_ID.rock].B[index]) / 510), SRGBColorSpace);
  uniforms.gTexel.value.set(...splat.texel);
  uniforms.gPorous.value = pal.map((point) => point.porous);
  uniforms.gDetail.value = pal.map((point) => point.detail);
  armLayers(
    set, pal.map((point) => terrain.texture.layer[point.name as keyof typeof terrain.texture.layer]), 3,
    { map: uniforms.gTexA, detail: uniforms.gTexD, layer: uniforms.gLayer, scale: uniforms.gTScale, mean: uniforms.gTMean }
  );
  mat.defines = { STANDARD: '', G_SCALES: ctx.quality.groundTex || 1, ...(set ? {} : { G_NOTEX: '' }), ...(growth && { G_GROWN: '' }) };
  if (growth) uniforms.gGrown.value.set(...channels(growth.glow).map((color) => (color / 255) ** 2.2 * growth.gain));
  mat.needsUpdate = true;
  return mat;
}

/**
 * Standard material on the splat: library textures per surface (two scales against tiling, triplanar on steep ground, detail
 * normals, cavity AO) tinted by the baked palette, structural patterns (furrows, slab joints, strata), wet darkening, puddles
 * that fill the texture's hollows first with rain rings and sky reflection, snow that settles into crevices, sky sheen.
 */
function groundMaterial(THREE: typeof Three, env: Record<string, Three.IUniform<unknown>>) {
  const mat = new THREE.MeshStandardMaterial({ color: swatch.white, roughness: 1, metalness: 0, ...givingWay(THREE) });
  const FR = terrain.fieldRows, SL = terrain.slabs, GT = terrain.texture;
  const uniforms = (mat.userData.uniforms = {
    gSplatA: { value: null }, gSplatB: { value: null }, gSplatI: { value: null }, gXf: { value: new THREE.Vector4() }, gTexel: { value: new THREE.Vector2() },
    gFade: { value: new THREE.Vector2(...terrain.detailFade) }, gTexA: { value: null }, gTexD: { value: null },
    gPorous: { value: [] }, gDetail: { value: [] }, gLayer: { value: new Array(NSURF).fill(0) }, gTScale: { value: new Array(NSURF).fill(0) },
    gTMean: { value: new Float32Array(NSURF * 3).fill(1) }, gGrown: { value: new THREE.Vector3() }, gRagged: { value: 1 }, gFaces: { value: 0 }, gCrag: { value: new THREE.Color() },
  });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, env);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGPos;\nvarying vec3 vGNrm;')
      .replace('#include <project_vertex>',
        '#include <project_vertex>\nvGPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGNrm = mat3(modelMatrix) * objectNormal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGPos;
        varying vec3 vGNrm;
        uniform sampler2D gSplatA, gSplatB, gSplatI;
        uniform highp sampler2DArray gTexA, gTexD;
        uniform vec4 gXf;
        uniform vec2 gTexel, gFade;
        uniform float gRagged; // whether its border gives way to the land of the sky from high up (0, 1)
        uniform vec3 gCrag; // the bare rock's mean
        uniform float gFaces; // does steep ground show its ribs from high up (faces.ts; 0, 1)
        ${GROUND_COMMON}
        ${facesGLSL('gHash')}
        vec4 gRelief = vec4(0.0);
        float gFace = 0.0;
        // per surface: how much rain it holds, strength of the texture's normals, texture layer, tiles per unit, mean albedo
        uniform float gPorous[${NSURF}], gDetail[${NSURF}], gLayer[${NSURF}], gTScale[${NSURF}];
        uniform vec3 gTMean[${NSURF}], gGrown;
        // one surface's library texture at world xz: albedo / mean (a = height) and packed detail (normal xy, rough, ao),
        // blended across two scales by a slow noise so the tile never repeats visibly
        void gTex(int id, vec2 p, out vec4 alb, out vec4 det) {
          #ifdef G_NOTEX
            alb = vec4(1.0, 1.0, 1.0, 0.5); det = vec4(0.5, 0.5, 0.85, 1.0);
          #else
            float layer = gLayer[id], s = gTScale[id];
            alb = texture(gTexA, vec3(p * s, layer));
            det = texture(gTexD, vec3(p * s, layer));
            #if G_SCALES > 1
              float k = smoothstep(0.3, 0.7, gNoise(p * ${GT.blendNoise.toFixed(4)}));
              vec4 a2 = texture(gTexA, vec3(p * s * ${GT.second.toFixed(3)} + 0.37, layer));
              vec4 d2 = texture(gTexD, vec3(p * s * ${GT.second.toFixed(3)} + 0.37, layer));
              alb = mix(alb, a2, k * ${GT.secondMix.toFixed(2)});
              det = mix(det, d2, k * ${GT.secondMix.toFixed(2)});
            #endif
            alb.rgb = min(alb.rgb / gTMean[id], vec3(3.0));
          #endif
        }
        // per-surface structure the textures do not carry: furrows, slab joints, strata
        vec3 gPattern(int id, vec2 p, vec4 sb, float near, inout vec2 tilt, float z) {
          vec3 m = vec3(1.0);
          if (id == ${SURFACE_ID.field}) {
            float a = sb.b * 3.14159;
            vec2 across = vec2(-sin(a), cos(a));
            float s = dot(p, across) / ${FR.spacing.toFixed(1)};
            float w = sin(s * 6.2832 + gNoise(p * 0.11) * 1.5);
            m = vec3(0.8 + 0.24 * (w * 0.5 + 0.5));
            tilt += across * cos(s * 6.2832) * ${FR.depth.toFixed(2)} * near;
          } else if (id == ${SURFACE_ID.concrete} || id == ${SURFACE_ID.bridge}) {
            vec2 g = p / ${SL.size.toFixed(1)};
            vec2 f = abs(fract(g) - 0.5);
            float joint = smoothstep(0.5 - ${SL.joint.toFixed(3)}, 0.5, max(f.x, f.y));
            m = vec3(0.92 + 0.14 * gHash(floor(g))) * (1.0 - joint * 0.4 * near);
          } else if (id == ${SURFACE_ID.rock}) {
            m = vec3(mix(0.86 + 0.24 * (sin(z * 0.09 + gNoise(p * 0.11) * 3.0) * 0.5 + 0.5), 1.0, gFace));
          }
          return m;
        }`)
      .replace('#include <map_fragment>', `
        vec2 gUv = (vGPos.xz - gXf.xy) * gXf.zw;
        vec4 gA = texture2D(gSplatA, gUv);
        vec4 gB = texture2D(gSplatB, gUv);
        float gNear = 1.0 - smoothstep(gFade.x, gFade.y, length(vViewPosition));
        vec2 gJit = (vec2(gNoise(vGPos.xz * 0.31), gNoise(vGPos.xz * 0.31 + 17.0)) - 0.5) * gTexel * 2.4; // wavy, not blocky, edges
        int gId = clamp(int(texture2D(gSplatI, gUv + gJit).r * 255.0 + 0.5), 0, ${NSURF - 1});
        vec3 gN = vGNrm * inversesqrt(max(dot(vGNrm, vGNrm), 1e-8));
        vec4 gTa, gTd;
        gTex(gId, vGPos.xz, gTa, gTd);
        #if G_SCALES > 1 && !defined(G_NOTEX)
          // steep ground: side projections of the rock texture instead of a top-down smear
          float gSide = 1.0 - smoothstep(0.72, 0.9, gN.y);
          if (gSide > 0.01) {
            float rl = gLayer[${SURFACE_ID.rock}], rs = gTScale[${SURFACE_ID.rock}];
            vec2 w = gN.xz * gN.xz;
            w /= max(w.x + w.y, 1e-4);
            vec4 sx = texture(gTexA, vec3(vGPos.zy * rs, rl)), sz = texture(gTexA, vec3(vGPos.xy * rs, rl));
            vec4 sd = mix(texture(gTexD, vec3(vGPos.zy * rs, rl)), texture(gTexD, vec3(vGPos.xy * rs, rl)), w.y);
            vec4 side = mix(sx, sz, w.y);
            side.rgb = min(side.rgb / gTMean[${SURFACE_ID.rock}], vec3(3.0));
            gTa = mix(gTa, side, gSide);
            gTd = mix(gTd, vec4(0.5, 0.5, sd.b, sd.a), gSide);
          }
        #endif
        float gRough = clamp(gA.a + (gTd.b - 0.85) * 0.8, 0.03, 1.0);
        vec2 gTilt = (gTd.rg * 2.0 - 1.0) * ${GT.normal.toFixed(2)} * gDetail[gId] * gNear;
        float gHgt = gTa.a;
        vec3 gCol = gA.rgb * mix(vec3(1.0), gTa.rgb, (gNear * 0.6 + 0.4) * ${GT.albedo.toFixed(2)}) * mix(1.0, gTd.a, ${GT.ao.toFixed(2)});
        gFace = gFaces * hzH.w * (1.0 - smoothstep(${f4(terrain.faces.level[1])}, ${f4(terrain.faces.level[0])}, gN.y));
        if (gFace > 0.0) {
          gRelief = faceRelief(vGPos, gN, length(vViewPosition) * ${f4(RENDER.sky.capital.pixel)});
          gCol = mix(gCol, mix(mix(gCol, gCrag, ${f4(terrain.faces.plain)}) * faceShade(gRelief.w), vec3(${new THREE.Color(terrain.far.downriver.paint.snow).toArray().map(f4).join(', ')}) * faceDim(gN.y), faceSnow(gRelief.w, gN.y)), gFace);
        }
        gCol *= gPattern(gId, vGPos.xz, gB, gNear, gTilt, vGPos.y);
        gCol *= mix(${(1 - GT.macro).toFixed(3)}, ${(1 + GT.macro).toFixed(3)}, gNoise(vGPos.xz * ${GT.macroScale.toFixed(4)}) * 0.6 + gNoise(vGPos.xz * ${(GT.macroScale * 3.1).toFixed(4)}) * 0.4);
        // rain: porous ground darkens and turns glossy (hollows first); puddles fill the texture's low spots first
        float gWet = gEnv.x * gPorous[gId] * mix(1.0, 1.25 - gHgt * 0.5, gEnv.x);
        float gPud = 0.0;
        if (gEnv.x > 0.01) {
          float pn = gNoise(vGPos.xz * ${terrain.puddle.noise.toFixed(4)}) * 0.65 + gNoise(vGPos.xz * ${(terrain.puddle.noise * 3.3).toFixed(4)}) * 0.35;
          gPud = smoothstep(0.58, 0.68, gB.r * 0.85 + pn * 0.6 - (1.0 - gEnv.x) * 0.7 + (0.5 - gHgt) * ${GT.puddleHeight.toFixed(2)}) * gPorous[gId];
        }
        gWet = clamp(gWet, 0.0, 1.0);
        gCol *= (1.0 - ${GT.wetDark.toFixed(2)} * gWet) * (1.0 - 0.3 * gPud);
        gRough = mix(gRough, 0.42, gWet * 0.8);
        gRough = mix(gRough, 0.03, gPud);
        // snow settles on flat ground with capacity, into the crevices first
        float gSnow = 0.0;
        if (gEnv.y > 0.01) {
          float gLie = gEnv.y * gB.g + (gNoise(vGPos.xz * 0.018) - 0.5) * 0.45 + (gN.y - 0.92) * 3.0;
          if (gAsh > 0.0) gLie += (gNoise(vGPos.xz * 0.085) - 0.5) * 0.16 + (gNoise(vGPos.xz * 0.31) - 0.5) * 0.05;
          gSnow = smoothstep(0.32, 0.6, gLie + (0.5 - gHgt) * (gAsh > 0.0 ? 0.07 : 0.25));
          gCol = mix(gCol, gSnowCol * (0.9 + 0.1 * gNoise(vGPos.xz * 0.2)), gSnow);
          gRough = mix(gRough, gAsh > 0.0 ? 0.96 : 0.7, gSnow);
          gPud *= 1.0 - gSnow;
          gTilt *= 1.0 - gSnow * 0.75;
          if (gAsh > 0.0) { // it lies thick: its edges and hollows stand out from the ground
            vec2 ex = dFdx(vGPos.xz), ey = dFdy(vGPos.xz);
            float deep = smoothstep(0.32, 0.66, gLie), hx = dFdx(deep), hy = dFdy(deep), dt = ex.x * ey.y - ex.y * ey.x;
            vec2 rise = abs(dt) > 1e-6 ? vec2(hx * ey.y - hy * ex.y, hy * ex.x - hx * ey.x) / dt : vec2(0.0);
            gTilt -= clamp(rise * gAsh, -0.8, 0.8) * gNear;
          }
        }
        diffuseColor.rgb *= gCol;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, 0.03, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // a water film smooths the grit: wet ground keeps less of the detail tilt; puddles go flat with rain rings
        normal = gApplyNormal(normal, gTilt * (1.0 - gWet * 0.6), gPud, vGPos, gNear);
        if (gFace > 0.0) normal = normalize(normal + (viewMatrix * vec4(gRelief.xyz * gFace, 0.0)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += gSheen(normal, vViewPosition, gPud, gWet);
        #ifdef G_GROWN
          totalEmissiveRadiance += gGrown * gB.b * gB.b * (0.7 + 0.3 * sin(gEnv.w * 0.8 + gNoise(vGPos.xz * 0.004) * 12.0));
        #endif
        {
          vec3 gV = vViewPosition * inversesqrt(max(dot(vViewPosition, vViewPosition), 1e-6));
          // glitter on fresh snow: sparse view-dependent glints, close by only (far away they would just be noise)
          float gSpark = step(0.994, gHash(floor(vGPos.xz * 1.7) + floor(gV.xz * 6.0))) * max(gAsh > 0.0 ? 0.0 : gSnow, float(gId == ${SURFACE_ID.snow}));
          totalEmissiveRadiance += gSnowCol * gSpark * 0.25 * (1.0 - smoothstep(60.0, 260.0, length(vViewPosition)));
        }`)
      .replace('void main() {', `${GIVES_WAY}\nvoid main() {`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        vec2 gRim = min(vGPos.xz - gXf.xy, gXf.xy + 1.0 / gXf.zw - vGPos.xz);
        gl_FragColor = vec4(gl_FragColor.rgb, 1.0) * (1.0 - gRagged * givesWay(vGPos.xz, -min(gRim.x, gRim.y)));`);
  };
  mat.customProgramCacheKey = () => 'ash-ground-v8';
  return mat;
}
