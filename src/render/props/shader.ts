import * as swatch from '../../theme/materials.ts';
import type * as Three from 'three';
import type { TextureLibrary } from '../types.ts';
import type { GameMap } from '../../sim/terrain.ts';
// Unified prop shading: every static prop uses one patched MeshStandardMaterial (plus a cutout twin and shadow-depth twins).
// The fragment shader (fragmentglsl.ts) draws texture library layers (world-unit box / triplanar uvs), patterns,
// weathering and damage; the vertex shader (vertexglsl.ts) sways and collapses objects from a per-object state texture, so
// nothing is rebuilt when they are destroyed.
// Vertex attributes (builder.ts): position, normal (int8), color (sRGB u8, alpha = piece seed), aUv (world-unit uv),
// aMat (u16: object slot, pattern and face half width, texture layer and pattern param (packing: patterns.ts),
// roughness << 8 | tint bit << 7 | metalness).
import { PROPS } from '../../config/index.ts';
import { commonPars, glslFloat, v3 } from './commonglsl.ts';
import { DEPTH_CUT, finish, fragmentPars, NORMALS } from './fragmentglsl.ts';
import { STATE_W, TEXELS } from './patterns.ts';
import { COLOR_VERTEX, PROJECT_VERTEX, STATE_FETCH, vertexPars } from './vertexglsl.ts';

export type Shading = ReturnType<typeof createPropShading>;
export type PropTextures = ReturnType<TextureLibrary['propArrays']>;
export interface Grown { colors: readonly number[]; strand: number; glow: number; gain: number; climb: readonly number[] }
export interface Settled { amount: number; color: number; banks?: number }
interface PatchOptions {
  low?: boolean; cutout?: boolean; interior?: boolean; depth?: boolean;
  tex?: PropTextures; grown?: Grown | null; growth?: GameMap['growth'];
}

/** Patch a fresh material in place. opts {depth, cutout, low, interior, tex}. */
function patch<T extends Three.MeshStandardMaterial | Three.MeshDepthMaterial>(THREE: typeof Three, mat: T, uniforms: Record<string, Three.IUniform<unknown>>, opts: PatchOptions) {
  const defines = { ...(mat.defines || {}) };
  if (opts.low) defines.P_LOW = '';
  if (opts.interior) defines.P_INTERIOR = '';
  if (opts.tex) defines.P_TEX = '';
  if (opts.cutout) defines.P_CUTOUT = '';
  if (opts.depth) defines.P_DEPTH = '';
  if (opts.grown) defines.P_GROWN = '';
  mat.defines = defines;
  const { color, intensity, fade } = PROPS.flash;
  const flash = `${glslFloat(intensity * 0.35)} * ${v3(THREE, color)} * exp(-since * ${glslFloat(fade)})`;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    let vs = sh.vertexShader.replace('#include <common>', '#include <common>\n' + vertexPars())
      .replace('void main() {', 'void main() {\n' + STATE_FETCH)
      .replace('#include <project_vertex>', PROJECT_VERTEX)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = pW4;');
    if (!opts.depth) vs = vs.replace('#include <color_vertex>', COLOR_VERTEX);
    sh.vertexShader = vs;
    if (opts.depth) {
      if (opts.cutout) {
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vPUv; varying vec4 vPMat; varying vec3 vPRM;\n' + commonPars(opts.tex ?? null))
          .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n' + DEPTH_CUT);
      }
      return;
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + fragmentPars(THREE, opts.tex ?? null))
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.a = 1.0;
        vec3 pEmit = vec3(0.0); float pRough = vPRM.x, pMetal = vPRM.y;
        float pHgt = pShade(diffuseColor.rgb, pRough, pMetal, pEmit, vPN * inversesqrt(max(dot(vPN, vPN), 1e-8)));
        ${finish(flash, opts.grown)}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(pRough, 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(pMetal, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', NORMALS)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += pEmit;');
  };
  const key = ['ashen-props', opts.depth ? 'depth' : 'lit', opts.cutout ? 'cut' : '', opts.low ? 'low' : '', opts.interior ? 'int' : '',
    opts.grown ? 'grown' : '', opts.tex ? `tex${opts.tex.scale.map((side) => side.toFixed(5)).join('_')}` : ''].join('-');
  mat.customProgramCacheKey = () => key;
  mat.userData.shared = true;
  return mat;
}

