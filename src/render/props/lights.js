// Small prop systems: pooled warm point lights, glow halos (hidden with their object), and smoke/fire/spark puffs.
import { PROPS } from '../../config/index.js';
import { approach, dist2, lerp } from '../../core/math.js';
import { valueNoise } from '../../core/noise.js';
import { STATE_W, TEXELS } from './patterns.js';

const P = PROPS;

/**
 * Soft round points with per-point size (world units), alpha and colour, fogged. With `state` (prop shading) each point
 * carries an object slot and vanishes once that object starts to collapse. setScale() each frame keeps sizes in world units.
 */
function softPointsMaterial(ctx, { additive, color = 0xffffff, state = null }) {
  const { THREE, materials } = ctx;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTint: { value: new THREE.Color(color) }, map: { value: null }, scale: { value: 400 }, gain: { value: 1 } }]);
  if (state) Object.assign(uniforms, { uPState: state.uniforms.uPState, uPTime: state.uniforms.uPTime });
  const mat = new THREE.ShaderMaterial({
    uniforms,
    defines: state ? { STATE: '' } : {},
    vertexShader: /* glsl */`
      attribute float size; attribute float alpha; attribute vec3 color; attribute float pid;
      uniform float scale; varying float vAlpha; varying vec3 vColor;
      #ifdef STATE
        uniform highp sampler2D uPState; uniform float uPTime;
      #endif
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vAlpha = alpha;
        vColor = color;
        float s = size;
        #ifdef STATE
          int i = int(pid + 0.5) * ${TEXELS} + 1;
          float st = texelFetch(uPState, ivec2(i % ${STATE_W}, i / ${STATE_W}), 0).x;
          if (st > -0.5 && uPTime >= st) s = 0.0;
        #endif
        gl_PointSize = s * scale / max(-mvPosition.z, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTint; uniform sampler2D map; uniform float gain; varying float vAlpha; varying vec3 vColor;
      #include <fog_pars_fragment>
      void main() {
        float a = texture2D(map, gl_PointCoord).a * vAlpha * gain;
        vec3 c = uTint * vColor;
        gl_FragColor = vec4(c, a); // added light too: the haze then colours the glow and not the square around it
        #include <fog_fragment>
      }`,
    transparent: true, depthWrite: false, fog: true, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  mat.uniforms.map.value = materials.textures.softDot;
  mat.setScale = () => {
    mat.uniforms.scale.value = ctx.renderer.domElement.height / (2 * Math.tan((ctx.camera.fov * Math.PI) / 360));
  };
  return mat;
}

function pointsGeometry(THREE, n, dynamic) {
  const geo = new THREE.BufferGeometry();
  for (const [name, k] of [['position', 3], ['size', 1], ['alpha', 1], ['color', 3], ['pid', 1]]) {
    const attr = new THREE.BufferAttribute(new Float32Array(Math.max(1, n) * k), k);
    if (dynamic) attr.setUsage(THREE.DynamicDrawUsage);
    if (name === 'color' && !dynamic) attr.array.fill(1);
    geo.setAttribute(name, attr);
  }
  return geo;
}

/** Additive glow halos in one draw call: lamps, signs, aviation lights (gain animated by the caller). */
export function createHalos(ctx, items, state, name) {
  const { THREE } = ctx;
  const geo = pointsGeometry(THREE, items.length, false);
  const c = new THREE.Color(), A = geo.attributes;
  items.forEach((h, i) => {
    A.position.array.set([h.x, h.y, h.z], i * 3);
    A.size.array[i] = h.size * P.halo.size;
    A.alpha.array[i] = (h.alpha ?? 0.7) * P.halo.alpha;
    c.set(h.color);
    A.color.array.set([c.r, c.g, c.b], i * 3);
    A.pid.array[i] = h.pid ?? 0;
  });
  geo.setDrawRange(0, items.length);
  geo.computeBoundingSphere();
  const pts = new THREE.Points(geo, softPointsMaterial(ctx, { additive: true, state }));
  pts.frustumCulled = false;
  pts.name = name;
  pts.visible = items.length > 0;
  return pts;
}

/** Pool of soft round particles that rise (or fall with cfg.gravity) and fade; smoke blends normally, fire and sparks add. */
export function createPuffs(ctx, cfg, additive, wind) {
  const { THREE } = ctx;
  const n = cfg.max;
  const geo = pointsGeometry(THREE, n, true);
  geo.attributes.color.array.fill(1);
  const pos = geo.attributes.position.array, size = geo.attributes.size.array, alpha = geo.attributes.alpha.array;
  const vel = new Float32Array(n * 3), age = new Float32Array(n).fill(1e9), life = new Float32Array(n).fill(1);
  const mat = softPointsMaterial(ctx, { additive, color: new THREE.Color(cfg.color).multiplyScalar(cfg.glow ?? 1) });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const scatter = cfg.scatter ?? 14, gravity = cfg.gravity ?? 0;
  let head = 0, live = 0;
  return {
    points,
    /** True when (x, z) is within r of the camera on the ground plane. */
    near: (x, z, r) => dist2(x, z, ctx.camera.position.x, ctx.camera.position.z) < r * r,
    emit(x, y, z, spread) {
      const i = head;
      head = (head + 1) % n;
      pos[i * 3] = x + (Math.random() - 0.5) * spread;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z + (Math.random() - 0.5) * spread;
      vel[i * 3] = (Math.random() - 0.5) * scatter;
      vel[i * 3 + 1] = cfg.rise * (0.7 + Math.random() * 0.6);
      vel[i * 3 + 2] = (Math.random() - 0.5) * scatter;
      age[i] = 0;
      life[i] = cfg.life * (0.7 + Math.random() * 0.6);
      live = n;
    },
    update(dt) {
      if (!live) return;
      mat.setScale();
      let any = 0;
      for (let i = 0; i < n; i++) {
        if (age[i] >= life[i]) { alpha[i] = 0; continue; }
        any++;
        age[i] += dt;
        const t = Math.min(1, age[i] / life[i]);
        vel[i * 3 + 1] -= gravity * dt;
        for (let k = 0; k < 3; k++) pos[i * 3 + k] += (vel[i * 3 + k] + wind[k] * t) * dt;
        size[i] = lerp(cfg.size[0], cfg.size[1], Math.sqrt(t));
        alpha[i] = Math.min(1, t * 6) * (1 - t) * cfg.alpha;
      }
      if (!any) live = 0;
      geo.attributes.position.needsUpdate = geo.attributes.size.needsUpdate = geo.attributes.alpha.needsUpdate = true;
    },
  };
}

/**
 * A fixed number of real point lights given to the warm sources nearest the camera; they fade instead of popping.
 * `alive(c)` filters candidates (lights of destroyed objects go out).
 */
export function createLightPool(ctx, count, alive) {
  const { THREE } = ctx;
  const L = P.lightPool;
  const group = new THREE.Group();
  const slots = Array.from({ length: count }, () => {
    const light = new THREE.PointLight(L.color, 0, L.distance, L.decay);
    group.add(light);
    return { light, cand: null, level: 0, leaving: false };
  });
  let timer = 0;
  const wanted = new Set(), near = [];
  const byDist = (a, b) => a.poolDist - b.poolDist;

  function gather(list, cam, r2) {
    for (const c of list) {
      c.poolDist = dist2(c.x, c.z, cam.x, cam.z);
      if (c.poolDist < r2 && alive(c)) near.push(c);
    }
  }

  function retarget(statics, dynamics, cam) {
    near.length = 0;
    gather(statics, cam, L.range * L.range);
    gather(dynamics, cam, L.range * L.range);
    near.sort(byDist);
    wanted.clear();
    for (let i = 0; i < Math.min(count, near.length); i++) wanted.add(near[i]);
    for (const s of slots) s.leaving = !s.cand || !wanted.has(s.cand);
    for (const c of wanted) {
      if (slots.some((s) => s.cand === c)) continue;
      const free = slots.find((s) => !s.cand) || slots.find((s) => s.leaving && s.level < 0.05);
      if (free) Object.assign(free, { cand: c, level: 0, leaving: false });
    }
  }

  return {
    group,
    update(statics, dynamics, cam, dt, time) {
      timer -= dt;
      if (timer <= 0) { timer = L.retarget; retarget(statics, dynamics, cam); }
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (s.cand && !alive(s.cand)) s.leaving = true;
        s.level += ((s.leaving ? 0 : 1) - s.level) * approach(6, dt);
        if (s.leaving && s.level < 0.02) s.cand = null;
        const c = s.cand;
        if (!c) { s.light.intensity = 0; continue; }
        const flick = c.flicker ? 0.7 + 0.3 * valueNoise(time * P.wreck.flicker, i * 13) : 1;
        s.light.position.set(c.x, c.y, c.z);
        s.light.color.set(c.color ?? L.color);
        s.light.intensity = L.intensity * (c.intensity ?? 1) * s.level * flick;
        s.light.distance = L.distance * (c.distance ?? 1);
      }
    },
  };
}

/** Count down each source's timer and fire a burst of sparks near the camera; sources without a timer are skipped. */
export function burstSparks(sources, dt, sparks) {
  for (const src of sources) {
    if (src.next === undefined || (src.next -= dt) > 0) continue;
    src.next = P.spark.every * (0.4 + Math.random() * 1.2);
    if (!sparks.near(src.x, src.z, P.spark.range)) continue;
    const y = src.h !== undefined ? src.y + src.h * 0.7 : src.y;
    for (let i = 0; i < P.spark.count; i++) sparks.emit(src.x, y, src.z, (src.spread ?? 2) * 0.3);
  }
}
