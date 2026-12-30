import type * as Three from 'three';
// The skin of the swarm's roof: flesh and slime with light in its veins underneath, crust and old wounds on its back; and how its pieces fall.
import * as THREE from 'three';
import { BREACH, RENDER } from '../../config/index.ts';
import { roofSections } from '../../core/world/roof.ts';

const roof = RENDER.roof, fall = roof.fall, { speed: SPEED } = BREACH.roof.fall, vein = roof.vein, scar = roof.scar, dust = roof.dust, format = (value: number, count = 3) => value.toFixed(count);
const spans = roofSections, LEAST = [-BREACH.roof.beyond, spans.at(-1)!.to], MOST = [BREACH.arena[0] + BREACH.roof.beyond, spans[0].from]; // its corners [x, z]
const { lip: LIP } = BREACH.roof, STRAYS = `(${format(LIP.arc)} * pow(min(1.6, abs(vAt.x * ${format(2 / BREACH.arena[0], 7)} - 1.0)), 2.0)${LIP.waves.map(([by, over]) => ` + ${format(by)} * sin((vAt.x - ${format(BREACH.arena[0] / 2)}) / ${format(over)})`).join('')})`; // GLSL of strays (core/world/roof.ts)

// aPiece: the middle of the piece; aFall: x when it lets go (0..1), y the axis it turns about, z how fast (rad/s), w height of the ground under it
const VERT_HEAD = /* glsl */`
attribute vec3 aPiece; attribute vec4 aFall; attribute vec2 aSkin;
uniform float uFall; uniform vec2 uFrom;
varying vec3 vAt; varying vec2 vSkin; varying float vDying;
mat3 roofTurn(float a, float s) { // about the level axis at angle a, by s
  vec3 u = vec3(cos(a), 0.0, sin(a)); float c = cos(s), k = sin(s);
  return mat3(c + u.x * u.x * (1.0 - c), u.z * k, u.z * u.x * (1.0 - c), -u.z * k, c, u.x * k, u.x * u.z * (1.0 - c), -u.x * k, c + u.z * u.z * (1.0 - c));
}
float roofSince() { return uFall < 0.0 ? 0.0 : max(0.0, uFall - distance(aPiece.xz, uFrom) / ${format(SPEED, 1)} - aFall.x * ${format(fall.scatter, 2)}); }
float roofDown() { return sqrt(max(0.0, aPiece.y - aFall.w - ${format(fall.rest, 1)}) * ${format(2 / fall.gravity, 6)}); } // s until a piece lies on the ground
`;
// it lets go, falls, lies there and sinks into the ground
const VERT_BODY = /* glsl */`
float rt = roofSince(), rd = roofDown(), rs = min(rt, rd);
transformed = aPiece + roofTurn(aFall.y, aFall.z * rs) * (transformed - aPiece);
transformed.y -= ${format(fall.gravity / 2, 1)} * rs * rs + ${format(fall.deep, 1)} * smoothstep(${format(fall.lie, 1)}, ${format(fall.lie + fall.sink, 1)}, rt - rd);
vAt = position; vSkin = aSkin; vDying = uFall < 0.0 ? 1.0 : exp(-max(0.0, uFall - distance(aPiece.xz, uFrom) / ${format(SPEED * 1.6, 1)}) * 1.6);`;
const FRAG_HEAD = /* glsl */`
uniform float uTime; uniform vec3 uVein, uEmber, uFill, uDust; uniform vec4 uScars[${scar.most}];
varying vec3 vAt; varying vec2 vSkin; varying float vDying;
float roofHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float roofNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(roofHash(i), roofHash(i + vec2(1.0, 0.0)), f.x), mix(roofHash(i + vec2(0.0, 1.0)), roofHash(i + 1.0), f.x), f.y); }
float roofBurnt, roofHot; // how charred it is here, and how hot still
bool roofBroken() { return abs(vSkin.y - 0.5) < 0.2; } // where rock broke off rock
vec2 roofPlane() { // where on its skin this is; a broken face lies any way: along the plane that it faces most
  if (!roofBroken()) return vAt.xz + vAt.y * vec2(0.6, 0.35);
  vec3 n = abs(cross(dFdx(vAt), dFdy(vAt)));
  return n.y > max(n.x, n.z) ? vAt.xz : n.x > n.z ? vAt.zy + 37.0 : vAt.xy + 91.0;
}`;
// the relief that the mesh is too coarse for: pits, cracks and wrinkles
const FRAG_BUMP = /* glsl */`
{
  vec2 p = roofPlane();
  if (roofBroken()) normal = normalize(mix(normal, normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition))) * sign(dot(cross(dFdx(-vViewPosition), dFdy(-vViewPosition)), normal)), 0.75)); // facets
  float away = length(vViewPosition) * ${format(1 / roof.bump.fade, 6)}; // what is finer than a pixel would only shimmer
  float h = abs(roofNoise(p * 0.017) - 0.5) * 42.0 * exp(-away * 0.1) + roofNoise(p * 0.052) * 11.0 * exp(-away * 0.35) + roofNoise(p * vec2(0.17, 0.11)) * 4.0 * exp(-away * 1.2);
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx);
  float det = dot(dx, r1);
  normal = normalize(abs(det) * normal - ${format(roof.bump.gain, 2)} * vDying * sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}`;