/** map.growth as a texture over the ground. */
function growthUniforms(THREE: typeof Three, { x0, y0, cell, cols, rows, data }: NonNullable<GameMap['growth']>) {
  const material = new THREE.DataTexture(Uint8Array.from(data, (geometry) => geometry * 255), cols, rows, THREE.RedFormat);
  material.magFilter = material.minFilter = THREE.LinearFilter;
  material.unpackAlignment = 1;
  material.needsUpdate = true;
  return { uPGrowth: { value: material }, uPGrowAt: { value: new THREE.Vector4(x0 - cell / 2, y0 - cell / 2, 1 / (cols * cell), 1 / (rows * cell)) } };
}

/**
 * Shared prop shading for one mission: state texture + uniforms + lit / cutout / depth / cutout-depth materials;
 * the `instanced` set is for instanced meshes.
 * `capacity` object slots; opts {low (no bump, one noise octave), interior (window interiors and recesses),
 * tex (texture arrays, owned by the texture library, or null), grown (the look of the swarm's growth over them, fragmentglsl.ts) with growth (map.growth)}. destruction.ts updates the state texture.
 */
export function createPropShading(THREE: typeof Three, capacity: number, opts: PatchOptions = {}) {
  const rows = Math.max(1, Math.ceil((capacity * TEXELS) / STATE_W));
  const data = new Float32Array(STATE_W * rows * 4);
  const state = new THREE.DataTexture(data, STATE_W, rows, THREE.RGBAFormat, THREE.FloatType);
  state.magFilter = state.minFilter = THREE.NearestFilter;
  state.generateMipmaps = false;
  state.needsUpdate = true;
  const tex = opts.tex ?? null;
  const uniforms = {
    uPState: { value: state }, uPTime: { value: 0 }, uPWind: { value: new THREE.Vector2(0.2, 0.1) },
    uPLit: { value: PROPS.windowLit }, uPCover: { value: new THREE.Vector4(0.5, 0.5, 0.5, 0) }, uPWet: { value: 0 }, uPMoss: { value: 0 }, uPAsh: { value: 0 },
    uPKey: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() }, uPKeyCol: { value: new THREE.Color(0.6, 0.65, 0.8) },
    uPTexA: { value: tex?.albedo ?? null }, uPTexS: { value: tex?.surface ?? null },
  };
  const growth = opts.grown ? growthUniforms(THREE, opts.growth!) : null;
  if (growth) Object.assign(uniforms, growth);
  const options = { low: !!opts.low, interior: !!opts.interior, tex, grown: opts.grown ?? null };
  const base = { color: swatch.white, vertexColors: true, roughness: 1, metalness: 0 };
  const depthBase = { depthPacking: THREE.RGBADepthPacking };
  const materials = () => {
    const lit = patch(THREE, new THREE.MeshStandardMaterial(base), uniforms, options);
    const cut = patch(THREE, new THREE.MeshStandardMaterial({ ...base, side: THREE.DoubleSide }), uniforms, { ...options, cutout: true });
    const depth = patch(THREE, new THREE.MeshDepthMaterial(depthBase), uniforms, { depth: true });
    const depthCut = patch(THREE, new THREE.MeshDepthMaterial({ ...depthBase, side: THREE.DoubleSide }), uniforms, { depth: true, cutout: true, tex });
    lit.name = 'props';
    cut.name = 'propsCutout';
    return { lit, cut, depth, depthCut };
  };
  // three.js looks a material's program up again whenever it goes from an instanced mesh to a plain one, so each kind has its own set
  const merged = materials(), instanced = materials();
  return {
    uniforms, texture: state, data, capacity: (STATE_W * rows) / TEXELS, ...merged, instanced,
    /** Free the state texture and the materials. */
    dispose() {
      state.dispose();
      growth?.uPGrowth.value.dispose();
      for (const material of [merged, instanced].flatMap(Object.values)) material.dispose();
    },
  };
}
