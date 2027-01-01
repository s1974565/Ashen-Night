import type * as Three from 'three';
import type { ResolvedLook, WeatherFlash } from '../types.ts';
// The sky dome: gradient, sun or moon, clouds, aurora, smoke over the distant fires and the glow of a flash.
import { ASHPALL, RENDER } from '../../config/index.ts';
import { clamp, lerp } from '../../core/math.ts';
import { colorDial, dial } from '../dawn.ts';
import { unit3 } from '../look.ts';
import { HAZE, f4, hazeGLSL } from './haze.ts';
import { SKY_NOISE } from './noise.ts';

const atmosphere = RENDER.atmosphere, sky = RENDER.sky, UNDER = ASHPALL.under;

/** GLSL `float ashPlumes(vec2 h2, float h, float time)`: leaning, turbulent smoke columns rising from each horizon fire. */
function plumesGLSL() {
  const PL = sky.plumes;
  const cols = atmosphere.fires.map((factor, index) => {
    const cx = f4(Math.cos(factor.az)), cz = f4(Math.sin(factor.az));
    return `s = h2.x * ${cz} - h2.y * ${cx};
      a = (s - h * ${PL.lean.toFixed(3)}) / (${f4(factor.width)} * ${PL.width.toFixed(3)} * max(0.5 + h * ${PL.spread.toFixed(2)}, 0.2));
      p += hzFires.${'xyzw'[index]} * step(0.0, dot(h2, vec2(${cx}, ${cz}))) * exp(-a * a) * billow(vec2(s * 16.0, h * 6.0 - time * ${PL.speed.toFixed(3)}));`;
  }).join('\n      ');
  return `float billow(vec2 q) { return 0.35 + 0.8 * skyNoise(q) + 0.45 * skyNoise(q * 2.3 + 5.1) - 0.2; }
    float ashPlumes(vec2 h2, float h, float time) {
      float p = 0.0, s, a;
      ${cols}
      return clamp(p, 0.0, 1.0) * smoothstep(0.0, 0.02, h) * (1.0 - smoothstep(${PL.top[0].toFixed(3)}, ${PL.top[1].toFixed(3)}, h)) * ${PL.opacity.toFixed(3)};
    }`;
}

/**
 * Sky dome. Alpha is 0 where the sky is open (the god-ray pass emits light only there) and rises with cloud cover.
 * Sun and moon are drawn in the shader so clouds pass in front of them.
 */
