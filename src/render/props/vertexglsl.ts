// Vertex side of the prop shader: wind sway and destruction (crumble, topple, burst, rubble rising) from the state texture.
import { PROPS } from '../../config/index.ts';
import { glslFloat } from './commonglsl.ts';
import { FACE_SPAN, MODE, PARAM_SPAN, PAT, STATE_W, SWAY_FIRST, SWAY_LAST, SWAY_STEPS, TEXELS } from './patterns.ts';

export function vertexPars() {
  const collapse = PROPS.collapse;
  return /* glsl */`
uniform highp sampler2D uPState;
uniform float uPTime;
uniform vec2 uPWind;
attribute vec4 aMat;
attribute vec2 aUv;
#ifdef USE_INSTANCING
attribute float aIPid;
#endif
#ifndef P_DEPTH
varying vec3 vPW; varying vec3 vPN; varying vec4 vPS; varying vec3 vPHeat;
#endif
#if !defined(P_DEPTH) || defined(P_CUTOUT)
varying vec2 vPUv; varying vec4 vPMat; varying vec3 vPRM;
#endif
vec4 pS0; vec4 pS1; vec4 pS2; float pPat; float pPid; float pPrm; float pLayer;
mat3 pR = mat3(1.0);
vec4 pFetch(int i) { return texelFetch(uPState, ivec2(i % ${STATE_W}, i / ${STATE_W}), 0); }
mat3 pAxisRot(vec3 k, float a) {
  float c = cos(a), s = sin(a), t = 1.0 - c;
  return mat3(t * k.x * k.x + c, t * k.x * k.y + s * k.z, t * k.x * k.z - s * k.y,
              t * k.x * k.y - s * k.z, t * k.y * k.y + c, t * k.y * k.z + s * k.x,
              t * k.x * k.z + s * k.y, t * k.y * k.z - s * k.x, t * k.z * k.z + c);
}
vec3 pDeform(vec3 w) {
  vec3 piv = pS0.xyz;
  float H = max(pS0.w, 1.0);
  if (pPat >= ${SWAY_FIRST}.0 && pPat <= ${SWAY_LAST}.0 && pPrm > 0.0) {
    float hn = clamp((w.y - piv.y) / H, 0.0, 1.4);
    float ph = piv.x * 0.013 + piv.z * 0.017;
    float gust = (0.55 + 0.45 * sin(uPTime * 1.3 + ph)) * (0.8 + 0.2 * sin(uPTime * 3.7 + ph * 2.0));
    float amp = pPrm / ${SWAY_STEPS}.0 * hn * hn;
    float wm = abs(uPWind.x) + abs(uPWind.y);
    w.xz += uPWind * amp * gust;
    w.xz += vec2(sin(uPTime * 7.0 + w.y * 0.2 + ph), cos(uPTime * 6.3 + w.x * 0.1)) * amp * 0.08 * wm;
    if (pPat == ${PAT.leaf}.0 || pPat == ${PAT.needle}.0) w.y += sin(uPTime * 11.0 + dot(w, vec3(0.37, 0.21, 0.29))) * 0.25 * min(amp, 3.0) * (0.3 + wm);
  }
  float st = pS1.x;
  if (st < -0.5) return w;
  float t = uPTime - st;
  int mode = int(pS1.y + 0.5);
  vec3 d = vec3(cos(pS1.z), 0.0, sin(pS1.z));
  vec3 axis = vec3(d.z, 0.0, -d.x);
  vec3 rel = w - piv;
  float dur = max(pS2.y, 0.05);
  if (mode == ${MODE.appear}) {
    float k = clamp(t / dur, 0.0, 1.0);
    float e = 1.0 - (1.0 - k) * (1.0 - k);
    rel.y = rel.y * (0.2 + 0.8 * e) - (1.0 - e) * (18.0 + H * 0.4);
    return piv + rel;
  }
  if (t < 0.0) return w;
  if (mode == ${MODE.crumble}) {
    float k = t / dur;
    if (k >= 1.0) return piv - vec3(0.0, 600.0, 0.0);
    float e = k * k;
    float hn = clamp(rel.y / H, 0.0, 1.0);
    float sh = (1.0 - k) * ${glslFloat(collapse.crumble.shake)} * hn;
    rel.xz += vec2(sin(t * 53.0 + rel.y * 0.3), cos(t * 47.0 + rel.y * 0.2)) * sh;
    pR = pAxisRot(axis, e * pS2.z);
    rel = pR * rel;
    vec3 cell = floor((w - piv) / 16.0);
    float j = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    rel.xz += rel.xz * e * hn * (${glslFloat(collapse.crumble.spread)} + j * 0.3);
    rel.y = rel.y * (1.0 - 0.5 * e) - e * (H * 0.8 + 14.0) - j * e * 12.0;
    return piv + rel;
  }
  if (mode == ${MODE.topple}) {
    float k = clamp(t / dur, 0.0, 1.0);
    float ang = k * k * 1.5;
    if (t > dur) { float b = t - dur; ang = 1.5 + 0.05 * exp(-b * 5.0) * sin(b * 18.0); }
    pR = pAxisRot(axis, ang);
    rel = pR * rel;
    float s = t - dur - pS2.w;
    if (s > 0.0) {
      if (s > ${glslFloat(collapse.topple.sink)}) return piv - vec3(0.0, 600.0, 0.0);
      rel.y -= s * s * (H * 0.05 + 8.0);
    }
    return piv + rel;
  }
  if (mode == ${MODE.burst}) {
    float k = clamp(t / dur, 0.0, 1.0);
    pR = pAxisRot(axis, smoothstep(0.0, 1.0, k) * pS2.z);
    rel = pR * rel;
    rel.y += sin(k * 3.14159) * ${glslFloat(collapse.burst.hop)} * (1.0 - 0.4 * k) - k * 2.0;
    return piv + rel;
  }
  return w;
}
vec3 pToLinear(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
`;
}

