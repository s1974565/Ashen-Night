// Weather around the camera: rain streaks with ground splashes, snow and ash flakes (with embers), drifting mist banks, and now and then
// a flash far behind the clouds of a storm. Every system is GPU-animated in a box that wraps around the camera; the wind vector drives all of it. Mood only: alphas stay
// low so a threat is never hidden.
import { RENDER } from '../config/index.js';
import { clamp, lerp, smoothstep } from '../core/math.js';
import { farFlash } from '../core/farflash.js';
import { hash2 } from '../core/noise.js';
import { colorDial } from './dawn.js';
import { standingQuads } from './geometry.js';

const W = RENDER.weather;
const FAR = W.flash.far;

/**
 * Create the weather systems once per renderer; setLook(look, map, hAt) arms them for a map. flash = { light (0..1 scene
 * flash), sky (0..1 cloud glow), dust (0..1 stirred up by a fallen lid), dir (Vector3 toward the brightest flash) } is read by the renderer and the sky each frame.
 */
export function createWeather(ctx) {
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
  const st = { look: null, hAt: () => 0, pulses: [], fell: -Infinity, seen: Infinity, floor: 0 };
  const lightBase = new THREE.Color();

  /** A flash far behind the clouds: a few soft pulses, each fainter than the first. */
  function flicker({ n, bearing, rise, strength }, time) {
    const r = (k) => hash2(n, k, 5), count = Math.round(lerp(...FAR.pulses, r(0)));
    for (let i = 0, t = time; i < count; i++, t += lerp(...FAR.apart, r(i + 10))) st.pulses.push({ t, k: strength * (i ? lerp(0.4, 0.85, r(i)) : 1) });
    flash.dir.set(Math.cos(bearing), rise, Math.sin(bearing)).normalize();
    flash.at.set(shared.camPos.value.x, st.floor, shared.camPos.value.z);
  }

  /** The light that rain, flakes and mist catch. */
  function tint(look) {
    lightBase.set(look.T.hemi.sky).lerp(new THREE.Color(look.key.color), 0.5).multiplyScalar(0.5 + look.key.intensity * 0.25);
  }

  return {
    group, flash, tint,
    dials: [colorDial(lightBase)], // what tint sets (render/dawn.js)
    /** Arm the systems for a map's look (counts follow the quality preset and weather intensity). */
    setLook(look, map, hAt) {
      st.look = look;
      st.hAt = hAt;
      st.floor = hAt(map.arena.w / 2, map.arena.h / 2);
      st.pulses.length = 0;
      st.fell = -Infinity;
      st.seen = Infinity;
      const Q = ctx.quality, P = look.particles;
      shared.wind.value.set(look.wind[0], 0, look.wind[1]);
      tint(look);
      rain.setCount(Math.round((Q.rain || 0) * (P.rain || 0)), look.weather === 'storm' ? 1.25 : 1);
      flakes.setCount(Math.round((Q.snow || 0) * (P.snow || 0)));
      ash.setCount(Math.round((Q.ash || 0) * (P.ash || 0)));
      splashes.setCount(Math.round((Q.splashes || 0) * (P.splashes || 0)));
      mist.setCount(Math.round((Q.mist || 0) * (P.mist || 0)), look.fogColor);
    },
    /** A falling lid stirs up the haze (flash.dust). */
    handleEvent(ev, time) {
      if (ev.type === 'roofFall') st.fell = time;
    },
    /** w: the world; beam = { pos, dir (Vector3), cos, range, color (Color, linear radiance scale) } of the camera floodlight. */
    update(w, camera, time, dt, beam) {
      shared.time.value = time;
      if (beam) {
        shared.beam.value.set(beam.pos.x, beam.pos.y, beam.pos.z, beam.range);
        shared.beamDir.value.set(beam.dir.x, beam.dir.y, beam.dir.z, beam.cos);
        shared.beamCol.value.copy(beam.color);
      }
      shared.camPos.value.copy(camera.position);
      const look = st.look, cam = shared.camPos.value;
      if (!look) return;
      const seen = farFlash(w.map, st.seen, w.time);
      st.seen = w.time;
      if (seen) flicker(seen, time);
      let level = 0;
      for (let i = st.pulses.length - 1; i >= 0; i--) {
        const p = st.pulses[i], age = time - p.t;
        if (age < 0) continue;
        level = Math.max(level, p.k * Math.exp(-age * FAR.decay));
        if (age > FAR.over) st.pulses.splice(i, 1);
      }
      flash.light = level * FAR.ground;
      const fell = time - st.fell;
      flash.dust = clamp(fell / W.stir.rise, 0, 1) * (1 - smoothstep(W.stir.rise, W.stir.rise + W.stir.fade, fell));
      flash.sky = Math.min(level * W.flash.skyGain, W.flash.maxSky);
      shared.light.value.copy(lightBase).multiplyScalar(1 + flash.light * 6);
      falling.visible = cam.y - st.floor < W.under; // what falls out of the clouds does so far below them
      splashes.update(time, shared.camPos.value, st.hAt);
      mist.update(time, dt, shared.camPos.value, st.hAt, look.wind);
    },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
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
    return edge * fall * fall * smoothstep(${W.beam.near[0].toFixed(1)}, ${W.beam.near[1].toFixed(1)}, d);
  }`;

/** Rain: instanced camera-facing streaks stretched along their velocity (wind + fall), fading at the box edge. */
function rainStreaks(THREE, shared) {
  const R = W.rain, max = Math.max(...Object.values(RENDER.quality).map((q) => q.rain || 0));
  const geo = standingQuads(THREE);
  const seed = new Float32Array(max * 4);
  for (let i = 0; i < max; i++) seed.set([hash2(i, 1, 51), hash2(i, 2, 51), hash2(i, 3, 51), hash2(i, 4, 51)], i * 4);
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  const u = { ...shared, box: { value: new THREE.Vector3(R.box[0], R.box[1], R.box[0]) }, fall: { value: R.fall }, tint: { value: new THREE.Color(R.color) },
    alpha: { value: R.alpha }, pxSize: { value: 0.002 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `uniform float time, fall, pxSize; uniform vec3 camPos, wind, box; attribute vec4 seed; varying float vA; varying float vX; varying float vBeam;
      ${WRAP}
      void main() {
        vec3 vel = vec3(wind.x, -fall, wind.z) * (0.85 + 0.3 * seed.w);
        vec3 head = wrapBox(seed.xyz * box + vel * time, camPos, box, box.y * 0.25);
        vec3 tail = head - vel * ${R.length.toFixed(3)};
        vec4 a = viewMatrix * vec4(head, 1.0), b = viewMatrix * vec4(tail, 1.0);
        vec2 dir = a.xy - b.xy;
        float dl = length(dir);
        dir = dl > 1e-4 ? dir / dl : vec2(0.0, 1.0);
        vec4 mv = mix(b, a, position.y);
        // never thinner than ${R.minPx} px: far drops widen and fade so their brightness stays put
        float w = max(${R.width.toFixed(2)}, -mv.z * pxSize * ${R.minPx.toFixed(1)});
        mv.xy += vec2(-dir.y, dir.x) * position.x * w;
        float d = length(head - camPos);
        vA = (1.0 - smoothstep(box.x * 0.3, box.x * 0.5, d)) * smoothstep(${R.near[0].toFixed(1)}, ${R.near[1].toFixed(1)}, d) * position.y * ${R.width.toFixed(2)} / w;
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
  mesh.onBeforeRender = (renderer, scene, camera) => {
    u.pxSize.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, renderer.domElement.height); // view units per pixel at depth 1
  };
  return {
    mesh,
    setCount(n, heavier) {
      geo.instanceCount = Math.min(n, max);
      mesh.visible = n > 0;
      u.fall.value = R.fall * heavier;
    },
  };
}

