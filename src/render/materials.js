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
import { PROPS, RENDER } from '../config/index.js';
import { fogKeep } from './fogglsl.js';

const M = RENDER.materials;

/** Create every shared material and texture once per renderer. */
export function createMaterials(THREE) {
  const textures = {
    waterNormal: waterNormalTexture(THREE),
    softDot: softDotTexture(THREE),
    tread: treadTexture(THREE),
    beamFade: beamFadeTexture(THREE),
  };
  const kept = new Map();
  const keep = (name, make) => {
    if (!kept.has(name)) {
      kept.set(name, make());
      kept.get(name).userData.shared = true;
    }
    return kept.get(name);
  };
  const m = { textures, keep };
  for (const [name, opts] of Object.entries(M.lit)) m[name] = keep(name, () => new THREE.MeshStandardMaterial(opts));
  const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  m.beam = keep('beam', () => new THREE.MeshBasicMaterial({ ...M.beam, map: textures.beamFade, side: THREE.DoubleSide, ...additive }));
  m.lampCone = keep('lampCone', () => lampConeMaterial(THREE, additive));
  m.dispose = () => {
    for (const mat of kept.values()) mat.dispose();
    for (const t of Object.values(textures)) t.dispose();
  };
  return m;
}

/** Dusty light cone: bright at the apex and where the cone faces the viewer, gone at grazing edges and in the fog. */
function lampConeMaterial(THREE, additive) {
  const C = PROPS.lamp;
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { tint: { value: new THREE.Color(C.color).multiplyScalar(C.coneGain) } }]),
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

function canvas2d(size) {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size)
    : Object.assign(document.createElement('canvas'), { width: size, height: size });
  return [c, c.getContext('2d')];
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Draw into a fresh square canvas with draw(ctx2d, size) and wrap it as a repeating texture. */
function canvasTexture(THREE, size, draw) {
  const [c, g] = canvas2d(size);
  draw(g, size);
  return texture(THREE, c, THREE.SRGBColorSpace);
}

function texture(THREE, c, colorSpace) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = colorSpace;
  t.anisotropy = 4;
  return t;
}

/** Tileable rippled normal map for the river. */
function waterNormalTexture(THREE) {
  const size = 256, rnd = seeded(7);
  // a few long swells and many short chop waves (amplitude falls with frequency so the surface reads as water, not foil)
  const waves = Array.from({ length: 28 }, (_, i) => {
    const f = i < 6 ? 3 : i < 16 ? 9 : 20;
    const kx = Math.round((rnd() - 0.5) * 2 * f), ky = Math.round((rnd() - 0.5) * 2 * f) || 1;
    const ph = rnd() * 6.28, a = (0.4 + rnd()) / Math.hypot(kx, ky);
    // whole waves per tile: the phase repeats every `size` steps, so one period of sines serves every texel
    return { kx, ky, sine: Float64Array.from({ length: size }, (_, k) => a * Math.sin((k / size) * Math.PI * 2 + ph)) };
  });
  const mask = size - 1, sum = new Float64Array(size * size);
  for (const { kx, ky, sine } of waves) {
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) sum[i] += sine[(kx * x + ky * y) & mask];
  }
  const hgt = new Float32Array(sum);
  const [c, g] = canvas2d(size);
  const img = g.createImageData(size, size);
  const at = (x, y) => hgt[(y & mask) * size + (x & mask)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5, dy = (at(x, y + 1) - at(x, y - 1)) * 0.5;
    const l = Math.sqrt(dx * dx + dy * dy + 1), i = (y * size + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255;
    img.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255;
    img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return texture(THREE, c, THREE.NoColorSpace);
}

/** Vertical fade from white (uv.y 1) to black. */
function beamFadeTexture(THREE) {
  return canvasTexture(THREE, 64, (g, size) => {
    const grd = g.createLinearGradient(0, 0, 0, size);
    grd.addColorStop(0, '#ffffff');
    grd.addColorStop(1, '#000000');
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
  });
}

/** White radial falloff used by puffs, stars and halos. */
function softDotTexture(THREE) {
  const t = canvasTexture(THREE, 64, (g, size) => {
    const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.4, 'rgba(255,255,255,0.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Tileable tread texture: two chevron-patterned bands, dark on transparent (u across the track, v along it). */
function treadTexture(THREE) {
  return canvasTexture(THREE, 64, (g, n) => {
    g.clearRect(0, 0, n, n);
    for (const x0 of [0, n * 0.62]) {
      g.fillStyle = 'rgba(8,7,6,0.55)';
      g.fillRect(x0, 0, n * 0.38, n);
      g.strokeStyle = 'rgba(0,0,0,0.75)';
      g.lineWidth = 3;
      for (let y = -8; y < n + 8; y += 10) {
        g.beginPath();
        g.moveTo(x0 + 2, y);
        g.lineTo(x0 + n * 0.19, y + 5);
        g.lineTo(x0 + n * 0.38 - 2, y);
        g.stroke();
      }
    }
  });
}

/** Dispose every geometry and non-shared material under an object (kept materials are left alone). */
export function disposeTree(obj) {
  obj.traverse((o) => {
    o.geometry?.dispose();
    if (o.isInstancedMesh) o.dispose();
    for (const m of [].concat(o.material || [])) if (!m.userData.shared) m.dispose();
  });
}