export const STATE_FETCH = /* glsl */`
vec4 pMat = floor(aMat * 65535.0 + 0.5);
#ifdef USE_INSTANCING
pPid = aIPid;
#else
pPid = pMat.x;
#endif
int pI = int(pPid + 0.5) * ${TEXELS};
pS0 = pFetch(pI); pS1 = pFetch(pI + 1); pS2 = pFetch(pI + 2);
pPat = floor(pMat.y / ${FACE_SPAN}.0);
pLayer = floor(pMat.z / ${PARAM_SPAN}.0);
pPrm = pMat.z - pLayer * ${PARAM_SPAN}.0;
`;

export const PROJECT_VERTEX = /* glsl */`
vec4 pW4 = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
pW4 = instanceMatrix * pW4;
#endif
pW4 = modelMatrix * pW4;
pW4.xyz = pDeform(pW4.xyz);
vec4 mvPosition = viewMatrix * pW4;
gl_Position = projectionMatrix * mvPosition;
#ifndef P_DEPTH
vec3 pWN = objectNormal;
#ifdef USE_INSTANCING
pWN = mat3(instanceMatrix) * pWN;
#endif
pWN = pR * (mat3(modelMatrix) * pWN);
vPN = pWN;
vNormal = normalize(mat3(viewMatrix) * (pR * (transpose(mat3(viewMatrix)) * vNormal)));
vPW = pW4.xyz;
vPS = vec4(pS1.w, uPTime - pS2.x, pS0.y, pPid);
// how hot it is (0 to 1), how far round toward its vent, how high up
vPHeat = vec3(0.0);
if (int(pS1.y + 0.5) == ${MODE.crumble} && pS2.w > 0.0) {
  vec3 pFrom = pW4.xyz - pS0.xyz;
  vPHeat = vec3(clamp(1.0 + (uPTime - pS1.x) / pS2.w, 0.0, 1.0), 0.5 + 0.5 * dot(pFrom.xz / max(length(pFrom.xz), 1.0), vec2(cos(pS1.z), sin(pS1.z))), pFrom.y / max(pS0.w, 1.0));
}
#endif
#if !defined(P_DEPTH) || defined(P_CUTOUT)
vPUv = aUv;
float pRM = pMat.w;
float pRough = floor(pRM / 256.0);
float pLow = pRM - pRough * 256.0;
vPRM = vec3(pRough / 255.0, mod(pLow, 128.0) / 127.0, pLayer);
#ifdef P_DEPTH
vPMat = vec4(pPat, pMat.y - pPat * ${FACE_SPAN}.0, pPrm, fract(pPid * 0.618));
#else
vPMat = vec4(pPat, pMat.y - pPat * ${FACE_SPAN}.0, pPrm, vColor.a);
#endif
#endif
`;

export const COLOR_VERTEX = /* glsl */`
vColor = vec4(color);
vColor.rgb = pToLinear(vColor.rgb);
#ifdef USE_INSTANCING_COLOR
if (mod(pMat.w, 256.0) >= 128.0) vColor.rgb *= instanceColor.rgb; // instance colours are already linear
#endif
`;