/** Snow or ash: soft points drifting down with sway and wind; ash carries a few glowing embers. */
function flakeField(THREE, materials, shared, kind) {
  const F = W[kind], share = kind === 'ash' ? Math.max(1, ...Object.values(RENDER.places).map((p) => p.ashfall ?? 0)) : 1;
  const max = Math.ceil(share * Math.max(...Object.values(RENDER.quality).map((q) => q[kind] || 0)));
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), seed = new Float32Array(max * 2);
  for (let i = 0; i < max; i++) {
    pos.set([hash2(i, 1, 41), hash2(i, 2, 41), hash2(i, 3, 41)], i * 3);
    seed.set([hash2(i, 4, 41), kind === 'ash' && hash2(i, 5, 41) < F.ember ? 1 : 0], i * 2);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 2));
  const ember = new THREE.Color(F.emberColor ?? F.color).multiplyScalar(F.emberGain ?? 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { scale: { value: 400 }, map: { value: null }, tint: { value: new THREE.Color(F.color) },
      ember: { value: ember } }]),
    vertexShader: `
      attribute vec2 seed; uniform float time, scale; uniform vec3 camPos, wind, light;
      uniform vec3 beamCol;
      varying float vA; varying float vEmber; varying vec3 vLight;
      ${WRAP}
      #include <fog_pars_vertex>
      void main() {
        const float B = ${F.box.toFixed(1)};
        vec3 drift = vec3(wind.x, -${F.fall.toFixed(2)} * (0.6 + seed.x * 0.8), wind.z) * time;
        vec3 p = position * B + drift;
        p.x += sin(time * 0.7 + seed.x * 40.0) * ${F.sway.toFixed(2)};
        p.z += cos(time * 0.5 + seed.x * 27.0) * ${F.sway.toFixed(2)};
        p = wrapBox(p, camPos, vec3(B), B * 0.15);
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        float d = length(p - camPos);
        vA = 1.0 - smoothstep(B * 0.3, B * 0.5, d);
        vEmber = seed.y;
        vLight = light + beamCol * beamAt(p) * 0.6;
        gl_PointSize = mix(${F.size[0].toFixed(2)}, ${F.size[1].toFixed(2)}, seed.x) * scale / max(-mvPosition.z, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform vec3 tint, ember; varying float vA; varying float vEmber; varying vec3 vLight;
      #include <fog_pars_fragment>
      void main() {
        float a = texture2D(map, gl_PointCoord).a * vA;
        gl_FragColor = vec4(mix(tint * vLight, ember, vEmber), a * mix(${F.alpha.toFixed(3)}, 1.0, vEmber));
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
  points.onBeforeRender = (renderer, scene, camera) => {
    mat.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };
  return {
    points,
    setCount(n) {
      geo.setDrawRange(0, Math.min(n, max));
      points.visible = n > 0;
    },
  };
}

/** Rain splashes: a pool of short-lived rings on the ground around the camera, respawned on the CPU as each one ends. */
function splashPool(THREE, materials, shared) {
  const S = W.splash, max = Math.max(...Object.values(RENDER.quality).map((q) => q.splashes || 0));
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), born = new Float32Array(max * 2);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('born', new THREE.BufferAttribute(born, 2)); // birth time, life
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...shared, scale: { value: 400 }, tint: { value: new THREE.Color(S.color) } },
    vertexShader: `attribute vec2 born; uniform float time, scale; varying float vK;
      void main() {
        float k = clamp((time - born.x) / max(born.y, 0.01), 0.0, 1.0);
        vK = k;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = mix(${S.size[0].toFixed(1)}, ${S.size[1].toFixed(1)}, k) * scale / max(-mv.z, 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 tint, light; varying float vK;
      void main() {
        vec2 c = gl_PointCoord * 2.0 - 1.0;
        c.y *= 2.6; // flattened ring seen at a grazing angle
        float r = length(c);
        float ring = exp(-((r - 0.75) * (r - 0.75)) * 60.0) + exp(-r * r * 30.0) * (1.0 - vK);
        float a = ring * (1.0 - vK) * ${S.alpha.toFixed(2)};
        gl_FragColor = vec4(tint * light * a, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 2;
  points.name = 'splashes';
  points.onBeforeRender = (renderer, scene, camera) => {
    mat.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };
  let count = 0, n = 0;
  return {
    points,
    setCount(c) {
      count = Math.min(c, max);
      geo.setDrawRange(0, count);
      points.visible = count > 0;
      born.fill(-10);
    },
    update(time, cam, hAt) {
      if (!count) return;
      let dirty = false;
      for (let i = 0; i < count; i++) {
        if (time - born[i * 2] < born[i * 2 + 1]) continue;
        const a = hash2(n, 1, 61) * Math.PI * 2, r = Math.sqrt(hash2(n, 2, 61)) * S.radius;
        const x = cam.x + Math.cos(a) * r, z = cam.z + Math.sin(a) * r;
        pos.set([x, hAt(x, z) + 0.8, z], i * 3);
        born[i * 2] = time + hash2(n, 3, 61) * 0.3;
        born[i * 2 + 1] = lerp(S.life[0], S.life[1], hash2(n, 4, 61));
        n++;
        dirty = true;
      }
      if (dirty) geo.attributes.position.needsUpdate = geo.attributes.born.needsUpdate = true;
    },
  };
}

/** Mist: large soft billboards hugging the ground, drifting with the wind and recycled around the camera. */
function mistBanks(THREE, materials, shared) {
  const M = W.mist, max = Math.max(...Object.values(RENDER.quality).map((q) => q.mist || 0));
  const geo = standingQuads(THREE);
  const at = new Float32Array(max * 4);
  geo.setAttribute('bank', new THREE.InstancedBufferAttribute(at, 4)); // x, y, z, size
  const u = { ...shared, map: { value: materials.textures.softDot }, tint: { value: new THREE.Color(M.color) } };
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
        vA = smoothstep(bank.w * 0.25, bank.w * 0.9, fl) * (1.0 - smoothstep(${(M.radius * 0.7).toFixed(1)}, ${M.radius.toFixed(1)}, fl));
        vBeamC = beamCol * beamAt(p) * ${M.beam.toFixed(3)};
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
  Object.assign(mat.uniforms, u, { alpha: { value: M.alpha } });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.name = 'mist';
  let count = 0, seeded = false;
  return {
    mesh,
    setCount(c, fogHex) {
      count = Math.min(c, max);
      geo.instanceCount = count;
      mesh.visible = count > 0;
      mat.uniforms.tint.value.set(fogHex).lerp(new THREE.Color(M.color), 0.5);
      seeded = false;
    },
    update(time, dt, cam, hAt, wind) {
      if (!count) return;
      for (let i = 0; i < count; i++) {
        let x = at[i * 4], z = at[i * 4 + 2];
        const dx = x - cam.x, dz = z - cam.z;
        if (!seeded || dx * dx + dz * dz > M.radius * M.radius) {
          const a = hash2(i, Math.floor(time), 71) * Math.PI * 2, r = (seeded ? 0.92 : Math.sqrt(hash2(i, 2, 71))) * M.radius;
          x = cam.x + Math.cos(a) * r;
          z = cam.z + Math.sin(a) * r;
          at[i * 4 + 3] = lerp(M.size[0], M.size[1], hash2(i, 3, 71));
        }
        x += wind[0] * M.drift * dt;
        z += wind[1] * M.drift * dt;
        at[i * 4] = x;
        at[i * 4 + 1] = hAt(x, z) + lerp(M.height[0], M.height[1], hash2(i, 4, 71));
        at[i * 4 + 2] = z;
      }
      seeded = true;
      geo.attributes.bank.needsUpdate = true;
    },
  };
}
