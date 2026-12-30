import type * as Three from 'three';
import type { Gpu } from '../types.ts';
// The offscreen passes that paint library textures: a generator's height field, then its albedo, normal and ORM from it (all
// n×n scratch targets), stored from there into the textures the game samples. Nothing here waits for the GPU: programs are
// issued first and drawn with only after their ready() steps.
import { RENDER } from '../../config/index.ts';
import { screenTriangle } from '../geometry.ts';
import { GENERATORS } from './generators.ts';
import { withFunctions } from './functions.ts';

type Target = Three.WebGLRenderTarget | Three.WebGLArrayRenderTarget;

const VERTEX = `
precision highp float;
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const PRECISION = `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;`;

// noises most looks share, only written into the ones that read them
const SHARED: Record<string, string> = {
  big: 'float big = fbm(uv, vec2(3.0), 4, 70.0);',
  mid: 'float mid = fbm(uv, vec2(12.0), 3, 71.0);',
  fine: 'float fine = gnoise(uv * 128.0, vec2(128.0), 72.0);',
};

/** Pass 1: the height field alone (half float, so normals do not band). */
const heightShader = ({ height }: { height: string }) => `${PRECISION}
uniform float uN;
layout(location = 0) out vec4 oH;
${withFunctions(`float heightAt(vec2 uv) {${height}\n}`)}
void main() { oH = vec4(heightAt(gl_FragCoord.xy / uN)); }`;

/** Pass 2: normal from height differences, cavity AO from the height ring, then albedo / roughness / metalness. */
const lookShader = ({ look }: { look: string }) => `${PRECISION}
uniform float uN, uBump;
uniform sampler2D uHeight;
layout(location = 0) out vec4 oAlb;
layout(location = 1) out vec4 oNrm;
layout(location = 2) out vec4 oOrm;
${withFunctions(`void look(vec2 uv, float h, float cav, out vec3 col, out float rough, out float metal, out float alpha) {
  col = vec3(0.5); rough = 0.9; metal = 0.0; alpha = 1.0;
  ${Object.keys(SHARED).filter((name) => new RegExp(`\\b${name}\\b`).test(look)).map((name) => SHARED[name]).join('\n  ')}
  ${look}
}`)}
float hAt(ivec2 p) { int n = int(uN); return texelFetch(uHeight, ivec2((p.x + n) % n, (p.y + n) % n), 0).r; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 uv = gl_FragCoord.xy / uN;
  float h = hAt(p);
  float hl = hAt(p - ivec2(1, 0)), hr = hAt(p + ivec2(1, 0)), hd = hAt(p - ivec2(0, 1)), hu = hAt(p + ivec2(0, 1));
  float ring = 0.0;
  for (int k = 0; k < 8; k++) {
    float a = float(k) * 0.785398;
    ring += hAt(p + ivec2(round(vec2(cos(a), sin(a)) * uN / 128.0)));
  }
  float avg = (hl + hr + hd + hu) * 0.0625 + ring * 0.09375;
  float cav = clamp((avg - h) * 6.0, 0.0, 1.0);
  float e = 1.0 / uN;
  vec3 n = normalize(vec3(-(hr - hl) / (2.0 * e) * uBump, -(hu - hd) / (2.0 * e) * uBump, 1.0));
  vec3 col; float rough, metal, alpha;
  look(uv, h, cav, col, rough, metal, alpha);
  oAlb = vec4(clamp(col, 0.0, 1.0), alpha);
  oNrm = vec4(n * 0.5 + 0.5, clamp(h, 0.0, 1.0));
  oOrm = vec4(clamp(1.0 - cav * 0.85, 0.0, 1.0), clamp(rough, 0.02, 1.0), clamp(metal, 0.0, 1.0), 1.0);
}`;

/**
 * Scratch outputs into the final textures. The albedo target is sRGB and encodes what is written to it, so the authored sRGB
 * colour goes in as linear. uPacked: the second texture holds normal xy, roughness, AO (array layers) instead of the normal
 * and height; uHeightAlpha: the albedo's alpha is the height instead of coverage.
 */
const STORE = `${PRECISION}
uniform sampler2D uAlbedo, uNormal, uOrm;
uniform bool uPacked, uHeightAlpha;
layout(location = 0) out vec4 oAlb;
layout(location = 1) out vec4 oNrm;
layout(location = 2) out vec4 oOrm;
vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 alb = texelFetch(uAlbedo, p, 0), nrm = texelFetch(uNormal, p, 0), orm = texelFetch(uOrm, p, 0);
  oAlb = vec4(toLinear(alb.rgb), uHeightAlpha ? nrm.a : alb.a);
  oNrm = uPacked ? vec4(nrm.xy, orm.gr) : nrm;
  oOrm = orm;
}`;

const MEAN_STEP = 16; // every 16th column is plenty for a mean colour

/** Texel (x, layer) = linear mean of column x * MEAN_STEP of that array layer. */
const COLUMN_MEAN = `${PRECISION}
uniform sampler2DArray uMap;
layout(location = 0) out vec4 oMean;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  int n = textureSize(uMap, 0).y;
  vec3 sum = vec3(0.0);
  for (int y = 0; y < n; y++) sum += texelFetch(uMap, ivec3(p.x * ${MEAN_STEP}, y, p.y), 0).rgb;
  oMean = vec4(sum / float(n), 1.0);
}`;

/** Paints generators at n×n texels. Used for one library load, then disposed. */
export function createPainter(THREE: typeof Three, renderer: Three.WebGLRenderer, gpu: Gpu, count: number) {
  const scratch = { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;
  const height = new THREE.WebGLRenderTarget(count, count, { ...scratch, type: THREE.HalfFloatType });
  const outputs = new THREE.WebGLRenderTarget(count, count, { ...scratch, count: 3 });
  const triangle = screenTriangle(THREE), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const scene = new THREE.Scene(), mesh: Three.Mesh = new THREE.Mesh(triangle);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const materials = new Set<Three.RawShaderMaterial>();

  // raw: no built-in shader chunks to compile, and the program does not depend on the renderer's state
  function material(name: string, fragmentShader: string, values: Record<string, unknown>) {
    const uniforms = Object.fromEntries(Object.entries(values).map(([offset, value]) => [offset, { value }]));
    const localMaterial = new THREE.RawShaderMaterial({ name, glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader,
      uniforms, depthTest: false, depthWrite: false });
    materials.add(localMaterial);
    return localMaterial;
  }

  /** Starts compiling at once; the steps it returns end when the materials can be drawn with. */
  const prepareMaterials = (...list: Three.RawShaderMaterial[]) => gpu.link(list.map((inputMaterial) => new THREE.Mesh(triangle, inputMaterial)), { camera });

  function draw(inputMaterial: Three.RawShaderMaterial, target: Target, layer = 0) {
    const previous = renderer.getRenderTarget();
    mesh.material = inputMaterial;
    renderer.setRenderTarget(target, layer);
    renderer.render(scene, camera);
    renderer.setRenderTarget(previous);
  }

  const [albedo, normal, orm] = outputs.textures;
  const storing = material('texture-store', STORE, { uAlbedo: albedo, uNormal: normal, uOrm: orm, uPacked: false, uHeightAlpha: false });
  const averaging = material('texture-mean', COLUMN_MEAN, { uMap: null });

  return {
    /** How many generators to have compiling at once. */
    ahead: RENDER.textures.compileAhead[gpu.parallel ? 'parallel' : 'serial'],

    /** Steps to run before store() and layerMeans(). */
    ready: prepareMaterials(storing, averaging),

    /**
     * Issue a generator's programs (bump = relief depth / tile size). When nothing else is queued on the GPU, run the steps
     * of ready(); then draw() paints it into the scratch outputs, once.
     */
    prepare(name: string, bump: number) {
      const geometry = GENERATORS[name as keyof typeof GENERATORS];
      const passes = [material(`texture-height-${name}`, heightShader(geometry), { uN: count }),
        material(`texture-look-${name}`, lookShader(geometry), { uN: count, uBump: bump, uHeight: height.texture })];
      return {
        name,
        ready: prepareMaterials(...passes),
        draw() {
          draw(passes[0], height);
          draw(passes[1], outputs);
          for (const localMaterial of passes) { localMaterial.dispose(); materials.delete(localMaterial); }
        },
      };
    },

    /** Copy the painted generator into `target`: {albedo, normal + height, ORM}, or one layer of a packed array pair. */
    store(target: Target, layer: number, heightAlpha: boolean) {
      storing.uniforms.uPacked.value = 'isWebGLArrayRenderTarget' in target && !!target.isWebGLArrayRenderTarget;
      storing.uniforms.uHeightAlpha.value = heightAlpha;
      draw(storing, target, layer);
    },

    /** Linear mean colour per layer of an sRGB texture array: a promise of a Float32Array, three values per layer. */
    async layerMeans(map: Three.Texture, layers: number) {
      const columns = count / MEAN_STEP;
      const target = new THREE.WebGLRenderTarget(columns, layers, { ...scratch, type: THREE.FloatType });
      averaging.uniforms.uMap.value = map;
      draw(averaging, target);
      const texels = await gpu.read(target, columns, layers, new Float32Array(columns * layers * 4)).finally(() => target.dispose());
      const mean = new Float32Array(layers * 3);
      for (let index = 0; index < columns * layers; index++) {
        for (let column = 0; column < 3; column++) mean[Math.floor(index / columns) * 3 + column] += texels[index * 4 + column] / columns;
      }
      return mean;
    },

    dispose() {
      height.dispose();
      outputs.dispose();
      triangle.dispose();
      for (const localMaterial of materials) localMaterial.dispose();
    },
  };
}
