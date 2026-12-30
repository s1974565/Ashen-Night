// Vertex animation and surface shading of units, patched into three.js's built-in materials.
// Shader safety: no pow of negatives, no normalize of a possibly zero vector, no division by zero, sqrt clamped.

import type { Uniforms } from '../effects/toolkit.ts';
import { BELT } from '../../models/kit.ts';
import { BELT_VARYINGS, BELT_VERT, OPEN, beltGlow, beltOf } from './belt.ts';

/** In how many steps a pose's `rapt` travels beside the hit flash. */
export const RAPT_STEPS = 60;

// Joints of every unit. aAnim = (walk phase, leg sweep, hit flash + 2 × rapt in RAPT_STEPS, 4 × stun + bare + 8 × open in OPEN_STEPS of belt.ts (units/pose.ts));
// aPose = (attack, fold, break apart, char; over 1: how much of it has fallen to ash). The swarm's attack is
// 0..1 for heads, jaws and sacs (negative: they sag); a giant adds 2 to rear its foreleg, 4 to lower its gates and 6 to rear both forelegs instead (units/pose.ts ACT).
// With UNIT_ALLY (the player's side, which is never stunned) aAnim.w is the turn of the torso over the legs instead, and
// aPose.x the recoil of the guns (0..1) or how far a drop pod has opened its petals.
const VERT_ANIM_PARS = `
attribute vec4 aLeg;
attribute vec3 aPivot;
attribute vec4 aAnim;
attribute vec4 aPose;
#ifdef UNIT_ALLY
attribute float aTilt; // how far the guns are raised (radians)
#endif
uniform float uTime;
// foot path along one gait cycle: planted and moving linearly backward for the first half (exactly the ground speed,
// so feet do not slide), then an eased swing forward with a lift
vec2 gaitFoot(float ph) {
  float u = fract(ph * 0.15915494);
  if (u < 0.5) return vec2(1.0 - 4.0 * u, 0.0);
  float s = u * 2.0 - 1.0;
  return vec2(-1.0 + 2.0 * s * s * (3.0 - 2.0 * s), sin(s * 3.14159));
}
vec3 petalTurn(vec3 v, float angle) { // outward about the hinge on the rim (a pod's petal, a giant's gate)
  vec2 r = aPivot.xz * inversesqrt(max(dot(aPivot.xz, aPivot.xz), 1e-6));
  float c = cos(angle), s = sin(angle), out1 = dot(v.xz, r);
  vec2 along = v.xz - r * out1;
  return vec3(along.x + r.x * (out1 * c + v.y * s), v.y * c - out1 * s, along.y + r.y * (out1 * c + v.y * s));
}
#ifdef UNIT_ALLY
vec3 torsoTurn(vec3 v) { // about the model's own vertical axis
  float c = cos(aAnim.w), s = sin(aAnim.w);
  return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
}
vec3 gunTurn(vec3 v) { // up and down in its cradle: a part of the torso marked so, or one that hangs under a craft
  if (aLeg.z < 5.5 || aLeg.w < 0.5) return v;
  float c = cos(aTilt), s = sin(aTilt);
  return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
}
#endif
#ifndef UNIT_ALLY
/** A wreck falls to ash: part after part (h: of each its own number) and grain after grain it comes down and spreads out, those on top a little before the rest; gone: 0..1. */
vec3 unitAsh(vec3 v, float h, float gone) {
  float grain = fract(sin(dot(floor(v * 2.7), vec3(41.3, 289.1, 113.5))) * 43758.5453);
  float k = clamp(gone * 1.75 - h * 0.35 - grain * 0.25 - 0.15 * exp(-max(v.y, 0.0)), 0.0, 1.0);
  return vec3(v.x * (1.0 + 0.22 * k), mix(v.y, -0.25, k * k), v.z * (1.0 + 0.22 * k));
}
#endif
vec3 unitAnim(vec3 p) {
  float ph = aAnim.x + aLeg.x;
  float w = aLeg.y;
#ifdef UNIT_ALLY
  float atk = aPose.x;
#else
  float act = max(floor(aPose.x * 0.5), 0.0), force = aPose.x - 2.0 * act;
  float open = ${OPEN};
  float atk = act < 0.5 ? force : 0.0, rear = act > 0.5 && act < 1.5 ? force : 0.0, gate = act > 1.5 && act < 2.5 ? force : 0.0, stamp = act > 2.5 ? force : 0.0;
#endif
  vec3 d = p - aPivot;
  if (aLeg.z > 0.5 && aLeg.z < 1.5) { // leg: sweep the foot, lift and bend the knee on the swing, fold up in death
    vec2 g = gaitFoot(ph);
    p.x += g.x * w * aAnim.y;
    float bend = sin(clamp(w, 0.0, 1.0) * 3.14159);
    p.y += g.y * aAnim.y * (0.35 * w + 0.9 * bend);
#ifndef UNIT_ALLY
    p.xy += (rear * max(aLeg.w, 0.0) + stamp * abs(aLeg.w)) * vec2(0.45 * w + 0.4 * bend, w);
#endif
    vec3 fp = aPivot + vec3(d.x * 0.35, abs(d.y) * 0.2 + length(d) * 0.55 * w, d.z * 0.3);
    p = mix(p, fp, aPose.y);
  } else if (aLeg.z < 2.5) { // wing: flap about the root, droop when dead
    p.y += (sin(ph) * aAnim.y - aPose.y * 0.45) * w;
  } else if (aLeg.z < 3.5) { // head, neck, scythe arm, launcher: pitch about the joint
    float a = atk * aLeg.w;
    float c = cos(a), s = sin(a);
    p.xy = aPivot.xy + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  } else if (aLeg.z < 4.5) { // jaw: open outward, chew idly
    float a = -(atk * 0.8 + 0.12 + 0.12 * sin(uTime * 7.0 + aAnim.x)) * aLeg.w;
    float c = cos(a), s = sin(a);
    p.xz = aPivot.xz + vec2(d.x * c + d.z * s, -d.x * s + d.z * c);
  } else if (aLeg.z < 5.5) { // sac: breathe, swell with attack
    p = aPivot + d * max(0.2, 1.0 + aLeg.w * (atk + 0.3 * sin(uTime * 3.0 + aLeg.x + aAnim.x)));
  }
#ifdef UNIT_ALLY
  if (aLeg.z > 5.5 && aLeg.z < 6.5) p.x -= max(atk, 0.0) * w; // the gun kicks back in its cradle
  else if (aLeg.z > 6.5 && aLeg.z < 7.5) p = aPivot + petalTurn(d, atk);
  p = aPivot + gunTurn(p - aPivot);
#else
  if (aLeg.z > 10.5) { // the jaw of a giant, as far as its mouth is open
    float a = open * aLeg.w, c = cos(a), s = sin(a);
    p = aPivot + vec3(d.x * c - d.y * s, d.x * s + d.y * c, d.z);
  } else if (aLeg.z > 9.5) { // what comes up its throat as the head rises
    float a = atk * aLeg.w, c = cos(a), s = sin(a);
    d *= mix(0.2, 1.0, clamp(atk, 0.0, 1.0));
    p = aPivot + vec3(d.x * c - d.y * s, d.x * s + d.y * c, d.z);
  } else if (aLeg.z > 8.5) { // a wheel: about its level axle, for as long as it lives
    vec3 axle = vec3(sin(w), 0.0, cos(w));
    float a = uTime * aLeg.w * step(aPose.y, 0.001), c = cos(a), s = sin(a);
    p = aPivot + d * c + cross(axle, d) * s + axle * dot(axle, d) * (1.0 - c);
  } else if (aLeg.z > 6.5) p = aPivot + petalTurn(d, gate * aLeg.w);
  else if (aLeg.z > 5.5) p.z += sin(ph) * aAnim.y * w; // tail, segment of a long body: sways as it walks
#endif
  float h = fract(sin(dot(aPivot, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
#ifndef UNIT_ALLY
  if (aPose.w > 1.0) p = unitAsh(p, h, aPose.w - 1.0);
#endif
  p.xz += aPivot.xz * aPose.z * (0.35 + 0.65 * h);
  p.y -= aPivot.y * aPose.z * (0.45 + 0.35 * h);
#ifdef UNIT_ALLY
  if (aLeg.z > 5.5 && aLeg.z < 6.5) p = torsoTurn(p);
#endif
  return p;
}
#ifdef UNIT_ALLY
vec3 unitNormal(vec3 n) { return aLeg.z < 5.5 ? n : aLeg.z < 6.5 ? torsoTurn(gunTurn(n)) : aLeg.z < 7.5 ? petalTurn(n, aPose.x) : gunTurn(n); }
#endif
`;

