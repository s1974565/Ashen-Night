import type * as Three from 'three';
// The ground of the land around the dam's valley (downriver.ts): snow on all that is not steep, rock in the faces and in worn patches as inside the field, decided per pixel, so that no line shows where the field's own ground ends.
import { RENDER } from '../../config/index.ts';
import { DEPTH_SHARE, hashGLSL } from '../groundglsl.ts';
import { f4 } from '../sky/haze.ts';
import { facesGLSL } from './faces.ts';

const terrain = RENDER.terrain, far = terrain.far, downriver = far.downriver, paint = downriver.paint, range = (radius: readonly number[]) => radius.map(f4).join(', ');

/** Vertex colours are the bare rock; `textured` with the library's rock and snow (userData.uniforms, layers 1 and 2 of three). From high above it gives way to the land that the sky draws, like the other far land. */
export function snowlandMaterial(THREE: typeof Three, textured: boolean | null) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const uniforms = (mat.userData.uniforms = {
    gTexA: { value: null }, gTexD: { value: null }, fLayer: { value: [0, 0, 0] }, fScale: { value: [1, 1, 1] }, fMean: { value: new Float32Array(9) }, fSnow: { value: new THREE.Color(paint.snow) },
  });
  mat.defines = { STANDARD: '', ...(textured && { TEXTURED: '' }) };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 fmix;\nvarying float vFOff, vFWet, vFEnd;\nvarying vec3 vFPos, vFNrm;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\nvFOff = fmix.z;\nvFWet = fmix.x;\nvFPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvFNrm = objectNormal;\nvFEnd = ${DEPTH_SHARE};`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vFOff, vFWet, vFEnd;
        varying vec3 vFPos, vFNrm;
        uniform vec3 fSnow;
        ${hashGLSL('fHash')}
        float fNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
          return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), u.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        ${facesGLSL('fHash')}
        vec4 fRelief = vec4(0.0);
        float fFace = 0.0;
        #ifdef TEXTURED
          uniform highp sampler2DArray gTexA, gTexD;
          uniform float fLayer[3], fScale[3];
          uniform vec3 fMean[3];
          vec3 farTex(int k, vec2 at) { return min(texture(gTexA, vec3(at * fScale[k], fLayer[k])).rgb / fMean[k], vec3(3.0)); }
        #else
          vec3 farTex(int k, vec2 at) { return vec3(1.0); }
        #endif`)
      .replace('#include <color_fragment>', `
        vec3 fN = abs(normalize(vFNrm)); // its triangles look down
        vec2 at = vFPos.xz, w = fN.xz * fN.xz / max(1.0 - fN.y * fN.y, 1e-4);
        float n = fNoise(at / ${f4(paint.scale)}) * 0.5 + fNoise(at / ${f4(paint.scale / 2.9)}) * 0.3 + fNoise(at / ${f4(paint.scale / 9.7)}) * 0.2, steep = (1.0 - smoothstep(${range(paint.top)}, fN.y));
        // faces take their rock from the side, or it would run down them in streaks
        fFace = hzH.w * (1.0 - smoothstep(${range([terrain.faces.level[1], terrain.faces.level[0]])}, fN.y - ${f4(paint.thin * 0.5)}));
        if (fFace > 0.0) fRelief = faceRelief(vFPos, fN, length(vViewPosition) * ${f4(RENDER.sky.capital.pixel)});
        vec3 rock = vColor.rgb * mix(vec3(1.0), mix(farTex(1, at), mix(farTex(1, vFPos.zy), farTex(1, vFPos.xy), w.y), steep), ${f4(far.texture.amount)}) * mix(0.86 + 0.24 * (sin(vFPos.y * 0.09 + fNoise(at * 0.11) * 3.0) * 0.5 + 0.5), faceShade(fRelief.w), fFace);
        vec3 snow = fSnow * mix(vec3(1.0), farTex(2, at), ${f4(far.texture.amount * 0.5)});
        float worn = smoothstep(${range(paint.worn)}, n) * (1.0 - smoothstep(${range(paint.fades)}, vFOff));
        float lies = smoothstep(${range(paint.level)}, fN.y + (n - 0.5) * ${f4(paint.ragged)}) * (1.0 - worn * ${f4(paint.bare)}) * (1.0 - smoothstep(0.35, 0.75, vFWet + (n - 0.5) * 0.8));
        diffuseColor.rgb = mix(rock, snow * mix(1.0, faceDim(fN.y), hzH.w), mix(lies, faceSnow(fRelief.w, fN.y - ${f4(paint.thin)}), fFace));`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (fFace > 0.0) normal = normalize(normal + (viewMatrix * vec4(fRelief.xyz * fFace, 0.0)).xyz);')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb, 1.0) * (1.0 - hzH.w * max(smoothstep(${range(downriver.gives)}, vFOff + ${f4(downriver.gives[0])} * (n - 0.5)) * (1.0 - smoothstep(${range(downriver.high)}, vFPos.y)), smoothstep(${range(downriver.sight)}, vFEnd + 0.1 * (n - 0.5))));`);
  };
  mat.customProgramCacheKey = () => `ash-snowland-v2${textured ? '' : '-plain'}`;
  return mat;
}
