// The ground material: library textures per surface on the baked splat, with wetness, puddles and snow.
import { RENDER, SURFACE, SURFACE_ID } from '../../config/index.js';
import { GROUND_COMMON, armLayers } from '../groundglsl.js';

const T = RENDER.terrain;
const NSURF = SURFACE.length;

/** The ground material (made once per renderer), pointed at one map's splat and the texture library. */
export function armGround(ctx, set, splat, pal, env) {
  const mat = ctx.materials.keep('ground', () => groundMaterial(ctx.THREE, env));
  const u = mat.userData.uniforms;
  u.gSplatA.value = splat.tA;
  u.gSplatB.value = splat.tB;
  u.gSplatI.value = splat.tI;
  u.gXf.value.set(...splat.xf);
  u.gTexel.value.set(...splat.texel);
  u.gPorous.value = pal.map((p) => p.porous);
  u.gDetail.value = pal.map((p) => p.detail);
  armLayers(set, pal.map((p) => T.texture.layer[p.name]), 3, { map: u.gTexA, detail: u.gTexD, layer: u.gLayer, scale: u.gTScale, mean: u.gTMean });
  mat.defines = { STANDARD: '', G_SCALES: ctx.quality.groundTex || 1, ...(set ? {} : { G_NOTEX: '' }) };
  mat.needsUpdate = true;
  return mat;
}

/**
 * Standard material on the splat: library textures per surface (two scales against tiling, triplanar on steep ground, detail
 * normals, cavity AO) tinted by the baked palette, structural patterns (furrows, slab joints, strata), wet darkening, puddles
 * that fill the texture's hollows first with rain rings and sky reflection, snow that settles into crevices, sky sheen.
 */
function groundMaterial(THREE, env) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  const FR = T.fieldRows, SL = T.slabs, GT = T.texture;
  const uniforms = (mat.userData.uniforms = {
    gSplatA: { value: null }, gSplatB: { value: null }, gSplatI: { value: null }, gXf: { value: new THREE.Vector4() }, gTexel: { value: new THREE.Vector2() },
    gFade: { value: new THREE.Vector2(...T.detailFade) }, gTexA: { value: null }, gTexD: { value: null },
    gPorous: { value: [] }, gDetail: { value: [] }, gLayer: { value: new Array(NSURF).fill(0) }, gTScale: { value: new Array(NSURF).fill(0) },
    gTMean: { value: new Float32Array(NSURF * 3).fill(1) },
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
        ${GROUND_COMMON}
        // per surface: how much rain it holds, strength of the texture's normals, texture layer, tiles per unit, mean albedo
        uniform float gPorous[${NSURF}], gDetail[${NSURF}], gLayer[${NSURF}], gTScale[${NSURF}];
        uniform vec3 gTMean[${NSURF}];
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
            m = vec3(0.86 + 0.24 * (sin(z * 0.09 + gNoise(p * 0.11) * 3.0) * 0.5 + 0.5));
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
        gCol *= gPattern(gId, vGPos.xz, gB, gNear, gTilt, vGPos.y);
        gCol *= mix(${(1 - GT.macro).toFixed(3)}, ${(1 + GT.macro).toFixed(3)}, gNoise(vGPos.xz * ${GT.macroScale.toFixed(4)}) * 0.6 + gNoise(vGPos.xz * ${(GT.macroScale * 3.1).toFixed(4)}) * 0.4);
        // rain: porous ground darkens and turns glossy (hollows first); puddles fill the texture's low spots first
        float gWet = gEnv.x * gPorous[gId] * mix(1.0, 1.25 - gHgt * 0.5, gEnv.x);
        float gPud = 0.0;
        if (gEnv.x > 0.01) {
          float pn = gNoise(vGPos.xz * ${T.puddle.noise.toFixed(4)}) * 0.65 + gNoise(vGPos.xz * ${(T.puddle.noise * 3.3).toFixed(4)}) * 0.35;
          gPud = smoothstep(0.58, 0.68, gB.r * 0.85 + pn * 0.6 - (1.0 - gEnv.x) * 0.7 + (0.5 - gHgt) * ${GT.puddleHeight.toFixed(2)}) * gPorous[gId];
        }
        gWet = clamp(gWet, 0.0, 1.0);
        gCol *= (1.0 - ${GT.wetDark.toFixed(2)} * gWet) * (1.0 - 0.3 * gPud);
        gRough = mix(gRough, 0.42, gWet * 0.8);
        gRough = mix(gRough, 0.03, gPud);
        // snow settles on flat ground with capacity, into the crevices first
        float gSnow = 0.0;
        if (gEnv.y > 0.01) {
          gSnow = smoothstep(0.32, 0.6, gEnv.y * gB.g + (gNoise(vGPos.xz * 0.018) - 0.5) * 0.45 + (gN.y - 0.92) * 3.0 + (0.5 - gHgt) * 0.25);
          gCol = mix(gCol, gSnowCol * (0.9 + 0.1 * gNoise(vGPos.xz * 0.2)), gSnow);
          gRough = mix(gRough, 0.7, gSnow);
          gPud *= 1.0 - gSnow;
          gTilt *= 1.0 - gSnow * 0.75;
        }
        diffuseColor.rgb *= gCol;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, 0.03, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // a water film smooths the grit: wet ground keeps less of the detail tilt; puddles go flat with rain rings
        normal = gApplyNormal(normal, gTilt * (1.0 - gWet * 0.6), gPud, vGPos, gNear);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += gSheen(normal, vViewPosition, gPud, gWet);
        {
          vec3 gV = vViewPosition * inversesqrt(max(dot(vViewPosition, vViewPosition), 1e-6));
          // glitter on fresh snow: sparse view-dependent glints, close by only (far away they would just be noise)
          float gSpark = step(0.994, gHash(floor(vGPos.xz * 1.7) + floor(gV.xz * 6.0))) * max(gSnow, float(gId == ${SURFACE_ID.snow}));
          totalEmissiveRadiance += gSnowCol * gSpark * 0.25 * (1.0 - smoothstep(60.0, 260.0, length(vViewPosition)));
        }`);
  };
  mat.customProgramCacheKey = () => 'ash-ground-v6';
  return mat;
}