// weathered: blotches, darker in what lies deep, wet streaks underneath, ash and burnt places on the back
const FRAG_SKIN = /* glsl */`
{
  vec2 p = roofPlane();
  float blotch = roofNoise(p * 0.017) * 0.6 + roofNoise(p * 0.085) * 0.4, pits = abs(roofNoise(p * 0.017) - 0.5) * 2.0;
  diffuseColor.rgb *= (0.5 + 0.85 * blotch) * (0.62 + 0.55 * smoothstep(0.0, 0.35, pits));
  roofBurnt = roofHot = 0.0;
  if (vSkin.y > 0.75) for (int i = 0; i < ${scar.most}; i++) {
    vec4 s = uScars[i];
    if (s.z <= 0.0) continue;
    float d = distance(vAt.xz, s.xy) / s.z, k = 1.0 - smoothstep(0.35, 1.0, d + (blotch - 0.5) * 0.7);
    roofBurnt = max(roofBurnt, k); roofHot = max(roofHot, k * exp(-(uTime - s.w) * ${format(1 / scar.cool, 3)}));
  }
  diffuseColor.rgb *= 1.0 - 0.8 * roofBurnt;
  // from high up: dust on it, all over its edges, so that nobody sees where it ends
  float high = smoothstep(${format(dust.from[0], 1)}, ${format(dust.from[1], 1)}, cameraPosition.y) * vSkin.y;
  if (high > 0.0) {
    vec2 q = vAt.xz * ${format(1 / dust.size, 6)}, at = vec2(vAt.x, vAt.z - ${STRAYS}), rim = min(at - vec2(${LEAST.map((across) => format(across, 1)).join(', ')}), vec2(${MOST.map((across) => format(across, 1)).join(', ')}) - at) * ${format(1 / dust.rim, 6)};
    float torn = roofNoise(q) * 0.55 + roofNoise(q * 2.7 + 3.0) * 0.3 + roofNoise(q * 7.1) * 0.15;
    rim.x -= max(0.0, roofNoise(q * 0.23 + 9.0) - 0.25) * ${format(dust.bays)};
    float edge = ${format(dust.round)} - length(max(${format(dust.round)} - rim, 0.0)); // its corners are round
    if (edge < (torn - 0.4) * ${format(dust.bite * 2)} * high) discard;
    float lies = max(smoothstep(0.62, 0.4, torn) * ${format(dust.amount)}, smoothstep(0.35, 0.0, edge - torn * 0.9 + 0.25));
    diffuseColor.rgb = mix(diffuseColor.rgb, uDust * (0.75 + 0.5 * blotch), high * lies * (1.0 - roofBurnt));
  }
}`;
const FRAG_GLOW = /* glsl */`
{
  vec2 q = (vAt.xz + vAt.y * vec2(0.7, 0.9)) * ${format(1 / vein.scale, 6)};
  float a = abs(roofNoise(q) + 0.5 * roofNoise(q * 2.3 + 7.0) - 0.75), b = abs(roofNoise(q * 1.7 + 31.0) + 0.5 * roofNoise(q * 3.7) - 0.75);
  float far = length(vViewPosition) * ${format(vein.spread, 7)}, inside = 1.0 - vSkin.y;
  float wide = ${format(vein.width)} * (0.35 + 1.3 * roofNoise(q * 2.1 + 5.0));
  float vein = max(1.0 - smoothstep(0.0, wide + far, a), 0.7 - 0.7 * smoothstep(0.0, wide * 0.7 + far, b));
  float halo = (1.0 - smoothstep(0.0, ${format(vein.width * 7)}, a)) * ${format(vein.halo)}; // it shines through the flesh around it
  float live = smoothstep(0.38, 0.72, roofNoise(q * 0.55 + 19.0)); // here and there, not everywhere
  float breath = 0.7 + 0.3 * sin(uTime * 0.7 + roofNoise(q * 0.4) * 12.0);
  vec3 light = uVein * ((vein + halo) * live * mix(${format(vein.back)}, 1.0, inside * inside) * ${format(vein.gain, 2)} * (0.45 + 0.75 * roofNoise(q * 0.9 + 3.0)) + vSkin.x * ${format(vein.sac, 2)});
  totalEmissiveRadiance += light * breath * vDying * (1.0 - roofBurnt);
  // what glows below and the evening at the mouth of the cave, from under and from the south
  vec3 up = inverseTransformDirection(normal, viewMatrix);
  totalEmissiveRadiance += diffuseColor.rgb * uFill * inside * (0.12 + pow(max(0.0, dot(up, normalize(vec3(0.35, -0.45, 0.8)))), 1.5) + 0.5 * max(0.0, dot(up, normalize(vec3(-0.8, -0.5, 0.1))))) * mix(0.4, 1.0, vDying);
  float crack = 1.0 - smoothstep(0.0, 0.09, abs(roofNoise(vAt.xz * 0.045) - 0.5));
  totalEmissiveRadiance += uEmber * roofHot * (0.05 + crack) * ${format(scar.gain, 2)};
}`;
// the sun does not get in under it
const FRAG_SHADE = /* glsl */`
{ float open = mix(${format(roof.inside)}, 1.0, smoothstep(0.0, 0.6, vSkin.y)); reflectedLight.directDiffuse *= open; reflectedLight.directSpecular *= open; }`;

