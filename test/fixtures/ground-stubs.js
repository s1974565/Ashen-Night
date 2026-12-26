// What the ground builders need of the renderer, without WebGL: for test/scene.test.mjs and test/bench/scene.mjs.

/** Stands in for createMaterials(THREE): blank textures, plain lit materials and a working keep(). */
export function stubMaterials(THREE) {
  const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1), kept = new Map();
  const keep = (name, make) => {
    if (!kept.has(name)) {
      kept.set(name, make());
      kept.get(name).userData.shared = true;
    }
    return kept.get(name);
  };
  const m = { textures: { waterNormal: tex, softDot: tex, tread: tex, beamFade: tex }, keep, kept };
  for (const k of ['rock', 'rubble', 'rust', 'foliage', 'wood', 'metalLight']) m[k] = keep(k, () => new THREE.MeshStandardMaterial());
  return m;
}

/** Fresh shared ground uniforms (wetness, snow colour, sky reflection). */
export function groundEnv(THREE) {
  return { gEnv: { value: new THREE.Vector4() }, gSnowCol: { value: new THREE.Color() }, gSkyRefl: { value: new THREE.Color() } };
}
