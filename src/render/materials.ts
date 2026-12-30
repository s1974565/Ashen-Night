// Shared palette materials and procedural textures for the 3D scene.
//
// Lit surfaces (MeshStandardMaterial): rock, rubble, rust, foliage, wood, metalLight
// Additive, transparent, no depth write (fake light volumes): beam (fades from the cone apex, uv.y 1 -> 0),
//   lampCone (soft light cone: fades from the apex and toward its silhouette edges, multiplied by the colour attribute)
// Textures: textures.waterNormal, textures.softDot (radial puff for points/sprites), textures.beamFade,
//   textures.tread (tread marks: two chevron bands, dark on transparent)
// keep(name, make): the material of that name, made once and then kept for the renderer's life, so its shader program stays
//   linked from map to map; whoever uses it sets its per-map values (uniforms) each time.
// All of these have userData.shared = true (owners of meshes must not dispose them).
// disposeTree(obj): dispose geometries and non-shared materials under an object.
import * as pigment from '../theme/effects.ts';
import type * as Three from 'three';
import { PROPS, RENDER } from '../config/index.ts';
import { fogKeep } from './fogglsl.ts';

type CanvasSurface = HTMLCanvasElement | OffscreenCanvas;
type DrawContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Lit = Record<keyof typeof materialsLook.lit, Three.MeshStandardMaterial>;

const materialsLook = RENDER.materials;

/** Create every shared material and texture once per renderer. */
export function createMaterials(THREE: typeof Three) {
  const textures = {
    waterNormal: waterNormalTexture(THREE),
    softDot: softDotTexture(THREE),
    tread: treadTexture(THREE),
    beamFade: beamFadeTexture(THREE),
  };
  const kept = new Map<string, Three.Material>();
  const keep = <MaterialType extends Three.Material>(name: string, make: () => MaterialType) => {
    if (!kept.has(name)) {
      kept.set(name, make());
      kept.get(name)!.userData.shared = true;
    }
    return kept.get(name) as MaterialType;
  };
  const library = { textures, keep } as { textures: typeof textures; keep: typeof keep; dispose(): void; beam: Three.MeshBasicMaterial; lampCone: Three.ShaderMaterial } & Lit;
  for (const [name, opts] of Object.entries(materialsLook.lit)) library[name as keyof Lit] = keep(name, () => new THREE.MeshStandardMaterial(opts));
  const additive: Three.MaterialParameters = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  library.beam = keep('beam', () => new THREE.MeshBasicMaterial({ ...materialsLook.beam, map: textures.beamFade, side: THREE.DoubleSide, ...additive }));
  library.lampCone = keep('lampCone', () => lampConeMaterial(THREE, additive));
  library.dispose = () => {
    for (const mat of kept.values()) mat.dispose();
    for (const texture of Object.values(textures)) texture.dispose();
  };
  return library;
}

