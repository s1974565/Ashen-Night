// The distant settlement beyond the battlefield: building silhouettes on the far terrain with lit windows.
import { RENDER } from '../../config/index.js';
import { lerp } from '../../core/math.js';
import { hash2 } from '../../core/noise.js';
import { hashGLSL } from '../groundglsl.js';

const SK = RENDER.sky.skyline;

const between = ([a, b], t) => lerp(a, b, t);

/** Facades standing on the ground plane, gathered into one indexed geometry for the skyline material. */
function createFacades() {
  const pos = [], facade = [], roof = [], index = [];
  return {
    /** A wall from (x0, y0) to (x1, y1), h units high over base; seed 0..1; stack: a smokestack with a flare instead of windows. */
    add(x0, y0, x1, y1, base, h, seed, stack) {
      const b = pos.length / 3, along = Math.hypot(x1 - x0, y1 - y0);
      const off = seed * 4000;
      for (const [x, y, z, u] of [[x0, y0, base - 40, 0], [x1, y1, base - 40, 1], [x1, y1, base + h, 1], [x0, y0, base + h, 0]]) {
        pos.push(x, z, y);
        facade.push(off + u * along, z - base, seed, stack ? 1 : 0);
        roof.push(u, h);
      }
      index.push(b, b + 1, b + 2, b, b + 2, b + 3);
    },
    geometry(THREE) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('sk', new THREE.Float32BufferAttribute(facade, 4)); // x: units along the facade, y: height above its base, z: seed, w: 1 = smokestack
      geo.setAttribute('sk2', new THREE.Float32BufferAttribute(roof, 2)); // x: 0..1 across the facade, y: roof height
      geo.setIndex(index);
      geo.computeBoundingSphere();
      return geo;
    },
  };
}

/**
 * Step generator: sectors of buildings a few rows deep, taller toward the sector centre and the near row, and (industrial)
 * smokestacks with gas flares. World-fixed and fogged like the land, but the window lights fade slower than the walls so a
 * town reads as lights on a far hillside. Returns {mesh, az: azimuth of the widest sector}.
 */
export function* buildSkyline(THREE, mat, look, rnd, density, horizon) {
  const D = SK[look.B.skyline];
  const facades = createFacades();
  const [cx, cy] = horizon.centre;
  const sectors = Array.from({ length: D.sectors }, (_, s) => ({ az: rnd(10 + s) * Math.PI * 2, arc: D.arc * (0.6 + rnd(20 + s) * 0.8) }));
  let k = 0;
  for (const sc of sectors) {
    for (let row = 0; row < SK.rows; row++) {
      const dist = horizon.radius + between(SK.reach, row / Math.max(1, SK.rows - 1));
      for (let a = sc.az - sc.arc / 2; a < sc.az + sc.arc / 2;) {
        if (++k % 16 === 0) yield;
        const r = (j) => hash2(k, j, 313);
        const w = between(D.width, r(1)) / dist;
        if (r(2) < D.density * density) {
          const d = dist + (r(9) - 0.5) * SK.scatter;
          const at = (az) => [cx + Math.cos(az) * d, cy + Math.sin(az) * d];
          const from = at(a), to = at(a + w);
          const base = Math.min(horizon.heightAt(...from), horizon.heightAt(...to));
          const edge = 1 - Math.abs(a - sc.az) / (sc.arc / 2);
          const h = between(D.height, Math.pow(r(3), 2.2) * (0.35 + 0.65 * edge) * (1 - row * 0.15));
          facades.add(...from, ...to, base, h, r(4), false);
          if (D.stacks && r(5) < D.stacks.chance) {
            const m = a + w * 0.4;
            facades.add(...at(m), ...at(m + D.stacks.width / d), base, h + between(D.stacks.height, r(6)), r(7), true);
          }
        }
        a += w * (0.7 + r(8) * 0.8);
      }
    }
  }
  const u = mat.uniforms;
  u.color.value.set(D.color);
  u.light.value.set(D.light).multiplyScalar(SK.windowGain);
  u.light2.value.set(D.light2 ?? D.light).multiplyScalar(SK.windowGain);
  u.flare.value.set(D.stacks?.flare ?? D.light).multiplyScalar(SK.flareGain);
  u.lit.value = D.lit;
  const mesh = new THREE.Mesh(facades.geometry(THREE), mat);
  mesh.name = 'skyline';
  mesh.renderOrder = 0.5; // after the ground: where their depths tie, the buildings win
  return { mesh, az: sectors.reduce((m, s) => (s.arc > m.arc ? s : m)).az };
}

/** Facades of the distant settlement: lit windows, blinkers and gas flares; buildSkyline sets its colours per map. */
export function skylineMaterial(THREE) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      color: { value: new THREE.Color() },
      light: { value: new THREE.Color() },
      light2: { value: new THREE.Color() },
      blink: { value: new THREE.Color(SK.blink).multiplyScalar(SK.blinkGain) },
      flare: { value: new THREE.Color() },
      lit: { value: 0 },
      time: { value: 0 },
    }]),
    vertexShader: `attribute vec4 sk; attribute vec2 sk2; varying vec4 vSk; varying vec2 vSk2;
      #include <fog_pars_vertex>
      void main() {
        vSk = sk; vSk2 = sk2;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 color, light, light2, blink, flare; uniform float lit, time; varying vec4 vSk; varying vec2 vSk2;
      #include <fog_pars_fragment>
      ${hashGLSL('wHash')}
      void main() {
        if (hzH.w > 0.0 && hzH.w >= wHash(floor(gl_FragCoord.xy))) discard; // from high above it would be boards that stand about: there the sky draws the land (sky/capital.js)
        float h = max(vSk.y, 0.0), roof = vSk2.y;
        vec3 glow = vec3(0.0);
        if (vSk.w < 0.5) {
          vec2 g = vec2(vSk.x / 18.0, h / 16.0);
          vec2 cell = floor(g), f = fract(g);
          float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.25, f.y) * step(f.y, 0.75) * step(h, roof - 14.0);
          float on = step(wHash(cell + vSk.z * 97.0), lit) * win;
          float flick = 0.75 + 0.25 * step(0.5, wHash(cell + floor(time * 0.15)));
          glow = mix(light, light2, step(0.8, wHash(cell * 1.7))) * on * flick * smoothstep(0.0, 30.0, h);
          // aviation blinker on tall towers
          float tall = step(320.0, roof) * step(roof - 12.0, h) * step(abs(vSk2.x - 0.5), 0.18);
          glow += blink * tall * step(0.55, fract(time * 0.6 + vSk.z * 7.0));
        } else {
          glow = flare * (0.65 + 0.35 * sin(time * 9.0 + vSk.z * 50.0)) * smoothstep(roof - 30.0, roof, h);
        }
        gl_FragColor = vec4(color, 1.0);
        #include <fog_fragment>
        // emissive lights cut through the haze better than the walls do
        float keep = 1.0;
        #if defined(USE_FOG) && defined(FOG_EXP2)
          keep = exp(-fogDensity * fogDensity * vFogDepth * vFogDepth * 0.35);
        #endif
        gl_FragColor.rgb += glow * keep;
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide, fog: true,
  });
}
