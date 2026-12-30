import { prefixUploader } from '../geometry.ts';
import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { CloudAir } from './clouddeck.ts';
// The clouds of the drop as soft puffs that always face the eye: small baked pictures of a puff (cloudbake.ts), each with its light from six sides, so that the sun falls on it from where it stands however one
// looks at it. Drawn from the farthest to the nearest, without depth of their own; those right before the eye fade, so that never more than a few cover the whole picture.
import { RENDER } from '../../config/index.ts';
import { puffPictures } from './cloudbake.ts';
import { PUFF, carried } from './cloudfield.ts';
import { HAZE, f4, hazeGLSL } from './haze.ts';
import { SKY_NOISE } from './noise.ts';

type CloudField = ReturnType<typeof import("./cloudfield.ts").cloudField>;

const scenePuffs = RENDER.sky.deck.puffs, light = scenePuffs.light, EACH = PUFF + 1;

function material(THREE: typeof Three, uniforms: Record<string, Three.IUniform<unknown>>) {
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
        vAt = position.xy * r / ${f4(scenePuffs.fine.size)} + look.z * 9.0;
        vLight = vec3(dot(light, x), dot(light, y), dot(light, to));
        vPuff = vec4(look.xy, smoothstep(${scenePuffs.near.map(f4).join(', ')}, s / r) * shown, 1.0 - smoothstep(${scenePuffs.fine.from.map(f4).join(', ')}, s));
        vThrough = pow(max(dot(-to, light), 0.0), ${f4(light.round)});
        vFar = 1.0 - exp(-s / ${f4(scenePuffs.far)});
        vHaze = ashHaze(-to, fogCol);
        vec3 world = centre + (x * position.x + y * position.y) * r * step(0.004, vPuff.z);
        vUp = max((world.y - eye.y) / s, 1.0 - smoothstep(${scenePuffs.horizon.from.map(f4).join(', ')}, s) * smoothstep(${scenePuffs.horizon.under.map(f4).join(', ')}, middle.y - eye.y));
        gl_Position = projectionMatrix * viewMatrix * vec4(mix(eye, world, nearer), 1.0);
        gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999); // they go on beyond the far plane
      }`,
    fragmentShader: `uniform sampler2D sides, others; uniform vec3 lit, dark; varying vec2 vUv, vAt; varying vec3 vLight, vHaze; varying vec4 vPuff; varying float vThrough, vFar, vUp;
      ${SKY_NOISE}
      void main() {
        vec4 a = texture2D(sides, vUv);
        float k = a.a;
        if (vPuff.w > 0.0) k -= (skyNoise(vAt) * 0.6 + skyNoise(vAt * 2.7 + 5.0) * 0.4 - 0.35) * ${f4(scenePuffs.fine.gain)} * vPuff.w * (1.0 - k) * step(0.004, k); // finer than the picture is
        k = clamp(k, 0.0, 1.0) * vPuff.z;
        float low = smoothstep(0.0, ${f4(scenePuffs.horizon.soft)}, vUp);
        k *= low * low * low; // seen from below, those far off end softly over the horizon, where the land would cut them; so steep, since dozens lie one behind the other there
        if (k < 0.004) discard;
        vec3 b = texture2D(others, vUv).rgb, w = vLight * vLight;
        float sun = dot(w, mix(b, a.rgb, step(0.0, vLight))) * vPuff.x, sky = mix(${f4(light.low)}, 1.0, vPuff.y) * (0.6 + 0.4 * a.b);
        vec3 c = dark * sky * ${f4(light.sky)} + (lit - dark) * (sun * ${f4(light.key)} + vThrough * (1.0 - k) * vPuff.x * ${f4(light.rim)});
        gl_FragColor = vec4(mix(c, vHaze, vFar), k);
        #include <colorspace_fragment>
      }`,
  });
}

function quads(THREE: typeof Three) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(scenePuffs.most * EACH), EACH);
  buffer.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('place', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
  geometry.setAttribute('look', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
  geometry.setAttribute('shown', new THREE.InterleavedBufferAttribute(buffer, 1, PUFF));
  geometry.instanceCount = 0;
  return { geometry, buffer };
}

function picture(THREE: typeof Three, data: Uint8Array, size: number) {
  const localMaterial = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  localMaterial.magFilter = THREE.LinearFilter;
  localMaterial.minFilter = THREE.LinearMipmapLinearFilter;
  localMaterial.generateMipmaps = true;
  localMaterial.needsUpdate = true;
  return localMaterial;
}

/** build() makes the pictures, once; set(field, way) takes the clouds of cloudfield.ts and the unit way [x, z] of the wind; update(...) puts them in order for the eye. */
export function createCloudPuffs({ THREE }: RenderContext) {
  const uniforms = { ...HAZE, nearer: { value: 1 }, middle: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() }, light: { value: new THREE.Vector3() }, fogCol: { value: new THREE.Color() },
    lit: { value: new THREE.Color() }, dark: { value: new THREE.Color() }, sides: { value: null as Three.DataTexture | null }, others: { value: null as Three.DataTexture | null } };
  const { geometry, buffer } = quads(THREE), mesh = new THREE.Mesh(geometry, material(THREE, uniforms)), sorted = new THREE.Vector3(1e9, 0, 0);
  let field: CloudField = { puffs: new Float32Array(0), clouds: [] }, way = [1, 0], puffs = field.puffs, blown = 0, order = new Uint32Array(0), away = new Float32Array(0); // puffs: the field's as they stood when the wind had blown so far, which is when they were last put in order
  const upload = prefixUploader([buffer]);
  mesh.name = 'clouds';
  mesh.frustumCulled = false;

  /** Where the wind has taken every cloud by now. */
  function blow(gone: number) {
    let offset = 0;
    for (const cloud of field.clouds) {
      const { by, shown } = carried(cloud, way, gone);
      for (const end = Math.min(cloud.end, order.length); offset < end; offset++) {
        const from = offset * PUFF, to = offset * EACH;
        for (let row = 0; row < PUFF; row++) puffs[to + row] = field.puffs[from + row];
        puffs[to] += way[0] * by;
        puffs[to + 2] += way[1] * by;
        puffs[to + PUFF] = shown;
      }
    }
    blown = gone;
  }

  function sort(posX: number, posY: number, posZ: number) {
    for (let index = 0, offset = 0; index < away.length; index++, offset += EACH) away[index] = (puffs[offset] - posX) ** 2 + (puffs[offset + 1] - posY) ** 2 + (puffs[offset + 2] - posZ) ** 2;
    order.sort((first, second) => away[second] - away[first]);
    for (let index = 0; index < order.length; index++) for (let row = 0, from = order[index] * EACH, to = index * EACH; row < EACH; row++) buffer.array[to + row] = puffs[from + row];
    upload(order.length);
  }

  return {
    mesh,
    * build() {
      if (uniforms.sides.value) return;
      const { sides, others, size } = yield* puffPictures();
      uniforms.sides.value = picture(THREE, sides, size);
      uniforms.others.value = picture(THREE, others, size);
    },
    set(next: CloudField, wind: number[]) {
      const count = Math.min(scenePuffs.most, next.puffs.length / PUFF);
      field = next;
      way = wind;
      puffs = new Float32Array(count * EACH);
      order = Uint32Array.from({ length: count }, (_, index) => index);
      away = new Float32Array(count);
      geometry.instanceCount = count;
      sorted.x = 1e9;
    },
    /** middle: of the field, in the world; over: how far the eye is above it; gone: how far the wind has blown since set(); nearer: the scale of what is drawn nearer than it is and has to be covered by them. Returns how thick the cloud is right where the eye is, 0..1. */
    update(middle: Three.Vector3, eye: Three.Vector3, over: number, gone: number, nearer: number, { fog, lit, dark, keyDir }: CloudAir) {
      mesh.visible = order.length > 0;
      if (!mesh.visible) return 0;
      let posX = eye.x - middle.x, posZ = eye.z - middle.z;
      const posY = eye.y - middle.y, moved = Math.hypot(sorted.x - posX, sorted.y - posY, sorted.z - posZ) + gone - blown;
      if (moved > Math.max(scenePuffs.sort[0], Math.abs(over) * scenePuffs.sort[1])) {
        blow(gone);
        sort(sorted.x = posX, sorted.y = posY, sorted.z = posZ);
      }
      const on = [way[0] * (gone - blown), way[1] * (gone - blown)]; // since then all of them together
      uniforms.middle.value.set(middle.x + on[0], middle.y, middle.z + on[1]);
      uniforms.eye.value.copy(eye);
      uniforms.nearer.value = nearer;
      uniforms.light.value.copy(keyDir);
      uniforms.fogCol.value.copy(fog);
      uniforms.lit.value.copy(lit);
      uniforms.dark.value.copy(dark);
      if (Math.abs(over) > scenePuffs.reach) return 0;
      posX -= on[0];
      posZ -= on[1];
      let thick = 0;
      for (let offset = 0; offset < puffs.length; offset += EACH) {
        const radius = puffs[offset + 3], d2 = (puffs[offset] - posX) ** 2 + (puffs[offset + 1] - posY) ** 2 + (puffs[offset + 2] - posZ) ** 2;
        if (d2 < radius * radius) thick += 1 - d2 / (radius * radius);
      }
      return Math.min(1, thick * scenePuffs.inside);
    },
    dispose() {
      geometry.dispose();
      mesh.material.dispose();
      uniforms.sides.value?.dispose();
      uniforms.others.value?.dispose();
    },
  };
}