// Lit unit surfaces: per-vertex PBR (aMat), panel grime, micro detail (procedural or texture library, triplanar) with
// screen-space bump, wet clearcoat, weak-point tissue, distance-scaled team rim, hit flash, stun and char.
const LIT_VARYINGS = `varying vec4 vMat;
varying vec3 vObj;
varying vec3 vObjS;
varying vec3 vObjN;
varying vec4 vFx;
varying float vRapt;
${BELT_VARYINGS}`;
const LIT_PARS = `
attribute vec4 aMat;${BELT_VERT}
${LIT_VARYINGS}
`;
const FRAG_PARS = `
uniform vec3 uRim, uFlash, uFlashShape, uStun, uEmber, uWeak, uWeakGlow, uBare, uRapt, uRaptGlow;
uniform vec3 uBeltGlow;
uniform float uBeltEdge; // how softly it ends (model units)
uniform vec4 uWounds[3]; // where slabs of a giant break off (model units), and with how much char
uniform vec2 uWoundEdge; // how far a wound reaches, share of that which is its burnt rim
uniform vec3 uTorn, uTornGlow;
uniform float uRimPow, uStunMix, uGrime, uGrimeScale, uChar, uTime, uWeakMix, uWeakPulse;
uniform vec4 uRimDist; // near, far, gain far, gain near
uniform vec4 uDetail; // tiles per sim unit, colour, roughness, bump depth (sim units)
#ifdef UNIT_DETAIL_TEX
uniform sampler2D uDetailMap;
#endif
${LIT_VARYINGS} // hit flash, stun, char, bare
float panelNoise;
float detailH = 0.5, detailR = 0.5; // micro height and roughness
vec2 detailMean = vec2(0.5);
vec3 raptHue(vec3 c) { return mix(c, uRaptGlow * max(c.r, max(c.g, c.b)), vRapt); } // a light on one that listens to a sound: as bright as it was, in the colour of that
float uHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float vNoise(vec3 p) {
  vec3 i = floor(p), q = fract(p);
  q = q * q * (3.0 - 2.0 * q);
  return mix(mix(mix(uHash(i), uHash(i + vec3(1.0, 0.0, 0.0)), q.x), mix(uHash(i + vec3(0.0, 1.0, 0.0)), uHash(i + vec3(1.0, 1.0, 0.0)), q.x), q.y),
    mix(mix(uHash(i + vec3(0.0, 0.0, 1.0)), uHash(i + vec3(1.0, 0.0, 1.0)), q.x), mix(uHash(i + vec3(0.0, 1.0, 1.0)), uHash(i + vec3(1.0, 1.0, 1.0)), q.x), q.y), q.z);
}
// micro detail at object point p (tiles) with object normal n: the texture library's ORM map (R cavity AO as height,
// G roughness) projected on three planes, or two octaves of value noise when the library is not there
void sampleDetail(vec3 p, vec3 n) {
#ifdef UNIT_DETAIL_TEX
  vec3 w = n * n;
  w /= max(w.x + w.y + w.z, 1e-4);
  vec2 d = texture2D(uDetailMap, p.zy).rg * w.x + texture2D(uDetailMap, p.xz).rg * w.y + texture2D(uDetailMap, p.xy).rg * w.z;
  detailMean = textureLod(uDetailMap, vec2(0.5), 12.0).rg;
  detailH = d.x;
  detailR = d.y;
#else
  detailH = vNoise(p * 3.0) * 0.65 + vNoise(p * 8.0 + 7.0) * 0.35;
  detailR = detailH;
#endif
}
`;
const FRAG_COLOR = `
float weakW = vMat.w, belted = step(float(${BELT}) - 0.5, vMat.w), cracks = 0.0, torn = 0.0, raw = 0.0, flesh = 0.0;
if (belted > 0.5) { // the belt of a giant: cracks run through it to the fire behind
  weakW = smoothstep(vBelt.x, vBelt.x + uBeltEdge, vObj.y) * (1.0 - smoothstep(vBelt.y - uBeltEdge, vBelt.y, vObj.y));
  float wide = clamp(length(fwidth(vObj)) * 1.5, 0.0, 0.12);
  cracks = weakW * (1.0 - smoothstep(0.012, 0.05 + wide, abs(vNoise(vObj * vec3(2.6, 3.4, 2.6)) * 0.65 + vNoise(vObj * 6.5) * 0.35 - 0.5)));
  for (int i = 0; i < 3; i++) { // where its shell is torn open
    float off = distance(vObj, uWounds[i].xyz) / uWoundEdge.x, open = step(off, 1.0) * smoothstep(0.85, 0.97, vFx.z / uWounds[i].w);
    torn = max(torn, open);
    raw = max(raw, open * (1.0 - smoothstep(1.0 - 2.0 * uWoundEdge.y, 1.0 - uWoundEdge.y, off)));
  }
  torn *= step(vBelt.y, vObj.y) + step(vObj.y, vBelt.x);
  raw *= torn;
}
panelNoise = fract(sin(dot(floor(vObj * uGrimeScale), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
diffuseColor.rgb *= 1.0 - uGrime + 2.0 * uGrime * panelNoise;
#ifdef UNIT_DETAIL
sampleDetail(vObjS * uDetail.x, vObjN);
diffuseColor.rgb *= 1.0 + (detailH - detailMean.x) * uDetail.y * 2.0;
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, uWeak, weakW * uWeakMix);
diffuseColor.rgb = mix(diffuseColor.rgb, uStun, vFx.y * uStunMix);
diffuseColor.rgb *= 1.0 - vFx.z * uChar;
if (torn > 0.0) {
  flesh = smoothstep(0.36, 0.62, vNoise(vObj * vec3(9.0, 3.4, 9.0)) * 0.62 + vNoise(vObj * 21.0) * 0.38); // strands, with the dark between them
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.012), uTorn * (0.12 + 1.5 * flesh), raw), torn);
}`;
const FRAG_ROUGH = `
roughnessFactor = clamp(vMat.x + (detailR - detailMean.y) * uDetail.z - weakW * 0.15, 0.04, 1.0);`;
const FRAG_BUMP = `
#ifdef UNIT_DETAIL
{ // bump from the detail height: tilt = height slope in sim units (screen derivatives, no tangents needed)
  vec2 dh = vec2(dFdx(detailH), dFdy(detailH)) * uDetail.w;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 nb = abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2);
  float nl = length(nb);
  if (nl > 1e-8) normal = nb / nl;
}
#endif`;
const FRAG_COAT = `
#ifdef USE_CLEARCOAT
material.clearcoat *= vMat.z;
#endif`;
const FRAG_EMISSIVE = `
{
  float vl = max(length(vViewPosition), 1e-4);
  float facing = clamp(dot(normal, vViewPosition / vl), 0.0, 1.0), rimF = pow(1.0 - facing, uRimPow);
  rimF *= mix(uRimDist.w, uRimDist.z, smoothstep(uRimDist.x, uRimDist.y, vl));
  float cells = length(fwidth(vObj)) * uGrimeScale; // per pixel: from afar an even smoulder instead of flickering dots
  float ember = mix(step(0.93, panelNoise), 0.025, smoothstep(0.3, 1.0, cells)) * clamp(vFx.z * (1.0 - vFx.z) * 4.0, 0.0, 1.0);
  float weakGlow = weakW * (0.65 + 0.35 * sin(uTime * uWeakPulse + vObj.x * 3.0)) * (1.0 - vFx.z);
  totalEmissiveRadiance += raptHue(uRim) * rimF * (1.0 - vFx.z) + uFlash * vFx.x * mix(uFlashShape.x, 1.0, facing * facing) * mix(uFlashShape.y, 1.0, smoothstep(0.0, uFlashShape.z, vl)) + uStun * vFx.y * 0.25 + uEmber * ember + raptHue(uWeakGlow) * weakGlow;
  totalEmissiveRadiance += raptHue(uBeltGlow) * (cracks + weakW * belted * 0.1) * (0.8 + 0.2 * sin(uTime * uWeakPulse + vObj.x * 2.0 + vObj.z)) * (1.0 - smoothstep(0.5, 0.95, vFx.z)) + uTornGlow * raw * (1.0 - flesh) * (1.0 - smoothstep(0.5, 0.95, vFx.z));
  if (vRapt > 0.0) { // it rises from the feet, runs along the edges and breathes
    float up = smoothstep(0.0, 0.8, vRapt * 6.0 - vObj.y), edge = 1.0 - facing;
    totalEmissiveRadiance += uRapt * (up * vRapt * (0.09 + edge * edge * edge) * (0.8 + 0.2 * sin(uTime * 1.6 - vObj.y * 2.5)) * (1.0 - vFx.z));
  }
  totalEmissiveRadiance += uBare * vFx.w * (0.4 + 0.6 * (1.0 - facing)) * (1.0 - vFx.z);
}`;

