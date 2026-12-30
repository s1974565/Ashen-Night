// The sky dome: gradient, sun or moon, clouds, aurora, smoke over the distant fires and the glow of a flash.
import { ASHPALL, RENDER } from '../../config/index.js';
import { clamp, lerp } from '../../core/math.js';
import { colorDial, dial } from '../dawn.js';
import { unit3 } from '../look.js';
import { HAZE, f4, hazeGLSL } from './haze.js';
import { SKY_NOISE } from './noise.js';

const A = RENDER.atmosphere, S = RENDER.sky, UNDER = ASHPALL.under;

/** GLSL `float ashPlumes(vec2 h2, float h, float time)`: leaning, turbulent smoke columns rising from each horizon fire. */
function plumesGLSL() {
  const PL = S.plumes;
  const cols = A.fires.map((f, i) => {
    const cx = f4(Math.cos(f.az)), cz = f4(Math.sin(f.az));
    return `s = h2.x * ${cz} - h2.y * ${cx};
      a = (s - h * ${PL.lean.toFixed(3)}) / (${f4(f.width)} * ${PL.width.toFixed(3)} * max(0.5 + h * ${PL.spread.toFixed(2)}, 0.2));
      p += hzFires.${'xyzw'[i]} * step(0.0, dot(h2, vec2(${cx}, ${cz}))) * exp(-a * a) * billow(vec2(s * 16.0, h * 6.0 - time * ${PL.speed.toFixed(3)}));`;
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
export function skyDome(THREE, fogColor) {
  const C = S.clouds, AU = S.aurora;
  const c3 = () => ({ value: new THREE.Color() });
  const u = {
    ...HAZE, fogCol: fogColor, time: { value: 0 },
    zenith: c3(), mid: c3(), horizon: c3(), moonCol: c3(), halo: c3(), sunCol: c3(), cloudUnder: c3(), cloudLit: c3(), aur1: c3(), aur2: c3(),
    flashCol: { value: new THREE.Color(RENDER.weather.flash.color) },
    moonDir: { value: new THREE.Vector3(0, 1, 0) }, moonU: { value: new THREE.Vector3(1, 0, 0) }, moonV: { value: new THREE.Vector3(0, 0, 1) },
    moonCos: { value: Math.cos(S.moonSize) }, moonSin: { value: Math.sin(S.moonSize) },
    sunDir: { value: new THREE.Vector4(0, -1, 0, 0) }, // xyz, w = angular radius (0 = no disc)
    aurora: { value: new THREE.Vector2(0, 0) }, // strength, phase seed
    cloud: { value: new THREE.Vector4(C.cover, C.soft, C.density, 0) }, // cover threshold, softness, density, flash response
    veil: { value: 0 }, // how much haze lies straight over the eye (sky/ashpall.js), as the exponent that is squared: toward the horizon the way through it is longer
    flash: { value: new THREE.Vector4(0, 1, 0, 0) }, // xyz direction of the brightest flash, w strength
  };
  const mat = new THREE.ShaderMaterial({
    defines: { OCT: 4 },
    uniforms: u,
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
        c += hzFire.rgb * ashFires(h2) * exp(-max(h, 0.0) * 30.0) * (0.75 + ${A.fireFlicker.toFixed(3)} * (skyNoise(vec2(time * 1.7, h2.x * 9.0)) - 0.5));
        // smoke columns over the distant fires: dark against the glowing horizon, lit from below
        float plume = ashPlumes(h2, h, time);
        c = mix(c, mix(vec3(0.010, 0.009, 0.010), hzFire.rgb * ${S.plumes.glow.toFixed(3)}, exp(-max(h, 0.0) * ${S.plumes.glowFall.toFixed(2)})), plume);
        // aurora: drifting curtains in a band of elevation (ash-violet, or green over frost)
        if (aurora.x > 0.001) {
          float band = smoothstep(${AU.band[0].toFixed(3)}, ${(AU.band[0] + 0.12).toFixed(3)}, h) * (1.0 - smoothstep(${(AU.band[1] - 0.3).toFixed(3)}, ${AU.band[1].toFixed(3)}, h));
          float cur = skyFbm(h2 * 3.2 + vec2(time * ${AU.speed.toFixed(4)} + aurora.y, -time * ${(AU.speed * 0.6).toFixed(4)}));
          float folds = 0.5 + 0.5 * sin(dot(h2, vec2(19.0, 11.0)) + cur * 9.0 + time * 0.07);
          float rays = 0.6 + 0.4 * skyNoise(vec2(atan(h2.y, h2.x) * 60.0, time * 0.3));
          c += mix(aur1, aur2, smoothstep(0.3, 0.8, h + cur * 0.3)) * band * cur * cur * folds * rays * aurora.x;
        }
        // sun disc sinking into the horizon (dusk), with a hot core
        if (sunDir.w > 0.0) {
          float sd = dot(d, sunDir.xyz);
          float r = acos(clamp(sd, -1.0, 1.0)) / sunDir.w;
          c += sunCol * (1.0 - smoothstep(0.85, 1.0, r)) * step(0.0, h) + sunCol * 0.12 * exp(-r * 0.35);
        }
        // moon: halo, then a cratered disc
        float m = max(dot(d, moonDir), 0.0);
        c += halo * (pow(m, ${S.halo[0].toFixed(1)}) * ${S.halo[1].toFixed(3)} + pow(m, ${S.halo[2].toFixed(1)}) * ${S.halo[3].toFixed(3)});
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
          vec2 cp = d.xz / max(h, 0.06) * ${(C.height * C.scale).toFixed(4)} + vec2(${C.speed[0].toFixed(2)}, ${C.speed[1].toFixed(2)}) * time * ${C.scale.toFixed(6)} * 10.0;
          float n = skyFbm(cp);
          float cov = smoothstep(cloud.x, cloud.x + cloud.y, n) * smoothstep(0.0, 0.14, h) * cloud.z;
          float thin = 1.0 - smoothstep(cloud.x, cloud.x + cloud.y * 2.0, n);
          vec3 cc = mix(cloudUnder, cloudLit, pow(m, 4.0) * 0.8 + thin * 0.35) + hz * ${C.glowLift.toFixed(3)} * (1.0 - smoothstep(0.0, 0.5, h));
          // silver lining: thin cloud edges near the moon catch its light
          cc += cloudLit * thin * (1.0 - thin) * 4.0 * pow(m, ${C.lining[0].toFixed(1)}) * ${C.lining[1].toFixed(2)};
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
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(S.radius, 48, 24), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  const up = new THREE.Vector3(0, 1, 0);
  return {
    mesh,
    /** What setLook sets and a dawn moves (render/dawn.js). */
    dials: [...[u.zenith, u.mid, u.horizon, u.moonCol, u.halo, u.sunCol, u.cloudUnder, u.cloudLit].map((c) => colorDial(c.value)),
      dial(u.sunDir.value, 'x y z w'), dial(u.aurora.value, 'x')],
    /** Colours, sun/moon placement, aurora and cloud cover for a look. */
    setLook(look, rnd) {
      const T = look.T;
      u.zenith.value.set(T.sky.zenith);
      u.mid.value.set(T.sky.mid);
      u.horizon.value.set(T.sky.horizon);
      const md = new THREE.Vector3(...T.moon.dir).normalize();
      u.moonDir.value.copy(md);
      u.moonU.value.copy(up).cross(md).normalize();
      u.moonV.value.copy(md).cross(u.moonU.value).normalize();
      u.moonCol.value.set(T.moon.color).multiplyScalar(T.moon.intensity * (1 - look.cloudy * S.overcast.moon));
      u.halo.value.set(T.moon.halo).multiplyScalar(1 - look.cloudy * S.overcast.halo);
      const sd = T.sunDisc;
      if (sd) {
        const g = unit3([T.key.dir[0], 0, T.key.dir[2]]);
        u.sunDir.value.set(g[0] * Math.cos(sd.below), Math.sin(sd.below), g[2] * Math.cos(sd.below), sd.size);
        u.sunCol.value.set(sd.color).multiplyScalar(sd.intensity);
      } else u.sunDir.value.set(0, -1, 0, 0);
      // overcast skies are darker: thick cloud lets little moonlight through and its lit edges vanish
      u.cloudUnder.value.set(T.cloudUnder).multiplyScalar(1 - look.cloudy * S.overcast.cloudUnder);
      u.cloudLit.value.set(T.cloudLit).multiplyScalar(1 - look.cloudy * S.overcast.cloudLit);
      const frost = look.biome === 'frost';
      u.aur1.value.set(frost ? S.aurora.frost : S.aurora.color);
      u.aur2.value.set(frost ? S.aurora.frost2 : S.aurora.color2);
      u.aurora.value.set(Math.min(S.aurora.max, look.aurora), rnd(3) * 40);
      u.cloud.value.set(clamp(C.cover - look.cloud * 0.55, 0.05, 0.9), C.soft * (1 + look.cloudy * 0.6), look.heaps ? clamp(C.density + look.cloudy * 0.25, 0, 1) * lerp(S.overcast.thin, 1, look.cloudy) : 0, 0);
    },
    veil(k) { u.veil.value = k; },
    update(time, flash) {
      u.time.value = time;
      u.flash.value.set(flash.dir.x, flash.dir.y, flash.dir.z, flash.sky);
    },
  };
}
