import type * as Three from 'three';
import type { ResolvedLook } from '../types.ts';
// The haze every material shares: exponential height fog tinted by the horizon glow, the city, distant fires and the key light.
import { RENDER } from '../../config/index.ts';
import { smoothstep } from '../../core/math.ts';
import { unit3 } from '../look.ts';

const atmosphere = RENDER.atmosphere, OVERCAST = RENDER.sky.overcast;

// Plain {x, y, z, w} values: three's uniform cloning copies them by reference (only three.js math objects are cloned), so every
// material that receives these entries shares one live value. Missing entries read as 0 in GLSL; the haze code guards for that.
const v4 = () => ({ x: 0, y: 0, z: 0, w: 0 });
/** The live haze uniforms. */
export const HAZE = {
  hzGlow: { value: v4() }, // horizon glow colour (linear)
  hzGlowDir: { value: v4() }, // x, z: direction; y: power; w: strength
  hzCity: { value: v4() }, // city glow colour; w: share of the city that can be seen from where the eye is (sky/ashpall.ts)
  hzCityDir: { value: v4() }, // x, y: direction (X, Z); z: power; w: height sharpness
  hzSun: { value: v4() }, // xyz: key light direction; w: scatter power
  hzSunCol: { value: v4() }, // scatter colour
  hzFire: { value: v4() }, // fire colour
  hzFires: { value: v4() }, // strength of each horizon fire
  hzP: { value: v4() }, // horizon gain, horizon sharpness, fire height falloff, glow height falloff
  hzFar: { value: v4() }, // where one sees farther: x, y: direction (X, Z); z: share of the fog's density there
  hzHush: { value: v4() }, // a sound on its way over the land (sky/hush.ts): x: how far it has come; w: how much of it there is, 0..1
  hzHushAt: { value: v4() }, // and where it is made (world)
  hzLid: { value: v4() }, // haze that ends above (config/world/ashpall.ts): x: as thick as at the ground up to here, y: none from here on, z: its density at the ground, 0: it has no end; w: share of that in the scene's fog
  hzMurk: { value: v4() }, // x: share of the glow along the horizon that thick haze keeps from the eye (sky/ashpall.ts)
  hzH: { value: v4() }, // height fog: base, falloff, density; w: how much of the land far below is drawn by the sky (sky/capital.ts)
};

/** A number as a GLSL literal with four decimals. */
export const f4 = (posX: number) => posX.toFixed(4);

/** GLSL: haze uniforms, `vec3 ashHaze(vec3 dir, vec3 base)`, the colour of the haze seen along a world direction, and `vec3 hushed(vec3 colour, vec3 at)`, what a sound leaves of a colour at a point of the world. */
export function hazeGLSL() {
  const fires = atmosphere.fires.map((factor, index) => {
    const angle = `acos(clamp(dot(h2, vec2(${f4(Math.cos(factor.az))}, ${f4(Math.sin(factor.az))})), -1.0, 1.0))`;
    return `a = ${angle} / ${f4(factor.width)}; fire += hzFires.${'xyzw'[index]} * exp(-a * a);`;
  }).join('\n    ');
  return `
  uniform vec4 hzGlow, hzGlowDir, hzCity, hzCityDir, hzSun, hzSunCol, hzFire, hzFires, hzP, hzH, hzFar, hzHush, hzHushAt, hzMurk;
  vec3 hushed(vec3 c, vec3 at) {
    if (hzHush.w <= 0.0) return c;
    float behind = hzHush.x - length(at - hzHushAt.xyz); // the sphere has passed here, so many units ago
    float ring = behind > 0.0 ? exp(-behind / ${f4(atmosphere.hush.tail)}) : exp(-behind * behind / ${f4(atmosphere.hush.wide ** 2)});
    c = mix(c, dot(c, vec3(0.2126, 0.7152, 0.0722)) * vec3(${atmosphere.hush.veil.tint.map(f4).join(', ')}), ${f4(atmosphere.hush.veil.share)} * hzHush.w * smoothstep(0.0, ${f4(atmosphere.hush.tail)}, behind));
    return c * (1.0 + vec3(${atmosphere.hush.light.map(f4).join(', ')}) * (ring * hzHush.w));
  }
  float ashFires(vec2 h2) {
    float fire = 0.0, a;
    ${fires}
    return fire;
  }
  vec3 ashHaze(vec3 d, vec3 base) {
    float hl = length(d.xz);
    vec2 h2 = hl > 1e-4 ? d.xz / hl : vec2(1.0, 0.0);
    float ay = abs(d.y);
    float clear = 1.0 - hzMurk.x, horizon = exp(-ay * max(hzP.y, 0.5)) * clear;
    float glow = pow(max(dot(h2, hzGlowDir.xz), 0.0), max(hzGlowDir.y, 1.0)) * exp(-ay * max(hzP.w, 0.5)) * hzGlowDir.w * clear;
    float city = pow(max(dot(h2, hzCityDir.xy), 0.0), max(hzCityDir.z, 1.0)) * exp(-ay * max(hzCityDir.w, 0.5));
    float sun = pow(max(dot(d, hzSun.xyz), 0.0), max(hzSun.w, 1.0));
    float fire = ashFires(h2) * exp(-max(d.y, 0.0) * max(hzP.z, 0.5)) * horizon;
    return base * (1.0 + horizon * hzP.x) + hzGlow.rgb * glow + hzCity.rgb * (hzCity.w * city) + hzSunCol.rgb * sun + hzFire.rgb * fire;
  }`;
}

