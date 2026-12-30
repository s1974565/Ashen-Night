// The clouds of the drop as soft puffs that always face the eye: small baked pictures of a puff (cloudbake.js), each with its light from six sides, so that the sun falls on it from where it stands however one
// looks at it. Drawn from the farthest to the nearest, without depth of their own; those right before the eye fade, so that never more than a few cover the whole picture.
import { RENDER } from '../../config/index.js';
import { puffPictures } from './cloudbake.js';
import { PUFF, carried } from './cloudfield.js';
import { HAZE, f4, hazeGLSL } from './haze.js';
import { SKY_NOISE } from './noise.js';

const P = RENDER.sky.deck.puffs, L = P.light, EACH = PUFF + 1;

function material(THREE, uniforms) {
  return new THREE.ShaderMaterial({
    defines: { OCT: 2 }, uniforms, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    // nearer: the scale at which their depths are taken, about the eye, which leaves the picture as it is
    // place: around the middle of the field and its radius; look: sun that reaches it, how high in its cloud, turn, shape; shown: how much of its cloud is
    vertexShader: `uniform vec3 middle, eye, light, fogCol; uniform float nearer; attribute vec4 place, look; attribute float shown;
      varying vec2 vUv, vAt; varying vec3 vLight, vHaze; varying vec4 vPuff; varying float vThrough, vFar, vUp;
      ${hazeGLSL()}
      void main() {
        vec3 centre = middle + place.xyz, to = eye - centre;
        float s = length(to), r = place.w;
        to /= s;
        vec3 right = normalize(cross(vec3(0.27, 0.36, 0.89), to)), up = cross(to, right);
        float c = cos(look.z), n = sin(look.z);
        vec3 x = right * c + up * n, y = up * c - right * n;
        vUv = (vec2(mod(look.w, 2.0), floor(look.w * 0.5)) + position.xy * 0.496 + 0.5) * 0.5;
        vAt = position.xy * r / ${f4(P.fine.size)} + look.z * 9.0;
        vLight = vec3(dot(light, x), dot(light, y), dot(light, to));
        vPuff = vec4(look.xy, smoothstep(${P.near.map(f4).join(', ')}, s / r) * shown, 1.0 - smoothstep(${P.fine.from.map(f4).join(', ')}, s));
        vThrough = pow(max(dot(-to, light), 0.0), ${f4(L.round)});
        vFar = 1.0 - exp(-s / ${f4(P.far)});
        vHaze = ashHaze(-to, fogCol);
        vec3 world = centre + (x * position.x + y * position.y) * r * step(0.004, vPuff.z);
        vUp = max((world.y - eye.y) / s, 1.0 - smoothstep(${P.horizon.from.map(f4).join(', ')}, s) * smoothstep(${P.horizon.under.map(f4).join(', ')}, middle.y - eye.y));
        gl_Position = projectionMatrix * viewMatrix * vec4(mix(eye, world, nearer), 1.0);
        gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999); // they go on beyond the far plane
      }`,
    fragmentShader: `uniform sampler2D sides, others; uniform vec3 lit, dark; varying vec2 vUv, vAt; varying vec3 vLight, vHaze; varying vec4 vPuff; varying float vThrough, vFar, vUp;
      ${SKY_NOISE}
      void main() {
        vec4 a = texture2D(sides, vUv);
        float k = a.a;
        if (vPuff.w > 0.0) k -= (skyNoise(vAt) * 0.6 + skyNoise(vAt * 2.7 + 5.0) * 0.4 - 0.35) * ${f4(P.fine.gain)} * vPuff.w * (1.0 - k) * step(0.004, k); // finer than the picture is
        k = clamp(k, 0.0, 1.0) * vPuff.z;
        float low = smoothstep(0.0, ${f4(P.horizon.soft)}, vUp);
        k *= low * low * low; // seen from below, those far off end softly over the horizon, where the land would cut them; so steep, since dozens lie one behind the other there
        if (k < 0.004) discard;
        vec3 b = texture2D(others, vUv).rgb, w = vLight * vLight;
        float sun = dot(w, mix(b, a.rgb, step(0.0, vLight))) * vPuff.x, sky = mix(${f4(L.low)}, 1.0, vPuff.y) * (0.6 + 0.4 * a.b);
        vec3 c = dark * sky * ${f4(L.sky)} + (lit - dark) * (sun * ${f4(L.key)} + vThrough * (1.0 - k) * vPuff.x * ${f4(L.rim)});
        gl_FragColor = vec4(mix(c, vHaze, vFar), k);
        #include <colorspace_fragment>
      }`,
  });
}