// How far away the fog takes it to be: from uFar.x on only uFar.y of the way counts, so that what is huge stands out on the horizon.
const VERT_FOG = `
#ifdef USE_FOG
{
  float fogD = max(length(vFogRay), 1.0), fogK = min(fogD, uFar.x + max(fogD - uFar.x, 0.0) * uFar.y) / fogD;
  vFogDepth *= fogK;
  vFogRay *= fogK;
}
#endif`;

/** The same for what glows by itself (raptHue). */
const RAPT_GLOW = '\nvColor.rgb = mix(vColor.rgb, uRaptGlow * max(vColor.r, max(vColor.g, vColor.b)), floor(aAnim.z * 0.5 + 0.001) / ' + RAPT_STEPS.toFixed(1) + ');';

/** The vertex varyings of lit unit surfaces; animated: whose per-instance attributes there are ('swarm', 'ally') or null. */
function litVaryings(animated: 'swarm' | 'ally' | null) {
  const scale = '\n#ifdef USE_INSTANCING\nfloat objScale = length(instanceMatrix[0].xyz);\n#else\nfloat objScale = length(modelMatrix[0].xyz);\n#endif';
  const fx = animated ? '\nvRapt = 0.0;\n#ifdef UNIT_ALLY\nvFx = vec4(aAnim.z, 0.0, aPose.w, 0.0);\n#else'
    + '\nfloat hit = mod(aAnim.w, 8.0), stunned = step(2.0, hit), raptAt = floor(aAnim.z * 0.5 + 0.001);\nvRapt = raptAt / ' + RAPT_STEPS.toFixed(1) + ';\nvFx = vec4(aAnim.z - 2.0 * raptAt, stunned, min(aPose.w, 1.0) - 0.14 * clamp((aPose.w - 1.0) * 5.0, 0.0, 1.0), hit - 4.0 * stunned);\n#endif'
    : 'vFx = vec4(0.0); vRapt = 0.0;';
  return `${scale}\nvMat = aMat; vObj = position; vObjS = position * objScale; vObjN = normal; ${beltOf(animated === 'swarm')} ${fx}`;
}