/** Dusty light cone: bright at the apex and where the cone faces the viewer, gone at grazing edges and in the fog. */
function lampConeMaterial(THREE: typeof Three, additive: Three.MaterialParameters) {
  const lampLook = PROPS.lamp;
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { tint: { value: new THREE.Color(lampLook.color).multiplyScalar(lampLook.coneGain) } }]),
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vCol;
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal;
        vV = -mvPosition.xyz;
        vH = uv.y;
        #ifdef USE_COLOR
          vCol = color;
        #else
          vCol = vec3(1.0);
        #endif
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 tint; varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vCol;
      #include <fog_pars_fragment>
      void main() {
        vec3 n = vN * inversesqrt(max(dot(vN, vN), 1e-8));
        vec3 v = vV * inversesqrt(max(dot(vV, vV), 1e-8));
        float face = abs(dot(n, v));
        float a = face * face * vH * vH;
        ${fogKeep('        ')}
        gl_FragColor = vec4(tint * vCol * a * fogKeep, 1.0);
      }`,
    side: THREE.DoubleSide, fog: true, ...additive,
  });
}

// ---------- procedural textures ----------

function canvas2d(size: number) {
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size)
    : Object.assign(document.createElement('canvas'), { width: size, height: size });
  return [canvas, canvas.getContext('2d')!] as const;
}

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Draw into a fresh square canvas with draw(ctx2d, size) and wrap it as a repeating texture. */
function canvasTexture(THREE: typeof Three, size: number, draw: (context: DrawContext, size: number) => void) {
  const [canvas, context] = canvas2d(size);
  draw(context, size);
  return texture(THREE, canvas, THREE.SRGBColorSpace);
}

function texture(THREE: typeof Three, surface: CanvasSurface, colorSpace: Three.ColorSpace) {
  const map = new THREE.CanvasTexture(surface);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = colorSpace;
  map.anisotropy = 4;
  return map;
}

/** Tileable rippled normal map for the river. */
function waterNormalTexture(THREE: typeof Three) {
  const size = 256, rnd = seeded(7);
  // a few long swells and many short chop waves (amplitude falls with frequency so the surface reads as water, not foil)
  const waves = Array.from({ length: 28 }, (_, index) => {
    const fraction = index < 6 ? 3 : index < 16 ? 9 : 20;
    const kx = Math.round((rnd() - 0.5) * 2 * fraction), ky = Math.round((rnd() - 0.5) * 2 * fraction) || 1;
    const ph = rnd() * 6.28, angle = (0.4 + rnd()) / Math.hypot(kx, ky);
    // whole waves per tile: the phase repeats every `size` steps, so one period of sines serves every texel
    return { kx, ky, sine: Float64Array.from({ length: size }, (_, gain) => angle * Math.sin((gain / size) * Math.PI * 2 + ph)) };
  });
  const mask = size - 1, sum = new Float64Array(size * size);
  for (const { kx, ky, sine } of waves) {
    for (let row = 0, index = 0; row < size; row++) for (let col = 0; col < size; col++, index++) sum[index] += sine[(kx * col + ky * row) & mask];
  }
  const hgt = new Float32Array(sum);
  const [canvas, context] = canvas2d(size);
  const img = context.createImageData(size, size);
  const at = (posX: number, posY: number) => hgt[(posY & mask) * size + (posX & mask)];
  for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
    const dx = (at(col + 1, row) - at(col - 1, row)) * 0.5, dy = (at(col, row + 1) - at(col, row - 1)) * 0.5;
    const length = Math.sqrt(dx * dx + dy * dy + 1), index = (row * size + col) * 4;
    img.data[index] = (-dx / length * 0.5 + 0.5) * 255;
    img.data[index + 1] = (-dy / length * 0.5 + 0.5) * 255;
    img.data[index + 2] = (1 / length * 0.5 + 0.5) * 255;
    img.data[index + 3] = 255;
  }
  context.putImageData(img, 0, 0);
  return texture(THREE, canvas, THREE.NoColorSpace);
}

/** Vertical fade from white (uv.y 1) to black. */
function beamFadeTexture(THREE: typeof Three) {
  return canvasTexture(THREE, 64, (context, size) => {
    const grd = context.createLinearGradient(0, 0, 0, size);
    grd.addColorStop(0, pigment.white);
    grd.addColorStop(1, pigment.black);
    context.fillStyle = grd;
    context.fillRect(0, 0, size, size);
  });
}

/** White radial falloff used by puffs, stars and halos. */
function softDotTexture(THREE: typeof Three) {
  const map = canvasTexture(THREE, 64, (context, size) => {
    const grd = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grd.addColorStop(0, pigment.texture.opaque);
    grd.addColorStop(0.4, pigment.texture.soft);
    grd.addColorStop(1, pigment.texture.clear);
    context.fillStyle = grd;
    context.fillRect(0, 0, size, size);
  });
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  return map;
}

/** Tileable tread texture: two chevron-patterned bands, dark on transparent (u across the track, v along it). */
function treadTexture(THREE: typeof Three) {
  return canvasTexture(THREE, 64, (context, size) => {
    context.clearRect(0, 0, size, size);
    for (const x0 of [0, size * 0.62]) {
      context.fillStyle = pigment.texture.tread;
      context.fillRect(x0, 0, size * 0.38, size);
      context.strokeStyle = pigment.texture.chevron;
      context.lineWidth = 3;
      for (let row = -8; row < size + 8; row += 10) {
        context.beginPath();
        context.moveTo(x0 + 2, row);
        context.lineTo(x0 + size * 0.19, row + 5);
        context.lineTo(x0 + size * 0.38 - 2, row);
        context.stroke();
      }
    }
  });
}

/** Dispose every geometry and non-shared material under an object (kept materials are left alone). */
export function disposeTree(obj: Three.Object3D) {
  obj.traverse((object) => {
    const mesh = object as Three.Mesh;
    mesh.geometry?.dispose();
    if ('isInstancedMesh' in object && object.isInstancedMesh) (object as Three.InstancedMesh).dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) if (material && !material.userData.shared) material.dispose();
  });
}
