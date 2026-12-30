// Weather around the camera: rain streaks with ground splashes, snow and ash flakes (with embers), drifting mist banks, and now and then
// a flash far behind the clouds of a storm. Every system is GPU-animated in a box that wraps around the camera; the wind vector drives all of it. Mood only: alphas stay
// low so a threat is never hidden.
import type { World, GameEvent } from '../sim/types.ts';
import type { GameMap } from '../sim/terrain.ts';
import type { RenderContext, ResolvedLook, MaterialLibrary, HeightAt, RenderEnv } from './types.ts';
import type * as Three from 'three';
import { RENDER } from '../config/index.ts';
import { clamp, lerp, smoothstep } from '../core/math.ts';
import { farFlash } from '../core/world/farflash.ts';
import { hash2 } from '../core/noise.ts';
import { colorDial } from './dawn.ts';
import { prefixUploader, standingQuads } from './geometry.ts';

type Beam = RenderEnv['lights']['beam'];
type FlashEvent = { n: number; bearing: number; rise: number; strength: number };
type WeatherUniforms = Record<string, Three.IUniform>;

const weatherLook = RENDER.weather;
const FAR = weatherLook.flash.far;

/**
 * Create the weather systems once per renderer; setLook(look, map, hAt) arms them for a map. flash = { light (0..1 scene
 * flash), sky (0..1 cloud glow), dust (0..1 stirred up by a fallen lid), dir (Vector3 toward the brightest flash) } is read by the renderer and the sky each frame.
 */
