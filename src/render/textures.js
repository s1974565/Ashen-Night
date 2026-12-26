// Procedural PBR texture library.
//
// createTextureLibrary(THREE, renderer, quality, gpu) -> lib, made once per quality by renderer3d and shared on ctx.textures
// (gpu: render/gpu.js). Nothing exists until lib.load(), a step generator (core/tasks.js), has run to its end; one run at a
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
import { PROPS, RENDER, VISUALS } from '../config/index.js';
import { createPainter } from './textures/painter.js';

const X = RENDER.textures;

/** Names the unit materials use as plain textures at a quality; everything else is only a layer of an array. */
function unitTextures(quality) {
  return VISUALS.quality[quality]?.detail ? Object.values(VISUALS.material.detail).map((d) => d.texture) : [];
}

export function createTextureLibrary(THREE, renderer, quality, gpu) {
  const n = X.res[quality] || X.res.medium;
  const aniso = Math.min(X.anisotropy[quality] || 4, renderer.capabilities.getMaxAnisotropy());
  const sampling = { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter };
  let set = null; // what load() made: { targets, entries, ground, props }

  /** Two array textures with a layer per name: sRGB albedo and packed surface. */
  function arrayPair(names, anisotropy, heightAlpha) {
    const target = new THREE.WebGLArrayRenderTarget(n, n, names.length, { ...sampling, count: 2, anisotropy });
    target.texture.colorSpace = THREE.SRGBColorSpace;
    target.textures[1].wrapR = THREE.ClampToEdgeWrapping; // three.js makes only the first one an array texture with a wrapR
    return { target, names, heightAlpha };
  }

  /** The three textures of one plain library entry: sRGB albedo, normal, ORM. */
  function plainTextures(name) {
    const target = new THREE.WebGLRenderTarget(n, n, { ...sampling, count: 3, anisotropy: aniso });
    target.texture.colorSpace = THREE.SRGBColorSpace;
    for (const t of target.textures) t.name = `ash-${name}`;
    return { target, names: [name], heightAlpha: false };
  }

  function entryOf({ target, names: [name] }) {
    const [map, normalMap, orm] = target.textures;
    return { map, normalMap, roughnessMap: orm, aoMap: orm, metalnessMap: orm, size: X.lib[name].size, neutral: !!X.lib[name].neutral };
  }

  /** Paint every texture that the targets hold, compiling a few generators ahead; the last layer of a target fills its mips. */
  function* paint(painter, targets) {
    const names = [...new Set(targets.flatMap((t) => t.names))];
    const waiting = [];
    let issued = 0;
    yield* painter.ready();
    for (let done = 0; done < names.length; done++) {
      while (issued < names.length && waiting.length < painter.ahead) {
        const name = names[issued++];
        waiting.push(painter.prepare(name, X.lib[name].depth / X.lib[name].size));
      }
      const job = waiting.shift();
      yield* job.ready();
      job.draw();
      for (const t of targets) {
        const layer = t.names.indexOf(job.name);
        if (layer < 0) continue;
        t.stored = (t.stored ?? 0) + 1;
        for (const texture of t.target.textures) texture.generateMipmaps = t.stored === t.names.length;
        painter.store(t.target, layer, t.heightAlpha);
      }
      yield gpu.fence();
      yield (done + 1) / names.length;
    }
  }

  /** Steps that paint everything the game uses at this quality, plus `names` as plain textures (see get). */
  function* load(names = unitTextures(quality)) {
    if (set) return;
    const painter = createPainter(THREE, renderer, gpu, n);
    const ground = arrayPair(X.ground, aniso, true);
    const props = PROPS.textures.size[quality] ? arrayPair(PROPS.textures.layers, Math.min(X.propAnisotropy, aniso), false) : null;
    const plain = names.map(plainTextures);
    const targets = [ground, ...(props ? [props] : []), ...plain];
    try {
      yield* paint(painter, targets);
      const [map, detail] = ground.target.textures;
      let mean = null;
      yield painter.layerMeans(map, X.ground.length).then((m) => { mean = m; });
      const size = (name) => X.lib[name].size;
      set = {
        targets,
        entries: new Map(plain.map((p) => [p.names[0], entryOf(p)])),
        ground: { map, detail, layers: X.ground, size: X.ground.map(size), mean },
        props: props && { albedo: props.target.textures[0], surface: props.target.textures[1], layers: props.names.length,
          scale: props.names.map((name) => 1 / size(name)) },
      };
    } finally {
      painter.dispose();
      if (!set) for (const t of targets) t.target.dispose();
    }
  }

  return {
    names: Object.keys(X.lib),
    load,
    get: (name) => set?.entries.get(name) ?? null,
    ground: () => set?.ground ?? null,
    propArrays: () => set?.props ?? null,
    dispose() {
      for (const t of set?.targets ?? []) t.target.dispose();
      set = null;
    },
  };
}