export function skyDome(THREE: typeof Three, fogColor: Three.IUniform<Three.Color>) {
  const clouds = sky.clouds, AU = sky.aurora;
  const c3 = () => ({ value: new THREE.Color() });
  const uniforms = {
    ...HAZE, fogCol: fogColor, time: { value: 0 },
    zenith: c3(), mid: c3(), horizon: c3(), moonCol: c3(), halo: c3(), sunCol: c3(), cloudUnder: c3(), cloudLit: c3(), aur1: c3(), aur2: c3(),
    flashCol: { value: new THREE.Color(RENDER.weather.flash.color) },
    moonDir: { value: new THREE.Vector3(0, 1, 0) }, moonU: { value: new THREE.Vector3(1, 0, 0) }, moonV: { value: new THREE.Vector3(0, 0, 1) },
    moonCos: { value: Math.cos(sky.moonSize) }, moonSin: { value: Math.sin(sky.moonSize) },
    sunDir: { value: new THREE.Vector4(0, -1, 0, 0) }, // xyz, w = angular radius (0 = no disc)
    aurora: { value: new THREE.Vector2(0, 0) }, // strength, phase seed
    cloud: { value: new THREE.Vector4(clouds.cover, clouds.soft, clouds.density, 0) }, // cover threshold, softness, density, flash response
    veil: { value: 0 }, // how much haze lies straight over the eye (sky/ashpall.ts), as the exponent that is squared: toward the horizon the way through it is longer
    flash: { value: new THREE.Vector4(0, 1, 0, 0) }, // xyz direction of the brightest flash, w strength
  };
  const mat = new THREE.ShaderMaterial({
    defines: { OCT: 4 },
    uniforms,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 zenith, mid, horizon, fogCol, moonCol, halo, sunCol, cloudUnder, cloudLit, aur1, aur2, flashCol, moonDir, moonU, moonV;
      uniform vec4 sunDir, cloud, flash;
      uniform vec2 aurora;
      uniform float moonCos, moonSin, time, veil;
      varying vec3 vDir;
      ${hazeGLSL()}
      ${SKY_NOISE}
      ${plumesGLSL()}
      void main() {
        vec3 d = vDir * inversesqrt(max(dot(vDir, vDir), 1e-8));
        float h = d.y;
        float hl = length(d.xz);
        vec2 h2 = hl > 1e-4 ? d.xz / hl : vec2(1.0, 0.0);
        vec3 hz = ashHaze(d, fogCol);
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.2, h));
        c = mix(c, zenith, smoothstep(0.15, 0.85, h));
        c = mix(hz, c, smoothstep(0.0, 0.3, h));
        // flickering glow of the distant fires just above the horizon
        c += hzFire.rgb * ashFires(h2) * exp(-max(h, 0.0) * 30.0) * (0.75 + ${atmosphere.fireFlicker.toFixed(3)} * (skyNoise(vec2(time * 1.7, h2.x * 9.0)) - 0.5));
        // smoke columns over the distant fires: dark against the glowing horizon, lit from below
        float plume = ashPlumes(h2, h, time);
        c = mix(c, mix(vec3(0.010, 0.009, 0.010), hzFire.rgb * ${sky.plumes.glow.toFixed(3)}, exp(-max(h, 0.0) * ${sky.plumes.glowFall.toFixed(2)})), plume);
        // aurora: drifting curtains in a band of elevation (ash-violet, or green over frost)
        if (aurora.x > 0.001) {
          float band = smoothstep(${AU.band[0].toFixed(3)}, ${(AU.band[0] + 0.12).toFixed(3)}, h) * (1.0 - smoothstep(${(AU.band[1] - 0.3).toFixed(3)}, ${AU.band[1].toFixed(3)}, h));
          float cur = skyFbm(h2 * 3.2 + vec2(time * ${AU.speed.toFixed(4)} + aurora.y, -time * ${(AU.speed * 0.6).toFixed(4)}));
          float folds = 0.5 + 0.5 * sin(dot(h2, vec2(19.0, 11.0)) + cur * 9.0 + time * 0.07);
          float rays = 0.6 + 0.4 * skyNoise(vec2(atan(h2.y, h2.x) * 60.0, time * 0.3));
          c += mix(aur1, aur2, smoothstep(0.3, 0.8, h + cur * 0.3)) * band * cur * cur * folds * rays * aurora.x;
        }
        // Sun disc clipped by the horizon.
        if (sunDir.w > 0.0) {
          float sd = dot(d, sunDir.xyz);
          float r = acos(clamp(sd, -1.0, 1.0)) / sunDir.w;
          c += sunCol * (1.0 - smoothstep(0.85, 1.0, r)) * step(0.0, h) + sunCol * 0.12 * exp(-r * 0.35);
        }
        // moon: halo, then a cratered disc
        float m = max(dot(d, moonDir), 0.0);
        c += halo * (pow(m, ${sky.halo[0].toFixed(1)}) * ${sky.halo[1].toFixed(3)} + pow(m, ${sky.halo[2].toFixed(1)}) * ${sky.halo[3].toFixed(3)});
        if (m > moonCos) {
          vec2 uv = vec2(dot(d, moonU), dot(d, moonV)) / moonSin;
          float r = clamp(length(uv), 0.0, 1.0);
          float craters = skyNoise(uv * 3.0 + 4.0) * 0.6 + skyNoise(uv * 7.0) * 0.4;
          float limb = sqrt(max(1.0 - r * r, 0.0));
          c = mix(c, moonCol * (0.55 + 0.45 * limb) * (0.78 + 0.22 * craters), (1.0 - smoothstep(0.94, 1.0, r)) * step(0.0, h));
        }
        // low clouds on a plane overhead, lit by the key light above, the haze glow below and a flash inside
        float occ = 0.0;
        float fl = flash.w * (0.35 + 0.65 * pow(max(dot(d, flash.xyz), 0.0), 3.0));
        if (h > 0.0) {
          vec2 cp = d.xz / max(h, 0.06) * ${(clouds.height * clouds.scale).toFixed(4)} + vec2(${clouds.speed[0].toFixed(2)}, ${clouds.speed[1].toFixed(2)}) * time * ${clouds.scale.toFixed(6)} * 10.0;
          float n = skyFbm(cp);
          float cov = smoothstep(cloud.x, cloud.x + cloud.y, n) * smoothstep(0.0, 0.14, h) * cloud.z;
          float thin = 1.0 - smoothstep(cloud.x, cloud.x + cloud.y * 2.0, n);
          vec3 cc = mix(cloudUnder, cloudLit, pow(m, 4.0) * 0.8 + thin * 0.35) + hz * ${clouds.glowLift.toFixed(3)} * (1.0 - smoothstep(0.0, 0.5, h));
          // silver lining: thin cloud edges near the moon catch its light
          cc += cloudLit * thin * (1.0 - thin) * 4.0 * pow(m, ${clouds.lining[0].toFixed(1)}) * ${clouds.lining[1].toFixed(2)};
          cc += flashCol * fl * (0.3 + n);
          c = mix(c, cc, cov);
          occ = cov;
        }
        c += flashCol * fl * 0.08;
        // under the ash: no sky at all but its uneven gray, a little paler where the moon must be
        if (veil > 0.0) {
          float over = veil / max(h, 0.03), hidden = 1.0 - exp(-over * over);
          float smear = h > 0.0 ? skyFbm(d.xz / max(h, 0.12) * ${UNDER.scale.toFixed(3)} + vec2(time * ${UNDER.drift.toFixed(4)}, 2.0)) : 0.5;
          vec3 lid = (hz - hzSunCol.rgb * pow(max(dot(d, hzSun.xyz), 0.0), max(hzSun.w, 1.0)) * ${(1 - UNDER.scatter).toFixed(3)} * smoothstep(0.1, 0.45, h)) * ${UNDER.tone.toFixed(3)} * mix(1.0, 0.55 + 0.9 * smear, ${UNDER.smear.toFixed(3)} * smoothstep(0.02, 0.4, h)) + halo * pow(m, 6.0) * ${UNDER.moon.toFixed(3)} + flashCol * fl * 0.2;
          c = mix(c, lid, hidden);
          occ = max(occ, hidden);
        }
        gl_FragColor = vec4(c, occ);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(sky.radius, 48, 24), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  const up = new THREE.Vector3(0, 1, 0);
  // Move the upper limb down to the horizon before switching from west to east.
  const sun = { x: 0, z: 0, radius: 0, top: 0 };
  function placeSun() {
    const dir = uniforms.sunDir.value;
    if (!sun.radius) return dir.set(0, -1, 0, 0);
    const elevation = sun.top - sun.radius, horizontal = Math.cos(elevation);
    return dir.set(sun.x * horizontal, Math.sin(elevation), sun.z * horizontal, sun.radius);
  }
  return {
    mesh,
    /** What setLook sets and a dawn moves (render/dawn.ts). */
    dials: [...[
      uniforms.zenith, uniforms.mid, uniforms.horizon, uniforms.moonCol, uniforms.halo,
      uniforms.cloudUnder, uniforms.cloudLit
    ].map((color) => colorDial(color.value)),
      dial(sun, 'x z radius', 'swap'), dial(sun, 'top', 'dip'), colorDial(uniforms.sunCol.value, 'dip'),
      dial(uniforms.aurora.value, 'x')],
    /** Colours, sun/moon placement, aurora and cloud cover for a look. */
    setLook(look: ResolvedLook, rnd: (value: number) => number) {
      const tone = look.T;
      uniforms.zenith.value.set(tone.sky.zenith);
      uniforms.mid.value.set(tone.sky.mid);
      uniforms.horizon.value.set(tone.sky.horizon);
      const md = new THREE.Vector3(...tone.moon.dir).normalize();
      uniforms.moonDir.value.copy(md);
      uniforms.moonU.value.copy(up).cross(md).normalize();
      uniforms.moonV.value.copy(md).cross(uniforms.moonU.value).normalize();
      uniforms.moonCol.value.set(tone.moon.color).multiplyScalar(tone.moon.intensity * (1 - look.cloudy * sky.overcast.moon));
      uniforms.halo.value.set(tone.moon.halo).multiplyScalar(1 - look.cloudy * sky.overcast.halo);
      const sd = tone.sunDisc;
      [sun.x, , sun.z] = unit3([tone.key.dir[0], 0, tone.key.dir[2]]);
      sun.radius = sd?.size ?? 0;
      sun.top = sd ? sd.below + sd.size : 0;
      uniforms.sunCol.value.set(sd?.color ?? 0).multiplyScalar(sd?.intensity ?? 0);
      placeSun();
      // overcast skies are darker: thick cloud lets little moonlight through and its lit edges vanish
      uniforms.cloudUnder.value.set(tone.cloudUnder).multiplyScalar(1 - look.cloudy * sky.overcast.cloudUnder);
      uniforms.cloudLit.value.set(tone.cloudLit).multiplyScalar(1 - look.cloudy * sky.overcast.cloudLit);
      const frost = look.biome === 'frost';
      uniforms.aur1.value.set(frost ? sky.aurora.frost : sky.aurora.color);
      uniforms.aur2.value.set(frost ? sky.aurora.frost2 : sky.aurora.color2);
      uniforms.aurora.value.set(Math.min(sky.aurora.max, look.aurora), rnd(3) * 40);
      uniforms.cloud.value.set(
        clamp(clouds.cover - look.cloud * 0.55, 0.05, 0.9), clouds.soft * (1 + look.cloudy * 0.6),
        look.heaps ? clamp(clouds.density + look.cloudy * 0.25, 0, 1) * lerp(sky.overcast.thin, 1, look.cloudy) : 0,
        0
      );
    },
    veil(offset: number) { uniforms.veil.value = offset; },
    update(time: number, flash: WeatherFlash) {
      placeSun();
      uniforms.time.value = time;
      uniforms.flash.value.set(flash.dir.x, flash.dir.y, flash.dir.z, flash.sky);
    },
  };
}