export function createWeather(ctx: RenderContext) {
  const { THREE, materials } = ctx;
  const group = new THREE.Group();
  group.name = 'weather';
  // beam: the camera floodlight in world space (xyz position, w range), beamDir (xyz, w = cos of the half angle), beamCol (0 = off):
  // rain, flakes and mist inside the cone catch its light, which is what makes a headlight read in bad weather
  const shared = { time: { value: 0 }, camPos: { value: new THREE.Vector3() }, wind: { value: new THREE.Vector3() }, light: { value: new THREE.Color(1, 1, 1) },
    beam: { value: new THREE.Vector4() }, beamDir: { value: new THREE.Vector4(0, -1, 0, 1) }, beamCol: { value: new THREE.Color(0, 0, 0) } };
  const rain = rainStreaks(THREE, shared);
  const flakes = flakeField(THREE, materials, shared, 'snow');
  const ash = flakeField(THREE, materials, shared, 'ash');
  const splashes = splashPool(THREE, materials, shared);
  const mist = mistBanks(THREE, materials, shared);
  const falling = new THREE.Group();
  falling.add(rain.mesh, flakes.points, ash.points);
  group.add(falling, splashes.points, mist.mesh);
  const flash = { light: 0, sky: 0, dust: 0, dir: new THREE.Vector3(0, 1, 0), at: new THREE.Vector3() };
  const st = { look: null as ResolvedLook | null, hAt: (() => 0) as HeightAt, pulses: [] as { t: number; k: number }[], fell: -Infinity, seen: Infinity, floor: 0 };
  const lightBase = new THREE.Color();

  /** A flash far behind the clouds: a few soft pulses, each fainter than the first. */
  function flicker({ n: amount, bearing, rise, strength }: FlashEvent, time: number) {
    const sample = (salt: number) => hash2(amount, salt, 5), count = Math.round(lerp(FAR.pulses[0], FAR.pulses[1], sample(0)));
    for (let index = 0, elapsed = time; index < count; index++, elapsed += lerp(FAR.apart[0], FAR.apart[1], sample(index + 10))) st.pulses.push({
      t: elapsed, k: strength * (index ? lerp(0.4, 0.85, sample(index)) : 1)
    });
    flash.dir.set(Math.cos(bearing), rise, Math.sin(bearing)).normalize();
    flash.at.set(shared.camPos.value.x, st.floor, shared.camPos.value.z);
  }

  /** The light that rain, flakes and mist catch. */
  function tint(look: ResolvedLook) {
    lightBase.set(look.T.hemi.sky).lerp(new THREE.Color(look.key.color), 0.5).multiplyScalar(0.5 + look.key.intensity * 0.25);
  }

  return {
    group, flash, tint,
    dials: [colorDial(lightBase)], // what tint sets (render/dawn.ts)
    /** Arm the systems for a map's look (counts follow the quality preset and weather intensity). */
    setLook(look: ResolvedLook, map: GameMap, hAt: HeightAt) {
      st.look = look;
      st.hAt = hAt;
      st.floor = hAt(map.arena.w / 2, map.arena.h / 2);
      st.pulses.length = 0;
      st.fell = -Infinity;
      st.seen = Infinity;
      const quality = ctx.quality, particlesLook = look.particles;
      shared.wind.value.set(look.wind[0], 0, look.wind[1]);
      tint(look);
      rain.setCount(Math.round((quality.rain || 0) * (particlesLook.rain || 0)), look.weather === 'storm' ? 1.25 : 1);
      flakes.setCount(Math.round((quality.snow || 0) * (particlesLook.snow || 0)));
      ash.setCount(Math.round((quality.ash || 0) * (particlesLook.ash || 0)));
      splashes.setCount(Math.round((quality.splashes || 0) * (particlesLook.splashes || 0)));
      mist.setCount(Math.round((quality.mist || 0) * (particlesLook.mist || 0)), look.fogColor);
    },
    /** A falling lid stirs up the haze (flash.dust). */
    handleEvent(ev: GameEvent, time: number) {
      if (ev.type === 'roofFall') st.fell = time;
    },
    /** w: the world; beam = { pos, dir (Vector3), cos, range, color (Color, linear radiance scale) } of the camera floodlight. */
    update(world: World, camera: Three.PerspectiveCamera, time: number, dt: number, beam: Beam) {
      shared.time.value = time;
      if (beam) {
        shared.beam.value.set(beam.pos.x, beam.pos.y, beam.pos.z, beam.range);
        shared.beamDir.value.set(beam.dir.x, beam.dir.y, beam.dir.z, beam.cos);
        shared.beamCol.value.copy(beam.color);
      }
      shared.camPos.value.copy(camera.position);
      const look = st.look, cam = shared.camPos.value;
      if (!look) return;
      const seen = farFlash(world.map, st.seen, world.time);
      st.seen = world.time;
      if (seen) flicker(seen, time);
      let level = 0;
      for (let index = st.pulses.length - 1; index >= 0; index--) {
        const pulse = st.pulses[index], age = time - pulse.t;
        if (age < 0) continue;
        level = Math.max(level, pulse.k * Math.exp(-age * FAR.decay));
        if (age > FAR.over) st.pulses.splice(index, 1);
      }
      flash.light = level * FAR.ground;
      const fell = time - st.fell;
      flash.dust = clamp(fell / weatherLook.stir.rise, 0, 1) * (1 - smoothstep(weatherLook.stir.rise, weatherLook.stir.rise + weatherLook.stir.fade, fell));
      flash.sky = Math.min(level * weatherLook.flash.skyGain, weatherLook.flash.maxSky);
      shared.light.value.copy(lightBase).multiplyScalar(1 + flash.light * 6);
      falling.visible = cam.y - st.floor < weatherLook.under; // what falls out of the clouds does so far below them
      splashes.update(time, shared.camPos.value, st.hAt);
      mist.update(time, dt, shared.camPos.value, st.hAt, look.wind);
    },
    dispose() {
      for (const object of [rain.mesh, flakes.points, ash.points, splashes.points, mist.mesh]) {
        object.geometry.dispose();
        object.material.dispose();
      }
    },
  };
}

/** Wrap a point into the box around the camera (GLSL, shared by the falling systems). */
const WRAP = `vec3 wrapBox(vec3 p, vec3 cam, vec3 box, float lift) {
    vec3 c = cam + vec3(0.0, lift, 0.0);
    return mod(p - c + box * 0.5, box) - box * 0.5 + c;
  }
  uniform vec4 beam, beamDir;
  // 0..1: how much of the floodlight a point in the world catches (soft cone edge, falls off with distance)
  float beamAt(vec3 p) {
    vec3 r = p - beam.xyz;
    float d = length(r);
    float c = d > 1e-3 ? dot(r / d, beamDir.xyz) : 0.0;
    float edge = smoothstep(beamDir.w, beamDir.w + max(1.0 - beamDir.w, 1e-3) * 0.6, c);
    float fall = 1.0 - smoothstep(0.0, max(beam.w, 1.0), d);
    return edge * fall * fall * smoothstep(${weatherLook.beam.near[0].toFixed(1)}, ${weatherLook.beam.near[1].toFixed(1)}, d);
  }`;