function quads(THREE) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(P.most * EACH), EACH);
  buffer.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('place', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
  g.setAttribute('look', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
  g.setAttribute('shown', new THREE.InterleavedBufferAttribute(buffer, 1, PUFF));
  g.instanceCount = 0;
  return { geometry: g, buffer };
}

function picture(THREE, data, size) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** build() makes the pictures, once; set(field, way) takes the clouds of cloudfield.js and the unit way [x, z] of the wind; update(...) puts them in order for the eye. */
export function createCloudPuffs({ THREE }) {
  const u = { ...HAZE, nearer: { value: 1 }, middle: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() }, light: { value: new THREE.Vector3() }, fogCol: { value: new THREE.Color() },
    lit: { value: new THREE.Color() }, dark: { value: new THREE.Color() }, sides: { value: null }, others: { value: null } };
  const { geometry, buffer } = quads(THREE), mesh = new THREE.Mesh(geometry, material(THREE, u)), sorted = new THREE.Vector3(1e9, 0, 0);
  let field = { puffs: new Float32Array(0), clouds: [] }, way = [1, 0], puffs = field.puffs, blown = 0, order = new Uint32Array(0), away = new Float32Array(0); // puffs: the field's as they stood when the wind had blown so far, which is when they were last put in order
  mesh.name = 'clouds';
  mesh.frustumCulled = false;

  /** Where the wind has taken every cloud by now. */
  function blow(gone) {
    let o = 0;
    for (const cloud of field.clouds) {
      const { by, shown } = carried(cloud, way, gone);
      for (const end = Math.min(cloud.end, order.length); o < end; o++) {
        const from = o * PUFF, to = o * EACH;
        for (let j = 0; j < PUFF; j++) puffs[to + j] = field.puffs[from + j];
        puffs[to] += way[0] * by;
        puffs[to + 2] += way[1] * by;
        puffs[to + PUFF] = shown;
      }
    }
    blown = gone;
  }

  function sort(x, y, z) {
    for (let i = 0, o = 0; i < away.length; i++, o += EACH) away[i] = (puffs[o] - x) ** 2 + (puffs[o + 1] - y) ** 2 + (puffs[o + 2] - z) ** 2;
    order.sort((a, b) => away[b] - away[a]);
    for (let i = 0; i < order.length; i++) for (let j = 0, from = order[i] * EACH, to = i * EACH; j < EACH; j++) buffer.array[to + j] = puffs[from + j];
    buffer.needsUpdate = true;
  }

  return {
    mesh,
    * build() {
      if (u.sides.value) return;
      const { sides, others, size } = yield* puffPictures();
      u.sides.value = picture(THREE, sides, size);
      u.others.value = picture(THREE, others, size);
    },
    set(next, wind) {
      const count = Math.min(P.most, next.puffs.length / PUFF);
      field = next;
      way = wind;
      puffs = new Float32Array(count * EACH);
      order = Uint32Array.from({ length: count }, (_, i) => i);
      away = new Float32Array(count);
      geometry.instanceCount = count;
      sorted.x = 1e9;
    },
    /** middle: of the field, in the world; over: how far the eye is above it; gone: how far the wind has blown since set(); nearer: the scale of what is drawn nearer than it is and has to be covered by them. Returns how thick the cloud is right where the eye is, 0..1. */
    update(middle, eye, over, gone, nearer, { fog, lit, dark, keyDir }) {
      mesh.visible = order.length > 0;
      if (!mesh.visible) return 0;
      let x = eye.x - middle.x, z = eye.z - middle.z;
      const y = eye.y - middle.y, moved = Math.hypot(sorted.x - x, sorted.y - y, sorted.z - z) + gone - blown;
      if (moved > Math.max(P.sort[0], Math.abs(over) * P.sort[1])) {
        blow(gone);
        sort(sorted.x = x, sorted.y = y, sorted.z = z);
      }
      const on = [way[0] * (gone - blown), way[1] * (gone - blown)]; // since then all of them together
      u.middle.value.set(middle.x + on[0], middle.y, middle.z + on[1]);
      u.eye.value.copy(eye);
      u.nearer.value = nearer;
      u.light.value.copy(keyDir);
      u.fogCol.value.copy(fog);
      u.lit.value.copy(lit);
      u.dark.value.copy(dark);
      if (Math.abs(over) > P.reach) return 0;
      x -= on[0];
      z -= on[1];
      let thick = 0;
      for (let o = 0; o < puffs.length; o += EACH) {
        const r = puffs[o + 3], d2 = (puffs[o] - x) ** 2 + (puffs[o + 1] - y) ** 2 + (puffs[o + 2] - z) ** 2;
        if (d2 < r * r) thick += 1 - d2 / (r * r);
      }
      return Math.min(1, thick * P.inside);
    },
    dispose() {
      geometry.dispose();
      mesh.material.dispose();
      u.sides.value?.dispose();
      u.others.value?.dispose();
    },
  };
}