/** GLSL of core/world/ashpall.ts: `float lidOf(vec3 ray)`: what the haze on the way along a ray from the eye has more than the scene's fog, as a density. */
const LID = `
    uniform vec4 hzLid;
    float lidUnder(float y) {
      float wide = max(hzLid.y - hzLid.x, 1.0), t = clamp((y - hzLid.x) / wide, 0.0, 1.0);
      return min(y, hzLid.x) + wide * t * (1.0 - t * t + 0.5 * t * t * t);
    }
    float lidOf(vec3 ray) {
      float from = cameraPosition.y, to = from + ray.y;
      if (hzLid.z <= 0.0 || max(from, to) <= hzLid.x) return 0.0;
      float mean = abs(ray.y) < 8.0 ? 1.0 - smoothstep(hzLid.x, max(hzLid.y, hzLid.x + 1.0), from) : clamp((lidUnder(to) - lidUnder(from)) / ray.y, 0.0, 1.0);
      return hzLid.z * (mean - hzLid.w);
    }`;

let atmosphereInstalled = false;

/**
 * Replace three's exp2 fog chunks (once per page) with exponential height fog tinted by ashHaze, and register the haze uniforms
 * with every built-in shader and UniformsLib.fog (ShaderMaterials that merge UniformsLib.fog afterwards get them too).
 */
export function installAtmosphere(THREE: typeof Three) {
  if (atmosphereInstalled) return;
  atmosphereInstalled = true;
  Object.assign(THREE.UniformsLib.fog, HAZE);
  for (const sh of Object.values(THREE.ShaderLib)) if (sh.uniforms?.fogColor) Object.assign(sh.uniforms, HAZE);
  const ShaderChunk = THREE.ShaderChunk;
  ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vFogRay;\n#endif\n';
  // world-space ray from the camera: rotate the view-space position back by the transpose of the view rotation
  ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif\n';
  ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogRay;
  #ifdef FOG_EXP2
    uniform float fogDensity;
    ${hazeGLSL()}${LID}
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
`;
  ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogLen = length(vFogRay);
    vec3 fogDir = vFogRay / max(fogLen, 1e-3);
    // integral of density D * exp(-(y - base) / F) along the ray (finite as k -> 0)
    float fogFall = max(hzH.y, 1.0);
    float fogK = clamp(vFogRay.y / fogFall, -30.0, 30.0);
    float fogInt = abs(fogK) > 1e-3 ? (1.0 - exp(-fogK)) / fogK : 1.0;
    float fogH = max(hzH.z, 0.0) * exp(clamp((hzH.x - cameraPosition.y) / fogFall, -30.0, 30.0)) * fogLen * fogInt;
    float fogClear = mix(1.0, hzFar.z, hzFar.w * hzCity.w * smoothstep(${f4(atmosphere.far.from)}, ${f4(atmosphere.far.to)}, dot(fogDir.xz, hzFar.xy)));
    float fogDense = fogDensity + lidOf(vFogRay);
    float fogFactor = 1.0 - exp(-(fogDense * fogDense * vFogDepth * vFogDepth * fogClear * fogClear + max(fogH, 0.0) * fogClear));
    gl_FragColor.rgb = hushed(mix(gl_FragColor.rgb, ashHaze(fogDir, fogColor), fogFactor), cameraPosition + vFogRay);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
  #endif
#endif
`;
}

/** Write a colour (hex) times k into a plain uniform value. */
function setCol(THREE: typeof Three, along: { x: number; y: number; z: number }, hex: number, offset = 1) {
  const color = new THREE.Color(hex).multiplyScalar(offset);
  Object.assign(along, { x: color.r, y: color.g, z: color.b });
}

/** Point the shared haze at a resolved look (render/look.ts); skyAz: where the skyline stands (or null), city: how strongly it glows; far: whether one sees farther toward it. */
export function setHaze(THREE: typeof Three, look: ResolvedLook, skyAz: number | null, city = look.B.city, far = false) {
  const tone = look.T, height = atmosphere.height;
  setCol(THREE, HAZE.hzGlow.value, tone.glow.color);
  const glowDirection = unit3([tone.glow.dir[0], 0, tone.glow.dir[2]]);
  Object.assign(HAZE.hzGlowDir.value, { x: glowDirection[0], y: tone.glow.power, z: glowDirection[2], w: tone.glow.strength * (1 - look.cloudy * OVERCAST.glow) });
  setCol(THREE, HAZE.hzCity.value, atmosphere.city.color, city);
  Object.assign(HAZE.hzCityDir.value, { x: skyAz === null ? 1 : Math.cos(skyAz), y: skyAz === null ? 0 : Math.sin(skyAz), z: atmosphere.city.power, w: atmosphere.city.height });
  Object.assign(HAZE.hzSun.value, { x: look.key.dir[0], y: look.key.dir[1], z: look.key.dir[2], w: tone.scatterPower });
  setCol(THREE, HAZE.hzSunCol.value, tone.scatter, 1 - look.cloudy * OVERCAST.scatter);
  setCol(THREE, HAZE.hzFire.value, atmosphere.fireColor);
  Object.assign(HAZE.hzFires.value, { x: look.fires[0], y: look.fires[1], z: look.fires[2], w: look.fires[3] });
  Object.assign(HAZE.hzP.value, { x: atmosphere.horizonGain, y: atmosphere.horizonSharp, z: atmosphere.fireHeight, w: tone.glow.height });
  Object.assign(
    HAZE.hzFar.value,
    { x: HAZE.hzCityDir.value.x, y: HAZE.hzCityDir.value.y, z: atmosphere.far.share, w: far ? 1 - smoothstep(atmosphere.far.thick[0], atmosphere.far.thick[1], look.fogDensity) : 0 }
  );
  Object.assign(HAZE.hzH.value, { x: height.base + look.floor, y: height.falloff, z: height.density * (look.fogDensity / RENDER.fog.density) ** 0.7 });
}