/**
 * Patches a built-in material for units. kind: 'lit' (Standard/Physical with per-vertex PBR, detail, rim, flash, stun,
 * char), 'glow' (MeshBasic, unlit), 'depth' (shadow caster). anim: 'swarm', 'ally' (joints; UNIT_ALLY) or null.
 */
export function patchUnit<MaterialType extends import('three').Material & { fog?: boolean }>(mat: MaterialType, kind: 'lit' | 'glow' | 'depth', anim: 'ally' | 'swarm' | null, shared: Uniforms) {
  if (anim === 'ally') mat.defines = { ...mat.defines, UNIT_ALLY: '' };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    let head = anim ? VERT_ANIM_PARS : '';
    let body = anim ? '\ntransformed = unitAnim(transformed);' : '';
    if (kind === 'lit') {
      head += LIT_PARS;
      body += litVaryings(anim);
      sh.fragmentShader = FRAG_PARS + sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>' + FRAG_COLOR)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + FRAG_ROUGH)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vMat.y;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + FRAG_BUMP)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>' + FRAG_COAT)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + FRAG_EMISSIVE);
    }
    if (kind === 'glow' && anim === 'swarm') {
      head += beltGlow.head;
      body = beltGlow.body + body;
      sh.fragmentShader = beltGlow.fragment(sh.fragmentShader);
      head += '\nuniform vec3 uRaptGlow;\n';
      sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>' + RAPT_GLOW);
    }
    let vs = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + body);
    if (mat.fog) {
      head += '\nuniform vec2 uFar;\n';
      vs = vs.replace('#include <fog_vertex>', '#include <fog_vertex>' + VERT_FOG);
    }
    if (anim === 'ally') vs = vs.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = unitNormal(objectNormal);');
    sh.vertexShader = head + vs;
  };
  mat.customProgramCacheKey = () => `unit-${kind}-${anim || 'none'}-${mat.fog ? 'fog' : 'clear'}`;
  return mat;
}
