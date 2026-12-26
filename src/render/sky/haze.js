// The haze every material shares: exponential height fog tinted by the horizon glow, the city, distant fires and the key light.
import { RENDER } from '../../config/index.js';
import { unit3 } from '../look.js';

const A = RENDER.atmosphere, OVERCAST = RENDER.sky.overcast;

// Plain {x, y, z, w} values: three's uniform cloning copies them by reference (only three.js math objects are cloned), so every
// material that receives these entries shares one live value. Missing entries read as 0 in GLSL; the haze code guards for that.
const v4 = () => ({ x: 0, y: 0, z: 0, w: 0 });
/** The live haze uniforms. */
export const HAZE = {
  hzGlow: { value: v4() }, // horizon glow colour (linear)
  hzGlowDir: { value: v4() }, // x, z: direction; y: power; w: strength
  hzCity: { value: v4() }, // city glow colour
  hzCityDir: { value: v4() }, // x, y: direction (X, Z); z: power; w: height sharpness
  hzSun: { value: v4() }, // xyz: key light direction; w: scatter power
  hzSunCol: { value: v4() }, // scatter colour
  hzFire: { value: v4() }, // fire colour
  hzFires: { value: v4() }, // strength of each horizon fire
  hzP: { value: v4() }, // horizon gain, horizon sharpness, fire height falloff, glow height falloff
  hzH: { value: v4() }, // height fog: base, falloff, density
};

/** A number as a GLSL literal with four decimals. */
export const f4 = (x) => x.toFixed(4);

/** GLSL: haze uniforms and `vec3 ashHaze(vec3 dir, vec3 base)`, the colour of the haze seen along a world direction. */
export function hazeGLSL() {
  const fires = A.fires.map((f, i) => {
    const angle = `acos(clamp(dot(h2, vec2(${f4(Math.cos(f.az))}, ${f4(Math.sin(f.az))})), -1.0, 1.0))`;
    return `a = ${angle} / ${f4(f.width)}; fire += hzFires.${'xyzw'[i]} * exp(-a * a);`;
  }).join('\n    ');
  return `
  uniform vec4 hzGlow, hzGlowDir, hzCity, hzCityDir, hzSun, hzSunCol, hzFire, hzFires, hzP, hzH;
  float ashFires(vec2 h2) {
    float fire = 0.0, a;
    ${fires}
    return fire;
  }
  vec3 ashHaze(vec3 d, vec3 base) {
    float hl = length(d.xz);
    vec2 h2 = hl > 1e-4 ? d.xz / hl : vec2(1.0, 0.0);
    float ay = abs(d.y);
    float horizon = exp(-ay * max(hzP.y, 0.5));
    float glow = pow(max(dot(h2, hzGlowDir.xz), 0.0), max(hzGlowDir.y, 1.0)) * exp(-ay * max(hzP.w, 0.5)) * hzGlowDir.w;
    float city = pow(max(dot(h2, hzCityDir.xy), 0.0), max(hzCityDir.z, 1.0)) * exp(-ay * max(hzCityDir.w, 0.5));
    float sun = pow(max(dot(d, hzSun.xyz), 0.0), max(hzSun.w, 1.0));
    float fire = ashFires(h2) * exp(-max(d.y, 0.0) * max(hzP.z, 0.5)) * horizon;
    return base * (1.0 + horizon * hzP.x) + hzGlow.rgb * glow + hzCity.rgb * city + hzSunCol.rgb * sun + hzFire.rgb * fire;
  }`;
}

let atmosphereInstalled = false;

/**
 * Replace three's exp2 fog chunks (once per page) with exponential height fog tinted by ashHaze, and register the haze uniforms
 * with every built-in shader and UniformsLib.fog (ShaderMaterials that merge UniformsLib.fog afterwards get them too).
 */
export function installAtmosphere(THREE) {
  if (atmosphereInstalled) return;
  atmosphereInstalled = true;
  Object.assign(THREE.UniformsLib.fog, HAZE);
  for (const sh of Object.values(THREE.ShaderLib)) if (sh.uniforms?.fogColor) Object.assign(sh.uniforms, HAZE);
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vFogRay;\n#endif\n';
  // world-space ray from the camera: rotate the view-space position back by the transpose of the view rotation
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif\n';
  C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogRay;
  #ifdef FOG_EXP2
    uniform float fogDensity;
    ${hazeGLSL()}
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
`;
  C.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogLen = length(vFogRay);
    vec3 fogDir = vFogRay / max(fogLen, 1e-3);
    // integral of density D * exp(-(y - base) / F) along the ray (finite as k -> 0)
    float fogFall = max(hzH.y, 1.0);
    float fogK = clamp(vFogRay.y / fogFall, -30.0, 30.0);
    float fogInt = abs(fogK) > 1e-3 ? (1.0 - exp(-fogK)) / fogK : 1.0;
    float fogH = max(hzH.z, 0.0) * exp(clamp((hzH.x - cameraPosition.y) / fogFall, -30.0, 30.0)) * fogLen * fogInt;
    float fogFactor = 1.0 - exp(-(fogDensity * fogDensity * vFogDepth * vFogDepth + max(fogH, 0.0)));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, ashHaze(fogDir, fogColor), fogFactor);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
  #endif
#endif
`;
}

/** Write a colour (hex) times k into a plain uniform value. */
function setCol(THREE, u, hex, k = 1) {
  const c = new THREE.Color(hex).multiplyScalar(k);
  Object.assign(u, { x: c.r, y: c.g, z: c.b });
}

/** Point the shared haze at a resolved look (render/look.js); skyAz is the skyline sector's centre azimuth (or null). */
export function setHaze(THREE, look, skyAz) {
  const T = look.T, H = A.height;
  setCol(THREE, HAZE.hzGlow.value, T.glow.color);
  const g = unit3([T.glow.dir[0], 0, T.glow.dir[2]]);
  Object.assign(HAZE.hzGlowDir.value, { x: g[0], y: T.glow.power, z: g[2], w: T.glow.strength * (1 - look.cloudy * OVERCAST.glow) });
  setCol(THREE, HAZE.hzCity.value, A.city.color, look.B.city);
  Object.assign(HAZE.hzCityDir.value, { x: skyAz === null ? 1 : Math.cos(skyAz), y: skyAz === null ? 0 : Math.sin(skyAz), z: A.city.power, w: A.city.height });
  Object.assign(HAZE.hzSun.value, { x: look.key.dir[0], y: look.key.dir[1], z: look.key.dir[2], w: T.scatterPower });
  setCol(THREE, HAZE.hzSunCol.value, T.scatter, 1 - look.cloudy * OVERCAST.scatter);
  setCol(THREE, HAZE.hzFire.value, A.fireColor);
  Object.assign(HAZE.hzFires.value, { x: look.fires[0], y: look.fires[1], z: look.fires[2], w: look.fires[3] });
  Object.assign(HAZE.hzP.value, { x: A.horizonGain, y: A.horizonSharp, z: A.fireHeight, w: T.glow.height });
  Object.assign(HAZE.hzH.value, { x: H.base, y: H.falloff, z: H.density * (look.fogDensity / RENDER.fog.density) ** 0.7, w: 0 });
}