const fallen = (sh: Three.WebGLProgramParametersWithUniforms, uniforms: Record<string, Three.IUniform<unknown>>) => {
  Object.assign(sh.uniforms, uniforms);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = roofTurn(aFall.y, aFall.z * min(roofSince(), roofDown())) * objectNormal;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`);
};

/** What all sections share: {uTime, uVein, uEmber, uFill, uScars}; hit(x, y, r) burns a scar into the back. */
export function createSkin() {
  const scars = Array.from({ length: scar.most }, () => new THREE.Vector4());
  let next = 0;
  const uniforms = {
    uTime: { value: 0 }, uVein: { value: new THREE.Color(vein.color) },
    uEmber: { value: new THREE.Color(scar.color) }, uDust: { value: new THREE.Color(dust.color) },
    uFill: { value: new THREE.Color(roof.fill.color).multiplyScalar(roof.fill.gain) }, uScars: { value: scars }
  };
  return {
    uniforms,
    hit(posX: number, posY: number, radius: number) {
      const now = uniforms.uTime.value, old = scars.find((side) => side.z > 0 && Math.hypot(side.x - posX, side.y - posY) < radius * scar.apart); // where it is burnt already it only grows hot again
      if (old) old.set(old.x, old.y, Math.max(old.z, radius), now);
      else scars[next++ % scar.most].set(posX, posY, radius * scar.size, now);
    },
  };
}

/** The materials of a panel: {body, depth (for its shadow)}. own: {uFall, uFrom} of the panel. */
export function panelMaterials(skin: ReturnType<typeof createSkin>, own: Record<string, Three.IUniform<unknown>>) {
  const uniforms = { ...skin.uniforms, ...own };
  const body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: roof.shine[0], metalness: roof.shine[1] });
  body.onBeforeCompile = (sh) => {
    fallen(sh, uniforms);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_SKIN}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAG_BUMP}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_GLOW}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_SHADE}`);
  };
  body.customProgramCacheKey = () => 'ash-roof-v2';
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (sh) => fallen(sh, own);
  depth.customProgramCacheKey = () => 'ash-roof-depth';
  return { body, depth };
}
