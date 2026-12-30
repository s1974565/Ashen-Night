// Procedural PBR texture library.
//
// createTextureLibrary(THREE, renderer, quality, gpu) -> lib, made once per quality by renderer3d and shared on ctx.textures
// (gpu: render/gpu.ts). Nothing exists until lib.load(), a step generator (core/tasks.ts), has run to its end; one run at a
// time, and a cancelled run leaves the library empty. Everything the game's config uses is painted then, and nothing later:
//   lib.get(name) -> { map, normalMap, roughnessMap, aoMap, metalnessMap, size, neutral } | null for a name load() was not given
//     map: sRGB albedo (alpha = coverage for 'leaves', 1 elsewhere); normalMap: tangent space (OpenGL, +Y = +v), linear;
//     roughnessMap/aoMap/metalnessMap: one linear ORM texture (R = ambient occlusion, G = roughness, B = metalness), which is
//     exactly how MeshStandardMaterial reads those three maps, so set all three (and metalness = 1 when you use metalnessMap).
//     size: sim units one tile covers (set geometry UVs to world units / size). neutral: true when the albedo is near-white
//     paint/render meant to be tinted by material.color.
//   lib.ground() -> the terrain's texture arrays { map (sRGB albedo, a = height), detail (rg = normal xy, b = roughness,
//     a = AO), layers ['grass', ...] (RENDER.textures.ground), size [units per tile per layer], mean [linear rgb per layer] }
//   lib.propArrays() -> the prop shader's texture arrays { albedo (sRGB, a = coverage), surface (packed as detail above),
//     scale [1 / units per tile per layer], layers (count) }, or null when the quality turns prop textures off
//   lib.names: every texture there is. lib.dispose(): frees everything.
// Every texture repeats, is mipmapped and anisotropic, and is shared: users neither dispose nor change it. They live on the
// GPU only (render targets, no copy in memory), so Texture.clone() of one is an empty texture: scale the UVs instead.
import type { QualityName, Gpu } from './types.ts';
import type * as Three from 'three';
import { PROPS, RENDER, VISUALS } from '../config/index.ts';
import { createPainter } from './textures/painter.ts';

type TextureTarget = Three.WebGLRenderTarget | Three.WebGLArrayRenderTarget;
interface TextureJob { target: TextureTarget; names: readonly string[]; heightAlpha: boolean; stored?: number }
interface TextureSet {
  targets: TextureJob[];
  entries: Map<string, ReturnType<typeof textureEntry>>;
  ground: { map: Three.DataArrayTexture; detail: Three.DataArrayTexture; layers: readonly string[]; size: number[]; mean: Float32Array };
  props: { albedo: Three.DataArrayTexture; surface: Three.DataArrayTexture; layers: number; scale: number[] } | null;
}
type Entry = { size: number; depth: number; neutral?: boolean };

const texturesLook = RENDER.textures;
const library: Record<string, Entry> = texturesLook.lib;

function textureEntry({ target, names: [name] }: TextureJob) {
  const [map, normalMap, orm] = target.textures;
  return { map, normalMap, roughnessMap: orm, aoMap: orm, metalnessMap: orm, size: library[name].size, neutral: !!library[name].neutral };
}

/** Names the unit materials use as plain textures at a quality; everything else is only a layer of an array. */
function unitTextures(quality: QualityName) {
  return VISUALS.quality[quality]?.detail ? Object.values(VISUALS.material.detail).map((detail) => detail.texture) : [];
}

export function createTextureLibrary(THREE: typeof Three, renderer: Three.WebGLRenderer, quality: QualityName, gpu: Gpu) {
  const count = texturesLook.res[quality] || texturesLook.res.medium;
  const aniso = Math.min(texturesLook.anisotropy[quality] || 4, renderer.capabilities.getMaxAnisotropy());
  const sampling: Three.RenderTargetOptions = { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter };
  let set: TextureSet | null = null; // what load() made: { targets, entries, ground, props }

  /** Two array textures with a layer per name: sRGB albedo and packed surface. */
  function arrayPair(names: readonly string[], anisotropy: number, heightAlpha: boolean) {
    const target = new THREE.WebGLArrayRenderTarget(count, count, names.length, { ...sampling, count: 2, anisotropy });
    target.texture.colorSpace = THREE.SRGBColorSpace;
    Object.assign(target.textures[1], { wrapR: THREE.ClampToEdgeWrapping }); // three.js makes only the first one an array texture with a wrapR
    return { target, names, heightAlpha };
  }

  /** The three textures of one plain library entry: sRGB albedo, normal, ORM. */
  function plainTextures(name: string) {
    const target = new THREE.WebGLRenderTarget(count, count, { ...sampling, count: 3, anisotropy: aniso });
    target.texture.colorSpace = THREE.SRGBColorSpace;
    for (const texture of target.textures) texture.name = `ash-${name}`;
    return { target, names: [name], heightAlpha: false };
  }



  /** Paint every texture that the targets hold, compiling a few generators ahead; the last layer of a target fills its mips. */
  function* paint(painter: ReturnType<typeof createPainter>, targets: TextureJob[]) {
    const names = [...new Set(targets.flatMap((target) => target.names))];
    const waiting = [];
    let issued = 0;
    yield* painter.ready();
    for (let done = 0; done < names.length; done++) {
      while (issued < names.length && waiting.length < painter.ahead) {
        const name = names[issued++];
        waiting.push(painter.prepare(name, library[name].depth / library[name].size));
      }
      const job = waiting.shift()!;
      yield* job.ready();
      job.draw();
      for (const target of targets) {
        const layer = target.names.indexOf(job.name);
        if (layer < 0) continue;
        target.stored = (target.stored ?? 0) + 1;
        for (const texture of target.target.textures) texture.generateMipmaps = target.stored === target.names.length;
        painter.store(target.target, layer, target.heightAlpha);
      }
      yield gpu.fence();
      yield (done + 1) / names.length;
    }
  }

  /** Steps that paint everything the game uses at this quality, plus `names` as plain textures (see get). */
  function* load(names = unitTextures(quality)) {
    if (set) return;
    const painter = createPainter(THREE, renderer, gpu, count);
    const ground = arrayPair(texturesLook.ground, aniso, true);
    const props = PROPS.textures.size[quality] ? arrayPair(PROPS.textures.layers, Math.min(texturesLook.propAnisotropy, aniso), false) : null;
    const plain = names.map(plainTextures);
    const targets = [ground, ...(props ? [props] : []), ...plain];
    try {
      yield* paint(painter, targets);
      const [map, detail] = ground.target.textures;
      let mean: Float32Array = null!;
      yield painter.layerMeans(map, texturesLook.ground.length).then((values) => { mean = values; });
      const size = (name: string) => library[name].size;
      set = {
        targets,
        entries: new Map(plain.map((texture) => [texture.names[0], textureEntry(texture)])),
        ground: { map, detail, layers: texturesLook.ground, size: texturesLook.ground.map(size), mean },
        props: props && { albedo: props.target.textures[0], surface: props.target.textures[1], layers: props.names.length,
          scale: props.names.map((name) => 1 / size(name)) },
      };
    } finally {
      painter.dispose();
      if (!set) for (const target of targets) target.target.dispose();
    }
  }

  return {
    names: Object.keys(texturesLook.lib),
    load,
    get: (name: string) => set?.entries.get(name) ?? null,
    ground: () => set?.ground ?? null,
    propArrays: () => set?.props ?? null,
    dispose() {
      for (const time of set?.targets ?? []) time.target.dispose();
      set = null;
    },
  };
}
