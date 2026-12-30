import * as swatch from '../../theme/materials.ts';
import type * as Three from 'three';
import type { MaterialLibrary } from '../types.ts';
// How water and ice look: one standard material with its own colour, ripples and mirror image (sky, haze, the lit dam, the lamps on the banks).
import { Color, Vector3, Vector4 } from 'three';
import { PROPS, RENDER } from '../../config/index.ts';
import { DEPTH_SHARE, GROUND_COMMON } from '../groundglsl.ts';

const water = RENDER.water, most = water.lamps.most;
/** Uniforms of what stands in it: the lamps, and the dam [x, z, half its width, height], 0 without one. */
export const MIRRORED = {
  wLampAt: { value: Array.from({ length: most }, () => new Vector3()) },
  wLampCol: { value: Array.from({ length: most }, () => new Color()) },
  wLight: { value: new Color(PROPS.dam.light.color) },
  wDam: { value: new Vector4() },
};

/** Water (or ice) shading: depth colour and fade, shore foam, two flowing normal layers, rain rings, fresnel sky. */
export function waterMaterial(THREE: typeof Three, materials: MaterialLibrary, env: Record<string, Three.IUniform<unknown>>, ice: boolean, far?: boolean) {
  const localIce = water.ice, foam = water.foam;
  const color = (hex: number) => ({ value: new THREE.Color(hex) });
  const mat = new THREE.MeshStandardMaterial({
    color: swatch.white, roughness: ice ? localIce.rough : water.roughness, metalness: 0, transparent: !ice, depthWrite: true,
  });
  const uniforms = {
    wDeep: color(water.deep), wShallow: color(water.shallow), wMurk: color(water.murk), wFoam: color(foam.color), wIce: color(localIce.color), wCrack: color(localIce.crack),
    wNormal: { value: materials.textures.waterNormal },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, env, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>',
        '#include <common>\nattribute float wdepth;\nattribute vec2 wuv;\nattribute vec4 wflow;\nattribute float wwild;'
        + '\nvarying float vWDepth;\nvarying vec2 vWUv;\nvarying vec4 vWFlow;\nvarying vec3 vWPos;\nvarying float vWWild, vWEnd;')
      .replace('#include <project_vertex>',
        `#include <project_vertex>\nvWDepth = wdepth;\nvWUv = wuv;\nvWFlow = wflow;\nvWWild = wwild;\nvWEnd = ${DEPTH_SHARE};\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vWDepth;
        varying vec2 vWUv;
        varying vec4 vWFlow;
        varying vec3 vWPos;
        varying float vWWild, vWEnd;
        uniform vec3 wDeep, wShallow, wMurk, wFoam, wIce, wCrack;
        uniform sampler2D wNormal;
        uniform vec3 wLampAt[${most}], wLampCol[${most}], wLight;
        uniform vec4 wDam;
        vec3 wNow = vec3(0.0, 1.0, 0.0); // its normal in the world
        ${GROUND_COMMON}
        #define wTime gEnv.w`)
      .replace('#include <map_fragment>', `
        float d = vWDepth;
        vec2 p = vWPos.xz;
        float near = 1.0 - smoothstep(300.0, 2600.0, length(vViewPosition)), coarse = max(length(dFdx(vWUv)), length(dFdy(vWUv))) * ${water.tile.toFixed(1)}; // units to a pixel
        vec3 wc;
        float wa = 1.0, foam = 0.0;
        #ifdef ICE
          float crack = (1.0 - smoothstep(0.0, 0.025, abs(gNoise(p * 0.012) - 0.5))) + (1.0 - smoothstep(0.0, 0.02, abs(gNoise(p * 0.045 + 7.0) - 0.5))) * 0.7;
          float frost = smoothstep(0.35, 0.75, gNoise(p * 0.02 + 3.0));
          wc = mix(wIce * (0.85 + 0.25 * gNoise(p * 0.06)), wCrack, clamp(crack, 0.0, 1.0) * 0.6);
          wc = mix(wc, gSnowCol, max(frost * 0.45, 1.0 - smoothstep(0.0, 10.0, d)));
          wa = smoothstep(-2.0, 1.0, d);
        #else
          float k = smoothstep(${water.depthFade[0].toFixed(1)}, ${water.depthFade[1].toFixed(1)}, d);
          wc = mix(mix(wMurk, wShallow, smoothstep(0.0, 6.0, d)), wDeep, k);
          wa = clamp(smoothstep(-0.5, 3.0, d) * (0.55 + 0.4 * k), 0.0, 0.95);
          float fn = gNoise(p * ${foam.scale.toFixed(3)} + vec2(wTime * ${foam.speed.toFixed(2)}, -wTime * ${(foam.speed * 0.7).toFixed(2)}));
          float fn2 = gNoise(p * ${(foam.scale * 3.1).toFixed(3)} - wTime * 0.4);
          foam = (1.0 - smoothstep(0.0, ${foam.width.toFixed(1)} * (0.6 + fn), d)) * smoothstep(-0.8, 0.6, d) * smoothstep(0.25, 0.65, fn2 * 0.6 + fn * 0.5) * ${foam.amount.toFixed(2)};
          if (vWWild > 0.0) { // white water: streaks that run with it, and where it is wildest nothing else
            vec2 q = vWUv * ${water.tile.toFixed(1)} + vec2(0.0, wTime * ${(water.flow * foam.wild.speed).toFixed(1)});
            float s1 = gNoise(q * vec2(${foam.wild.scale.map((offset) => offset.toFixed(4)).join(', ')})), s2 = gNoise(q * vec2(${foam.wild.scale.map((offset) => (offset * 2.7).toFixed(4)).join(', ')}) + 7.0), s3 = gNoise(q * 0.11 + 3.0);
            float s4 = gNoise(q * vec2(0.31, 0.05) + 11.0), sum = s1 * 0.3 + s2 * 0.34 + s3 * 0.16 + s4 * 0.2, from = mix(0.63, 0.3, vWWild);
            float fine = smoothstep(2.5, 9.0, coarse); // from far up its streaks are finer than a pixel
            float white = mix(smoothstep(from, from + mix(0.07, 0.3, vWWild), sum), mix(0.06, 0.65, vWWild), fine) * smoothstep(-0.5, 5.0, d);
            foam = max(foam, white * (0.45 + 0.5 * vWWild));
          }
          wc = mix(wc, wFoam, foam);
          wa = max(wa, foam);
        #endif
        diffuseColor.rgb = wc;
        #ifdef FAR
          wa *= mix(1.0 - smoothstep(${water.far.low.map((offset) => offset.toFixed(1)).join(', ')}, -vWPos.z), 1.0 - smoothstep(${RENDER.terrain.far.downriver.sight.map((offset) => offset.toFixed(2)).join(', ')}, vWEnd), hzH.w); // from the ground the mountains on the horizon stand before it
        #endif
        diffuseColor.a = wa;`)
      .replace('#include <normal_fragment_maps>', `
        {
          vec2 t = vec2(0.0);
          #ifndef ICE
            vec2 fl = vWFlow.xy * wTime;
            vec3 n1 = texture2D(wNormal, vWUv - fl).xyz * 2.0 - 1.0;
            vec3 n2 = texture2D(wNormal, vWUv * 0.63 + vec2(0.31, 0.17) - fl * 0.6 + vec2(wTime * 0.004, 0.0)).xyz * 2.0 - 1.0;
            vec2 tn = (n1.xy + n2.xy) * ${(water.normalScale * 0.5).toFixed(3)} * (0.4 + 0.6 * near);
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
          #ifdef FAR
            wNow = vec3(0.0, 1.0, 0.0);
          #else // what it mirrors is broken up by ripples that run with it
            vec2 rp = vWUv * ${water.tile.toFixed(1)} + vec2(0.0, wTime * ${(water.flow * 1.4).toFixed(1)});
            vec2 rip = vec2(gNoise(rp * 0.09) + 0.6 * gNoise(rp * 0.23 + 5.0) - 0.8, gNoise(rp * vec2(0.05, 0.14) + 9.0) + 0.6 * gNoise(rp * vec2(0.12, 0.33) + 2.0) - 0.8);
            wNow = normalize(vec3(-t.x * 0.4 + ${water.ripple.toFixed(3)} * rip.x, 1.0, -t.y * 0.4 + ${water.ripple.toFixed(3)} * rip.y));
          #endif
          normal = gApplyNormal(nn, t, 1.0, vWPos, near * rainK);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 vv = vViewPosition * inversesqrt(max(dot(vViewPosition, vViewPosition), 1e-6));
          float f = 1.0 - clamp(dot(normal, vv), 0.0, 1.0);
          float f5 = f * f * f * f * f;
          #ifdef ICE
            totalEmissiveRadiance += gSkyRefl * (0.1 + f5) * ${localIce.sky.toFixed(2)};
          #else
            totalEmissiveRadiance += gSkyRefl * (0.08 + 0.92 * f5) * ${water.sky.toFixed(2)} * (1.0 - foam);
            vec3 to = normalize(cameraPosition - vWPos), back = reflect(-to, wNow);
            float seen = 0.03 + 0.97 * pow(1.0 - max(dot(wNow, to), 0.0), 5.0);
            vec3 mirrored = ashHaze(normalize(vec3(back.x, max(back.y, 0.02), back.z)), fogColor) * vec3(${water.cool.join(', ')}) + vec3(${water.sheen.join(', ')});
            totalEmissiveRadiance += wFoam * foam * ${foam.shine.toFixed(3)} * (0.55 + 0.45 * vWWild);
            float way = (wDam.y - vWPos.z) / (abs(back.z) < 1e-3 ? 1e-3 : back.z), across = vWPos.x + back.x * way - wDam.x, up = back.y * way;
            if (wDam.w > 0.0 && way > 0.0) { // the lit face of the dam, with what falls down it
              float on = (1.0 - smoothstep(wDam.z * 0.5, wDam.z, abs(across))) * (1.0 - smoothstep(wDam.w * 0.4, wDam.w, up));
              mirrored = mix(mirrored, wLight * (0.35 + 0.9 * smoothstep(0.45, 0.8, gNoise(vec2(across * 0.004, 3.0)))) * (0.35 + 0.65 * exp(-max(up, 0.0) / 900.0)), on * exp(-way / 7000.0));
            }
            totalEmissiveRadiance += mirrored * seen * ${water.mirror.toFixed(2)} * (1.0 - foam);
            #ifdef FAR
              totalEmissiveRadiance += (vWPos.z > 0.0 ? 1.0 : smoothstep(${water.far.open.map((offset) => offset.toFixed(1)).join(', ')}, -vWPos.z)) * (gSkyRefl * 0.3 + ashHaze(normalize(vec3(-to.x, 0.05, -to.z)), fogColor) * 0.22);
            #else
            for (int i = 0; i < ${most}; i++) { // the lamps on its banks stand in it as long streaks
              vec3 l = wLampAt[i] - vWPos;
              float r2 = dot(l, l);
              vec3 h = normalize(l * inversesqrt(r2) + to);
              vec2 off = h.xz / max(h.y, 0.05) + wNow.xz / wNow.y;
              totalEmissiveRadiance += wLampCol[i] * exp(-dot(off, off) * ${water.lamps.sharp.toFixed(1)}) * (0.12 + seen) * (1.0 - 0.7 * foam) / (1.0 + r2 * ${water.lamps.fall.toExponential(2)});
            }
            #endif
          #endif
        }`);
  };
  if (ice) mat.defines = { ICE: '' };
  if (far) mat.defines = { FAR: '' };
  mat.customProgramCacheKey = () => (ice ? 'ash-ice-v7' : far ? 'ash-water-far-v3' : 'ash-water-v9');
  return mat;
}