/** Rain: instanced camera-facing streaks stretched along their velocity (wind + fall), fading at the box edge. */
function rainStreaks(THREE: typeof Three, shared: WeatherUniforms) {
  const rainLook = weatherLook.rain, max = Math.max(...Object.values(RENDER.quality).map((preset) => preset.rain || 0));
  const geo = standingQuads(THREE);
  const seed = new Float32Array(max * 4);
  for (let index = 0; index < max; index++) seed.set([hash2(index, 1, 51), hash2(index, 2, 51), hash2(index, 3, 51), hash2(index, 4, 51)], index * 4);
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  const uniforms = { ...shared, box: { value: new THREE.Vector3(rainLook.box[0], rainLook.box[1], rainLook.box[0]) }, fall: { value: rainLook.fall }, tint: { value: new THREE.Color(rainLook.color) },
    alpha: { value: rainLook.alpha }, pxSize: { value: 0.002 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `uniform float time, fall, pxSize; uniform vec3 camPos, wind, box; attribute vec4 seed; varying float vA; varying float vX; varying float vBeam;
      ${WRAP}
      void main() {
        vec3 vel = vec3(wind.x, -fall, wind.z) * (0.85 + 0.3 * seed.w);
        vec3 head = wrapBox(seed.xyz * box + vel * time, camPos, box, box.y * 0.25);
        vec3 tail = head - vel * ${rainLook.length.toFixed(3)};
        vec4 a = viewMatrix * vec4(head, 1.0), b = viewMatrix * vec4(tail, 1.0);
        vec2 dir = a.xy - b.xy;
        float dl = length(dir);
        dir = dl > 1e-4 ? dir / dl : vec2(0.0, 1.0);
        vec4 mv = mix(b, a, position.y);
        // never thinner than ${rainLook.minPx} px: far drops widen and fade so their brightness stays put
        float w = max(${rainLook.width.toFixed(2)}, -mv.z * pxSize * ${rainLook.minPx.toFixed(1)});
        mv.xy += vec2(-dir.y, dir.x) * position.x * w;
        float d = length(head - camPos);
        vA = (1.0 - smoothstep(box.x * 0.3, box.x * 0.5, d)) * smoothstep(${rainLook.near[0].toFixed(1)}, ${rainLook.near[1].toFixed(1)}, d) * position.y * ${rainLook.width.toFixed(2)} / w;
        vX = position.x;
        vBeam = beamAt(head) * (0.6 + 0.8 * seed.w);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 tint, light, beamCol; uniform float alpha; varying float vA; varying float vX; varying float vBeam;
      void main() {
        float x = vX * 2.0, prof = (1.0 - x * x) * (1.0 - x * x); // soft round edge across the streak
        float a = vA * prof * alpha;
        gl_FragColor = vec4((tint * light + beamCol * vBeam) * a, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.name = 'rain';
  mesh.onBeforeRender = (renderer: Three.WebGLRenderer, scene: Three.Scene, camera: Three.PerspectiveCamera) => {
    uniforms.pxSize.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, renderer.domElement.height); // view units per pixel at depth 1
  };
  return {
    mesh,
    setCount(count: number, heavier: number) {
      geo.instanceCount = Math.min(count, max);
      mesh.visible = count > 0;
      uniforms.fall.value = rainLook.fall * heavier;
    },
  };
}

/** Snow or ash: soft points drifting down with sway and wind; ash carries a few glowing embers. */
function flakeField(THREE: typeof Three, materials: MaterialLibrary, shared: WeatherUniforms, kind: 'snow' | 'ash') {
  const fall = weatherLook[kind] as typeof weatherLook.ash, share = kind === 'ash' ? Math.max(1, ...Object.values(RENDER.places).map((place) => ('ashfall' in place ? place.ashfall : 0))) : 1;
  const max = Math.ceil(share * Math.max(...Object.values(RENDER.quality).map((preset) => preset[kind] || 0)));
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), seed = new Float32Array(max * 2);
  for (let index = 0; index < max; index++) {
    pos.set([hash2(index, 1, 41), hash2(index, 2, 41), hash2(index, 3, 41)], index * 3);
    seed.set([hash2(index, 4, 41), kind === 'ash' && hash2(index, 5, 41) < fall.ember ? 1 : 0], index * 2);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 2));
  const ember = new THREE.Color(fall.emberColor ?? fall.color).multiplyScalar(fall.emberGain ?? 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { scale: { value: 400 }, map: { value: null }, tint: { value: new THREE.Color(fall.color) },
      ember: { value: ember } }]),
    vertexShader: `
      attribute vec2 seed; uniform float time, scale; uniform vec3 camPos, wind, light;
      uniform vec3 beamCol;
      varying float vA; varying float vEmber; varying vec3 vLight;
      ${WRAP}
      #include <fog_pars_vertex>
      void main() {
        const float B = ${fall.box.toFixed(1)};
        vec3 drift = vec3(wind.x, -${fall.fall.toFixed(2)} * (0.6 + seed.x * 0.8), wind.z) * time;
        vec3 p = position * B + drift;
        p.x += sin(time * 0.7 + seed.x * 40.0) * ${fall.sway.toFixed(2)};
        p.z += cos(time * 0.5 + seed.x * 27.0) * ${fall.sway.toFixed(2)};
        p = wrapBox(p, camPos, vec3(B), B * 0.15);
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        float d = length(p - camPos);
        vA = 1.0 - smoothstep(B * 0.3, B * 0.5, d);
        vEmber = seed.y;
        vLight = light + beamCol * beamAt(p) * 0.6;
        gl_PointSize = mix(${fall.size[0].toFixed(2)}, ${fall.size[1].toFixed(2)}, seed.x) * scale / max(-mvPosition.z, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform vec3 tint, ember; varying float vA; varying float vEmber; varying vec3 vLight;
      #include <fog_pars_fragment>
      void main() {
        float a = texture2D(map, gl_PointCoord).a * vA;
        gl_FragColor = vec4(mix(tint * vLight, ember, vEmber), a * mix(${fall.alpha.toFixed(3)}, 1.0, vEmber));
        #include <fog_fragment>
      }`,
    transparent: true, depthWrite: false, fog: true,
  });
  Object.assign(mat.uniforms, shared);
  mat.uniforms.map.value = materials.textures.softDot;
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 2;
  points.name = kind;
  points.onBeforeRender = (renderer: Three.WebGLRenderer, scene: Three.Scene, camera: Three.PerspectiveCamera) => {
    mat.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };
  return {
    points,
    setCount(count: number) {
      geo.setDrawRange(0, Math.min(count, max));
      points.visible = count > 0;
    },
  };
}

/** Rain splashes: a pool of short-lived rings on the ground around the camera, respawned on the CPU as each one ends. */
function splashPool(THREE: typeof Three, materials: MaterialLibrary, shared: WeatherUniforms) {
  const splashLook = weatherLook.splash, max = Math.max(...Object.values(RENDER.quality).map((preset) => preset.splashes || 0));
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), born = new Float32Array(max * 2);
  const position = new THREE.BufferAttribute(pos, 3);
  const lifetime = new THREE.BufferAttribute(born, 2); // birth time, life
  geo.setAttribute('position', position);
  geo.setAttribute('born', lifetime);
  const upload = prefixUploader([position, lifetime]);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...shared, scale: { value: 400 }, tint: { value: new THREE.Color(splashLook.color) } },
    vertexShader: `attribute vec2 born; uniform float time, scale; varying float vK;
      void main() {
        float k = clamp((time - born.x) / max(born.y, 0.01), 0.0, 1.0);
        vK = k;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = mix(${splashLook.size[0].toFixed(1)}, ${splashLook.size[1].toFixed(1)}, k) * scale / max(-mv.z, 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 tint, light; varying float vK;
      void main() {
        vec2 c = gl_PointCoord * 2.0 - 1.0;
        c.y *= 2.6; // flattened ring seen at a grazing angle
        float r = length(c);
        float ring = exp(-((r - 0.75) * (r - 0.75)) * 60.0) + exp(-r * r * 30.0) * (1.0 - vK);
        float a = ring * (1.0 - vK) * ${splashLook.alpha.toFixed(2)};
        gl_FragColor = vec4(tint * light * a, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 2;
  points.name = 'splashes';
  points.onBeforeRender = (renderer: Three.WebGLRenderer, scene: Three.Scene, camera: Three.PerspectiveCamera) => {
    mat.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };
  let count = 0, amount = 0;
  return {
    points,
    setCount(total: number) {
      count = Math.min(total, max);
      geo.setDrawRange(0, count);
      points.visible = count > 0;
      born.fill(-10);
    },
    update(time: number, cam: Three.Vector3, hAt: HeightAt) {
      if (!count) return;
      let dirty = false;
      for (let index = 0; index < count; index++) {
        if (time - born[index * 2] < born[index * 2 + 1]) continue;
        const angle = hash2(amount, 1, 61) * Math.PI * 2, radius = Math.sqrt(hash2(amount, 2, 61)) * splashLook.radius;
        const posX = cam.x + Math.cos(angle) * radius, posZ = cam.z + Math.sin(angle) * radius;
        position.setXYZ(index, posX, hAt(posX, posZ) + 0.8, posZ);
        born[index * 2] = time + hash2(amount, 3, 61) * 0.3;
        born[index * 2 + 1] = lerp(splashLook.life[0], splashLook.life[1], hash2(amount, 4, 61));
        amount++;
        dirty = true;
      }
      if (dirty) upload(count);
    },
  };
}

/** Mist: large soft billboards hugging the ground, drifting with the wind and recycled around the camera. */
function mistBanks(THREE: typeof Three, materials: MaterialLibrary, shared: WeatherUniforms) {
  const mistLook = weatherLook.mist, max = Math.max(...Object.values(RENDER.quality).map((preset) => preset.mist || 0));
  const geo = standingQuads(THREE);
  const at = new Float32Array(max * 4);
  const bank = new THREE.InstancedBufferAttribute(at, 4); // x, y, z, size
  geo.setAttribute('bank', bank);
  const upload = prefixUploader([bank]);
  const uniforms = { ...shared, map: { value: materials.textures.softDot }, tint: { value: new THREE.Color(mistLook.color) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: `attribute vec4 bank; uniform vec3 camPos, beamCol; varying vec2 vUv; varying float vA; varying vec3 vBeamC;
      ${WRAP}
      #include <fog_pars_vertex>
      void main() {
        vec3 to = camPos - bank.xyz;
        vec2 f = to.xz;
        float fl = length(f);
        f = fl > 1e-3 ? f / fl : vec2(0.0, 1.0);
        vec3 side = vec3(-f.y, 0.0, f.x);
        vec3 p = bank.xyz + side * position.x * bank.w + vec3(0.0, (position.y - 0.35) * bank.w * 0.35, 0.0);
        vUv = vec2(position.x + 0.5, position.y);
        vA = smoothstep(bank.w * 0.25, bank.w * 0.9, fl) * (1.0 - smoothstep(${(mistLook.radius * 0.7).toFixed(1)}, ${mistLook.radius.toFixed(1)}, fl));
        vBeamC = beamCol * beamAt(p) * ${mistLook.beam.toFixed(3)};
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 tint, light; uniform float alpha; varying vec2 vUv; varying float vA; varying vec3 vBeamC;
      #include <fog_pars_fragment>
      void main() {
        float a = texture2D(map, vUv).a * vA * alpha;
        gl_FragColor = vec4(tint * (0.35 + 0.25 * light) + vBeamC, a);
        #include <fog_fragment>
      }`,
    transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
  });
  Object.assign(mat.uniforms, uniforms, { alpha: { value: mistLook.alpha } });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.name = 'mist';
  let count = 0, seeded = false;
  return {
    mesh,
    setCount(amount: number, fogHex: Three.ColorRepresentation) {
      count = Math.min(amount, max);
      geo.instanceCount = count;
      mesh.visible = count > 0;
      mat.uniforms.tint.value.set(fogHex).lerp(new THREE.Color(mistLook.color), 0.5);
      seeded = false;
    },
    update(time: number, dt: number, cam: Three.Vector3, hAt: HeightAt, wind: readonly number[]) {
      if (!count) return;
      for (let index = 0; index < count; index++) {
        let posX = at[index * 4], posZ = at[index * 4 + 2];
        const dx = posX - cam.x, dz = posZ - cam.z;
        if (!seeded || dx * dx + dz * dz > mistLook.radius * mistLook.radius) {
          const angle = hash2(index, Math.floor(time), 71) * Math.PI * 2, radius = (seeded ? 0.92 : Math.sqrt(hash2(index, 2, 71))) * mistLook.radius;
          posX = cam.x + Math.cos(angle) * radius;
          posZ = cam.z + Math.sin(angle) * radius;
          at[index * 4 + 3] = lerp(mistLook.size[0], mistLook.size[1], hash2(index, 3, 71));
        }
        posX += wind[0] * mistLook.drift * dt;
        posZ += wind[1] * mistLook.drift * dt;
        at[index * 4] = posX;
        at[index * 4 + 1] = hAt(posX, posZ) + lerp(mistLook.height[0], mistLook.height[1], hash2(index, 4, 71));
        at[index * 4 + 2] = posZ;
      }
      seeded = true;
      upload(count);
    },
  };
}
