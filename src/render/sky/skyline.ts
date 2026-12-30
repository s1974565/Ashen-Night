import type * as Three from 'three';
import type { ResolvedLook, HeightAt } from '../types.ts';
// The distant settlement beyond the battlefield: building silhouettes on the far terrain with lit windows.
import { RENDER } from '../../config/index.ts';
import { lerp } from '../../core/math.ts';
import { hash2 } from '../../core/noise.ts';
import { hashGLSL } from '../groundglsl.ts';

const SK = RENDER.sky.skyline;

const between = ([azimuth, end]: readonly number[], progress: number) => lerp(azimuth, end, progress);

/** Facades standing on the ground plane, gathered into one indexed geometry for the skyline material. */
function createFacades() {
  const pos: number[] = [], facade: number[] = [], roof: number[] = [], index: number[] = [];
  return {
    /** A wall from (x0, y0) to (x1, y1), h units high over base; seed 0..1; stack: a smokestack with a flare instead of windows. */
    add(x0: number, y0: number, x1: number, y1: number, base: number, height: number, seed: number, stack?: boolean) {
      const second = pos.length / 3, along = Math.hypot(x1 - x0, y1 - y0);
      const off = seed * 4000;
      for (const [posX, posY, posZ, localAlong] of [[x0, y0, base - 40, 0], [x1, y1, base - 40, 1], [x1, y1, base + height, 1], [x0, y0, base + height, 0]]) {
        pos.push(posX, posZ, posY);
        facade.push(off + localAlong * along, posZ - base, seed, stack ? 1 : 0);
        roof.push(localAlong, height);
      }
      index.push(second, second + 1, second + 2, second, second + 2, second + 3);
    },
    geometry(THREE: typeof Three) {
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
export function* buildSkyline(
  THREE: typeof Three, mat: Three.ShaderMaterial, style: NonNullable<ResolvedLook['B']['skyline']>,
  rnd: (value: number) => number, density: number,
  horizon: { centre: number[]; radius: number; heightAt: HeightAt }
) {
  const district: typeof SK.town & { stacks?: typeof SK.industrial.stacks; light2?: number } = SK[style];
  const facades = createFacades();
  const [cx, cy] = horizon.centre;
  const sectors = Array.from({ length: district.sectors }, (_, sectorIndex) => ({ az: rnd(10 + sectorIndex) * Math.PI * 2, arc: district.arc * (0.6 + rnd(20 + sectorIndex) * 0.8) }));
  let buildingIndex = 0;
  for (const sc of sectors) {
    for (let row = 0; row < SK.rows; row++) {
      const dist = horizon.radius + between(SK.reach, row / Math.max(1, SK.rows - 1));
      for (let azimuth = sc.az - sc.arc / 2; azimuth < sc.az + sc.arc / 2;) {
        if (++buildingIndex % 16 === 0) yield;
        const random = (seed: number) => hash2(buildingIndex, seed, 313);
        const arcWidth = between(district.width, random(1)) / dist;
        if (random(2) < district.density * density) {
          const distance = dist + (random(9) - 0.5) * SK.scatter;
          const at = (az: number): [number, number] => [cx + Math.cos(az) * distance, cy + Math.sin(az) * distance];
          const from = at(azimuth), to = at(azimuth + arcWidth);
          const base = Math.min(horizon.heightAt(...from), horizon.heightAt(...to));
          const edge = 1 - Math.abs(azimuth - sc.az) / (sc.arc / 2);
          const height = between(district.height, Math.pow(random(3), 2.2) * (0.35 + 0.65 * edge) * (1 - row * 0.15));
          facades.add(...from, ...to, base, height, random(4), false);
          if (district.stacks && random(5) < district.stacks.chance) {
            const stackAzimuth = azimuth + arcWidth * 0.4;
            facades.add(...at(stackAzimuth), ...at(stackAzimuth + district.stacks.width / distance), base, height + between(district.stacks.height, random(6)), random(7), true);
          }
        }
        azimuth += arcWidth * (0.7 + random(8) * 0.8);
      }
    }
  }
  const uniforms = mat.uniforms;
  uniforms.color.value.set(district.color);
  uniforms.light.value.set(district.light).multiplyScalar(SK.windowGain);
  uniforms.light2.value.set(district.light2 ?? district.light).multiplyScalar(SK.windowGain);
  uniforms.flare.value.set(district.stacks?.flare ?? district.light).multiplyScalar(SK.flareGain);
  uniforms.lit.value = district.lit;
  const mesh = new THREE.Mesh(facades.geometry(THREE), mat);
  mesh.name = 'skyline';
  mesh.renderOrder = 0.5; // after the ground: where their depths tie, the buildings win
  return { mesh, az: sectors.reduce((stackAzimuth, sectorIndex) => (sectorIndex.arc > stackAzimuth.arc ? sectorIndex : stackAzimuth)).az };
}

/** Facades of the distant settlement: lit windows, blinkers and gas flares; buildSkyline sets its colours per map. */
export function skylineMaterial(THREE: typeof Three) {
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
        if (hzH.w > 0.0 && hzH.w >= wHash(floor(gl_FragCoord.xy))) discard; // from high above it would be boards that stand about: there the sky draws the land (sky/capital.ts)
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
