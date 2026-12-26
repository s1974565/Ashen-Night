import { RENDER } from '../../config/index.js';

/**
 * Bakes groups of sky objects over a ground disc into a PMREM environment. One generator (and disc) for the renderer's life, so
 * its programs stay linked. bake(groups, groundHex, groundGain, link): with `link` true nothing is drawn; every program the same
 * bake will use is only issued, by handing three's generator a renderer that compiles where it would render.
 */
export function environmentBaker(THREE, renderer) {
  const E = RENDER.light.env, { radius } = RENDER.sky;
  const scene = new THREE.Scene();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius * 2, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ fog: false }));
  disc.position.y = -E.groundDrop;
  scene.add(disc);
  let issued = null; // while linking: the scenes and full-screen materials already issued
  const draw = (what, camera) => {
    if (!issued) { renderer.render(what, camera); return; }
    const id = what.material || what;
    if (!issued.has(id)) renderer.compile(what, camera);
    issued.add(id);
  };
  const pmrem = new THREE.PMREMGenerator(new Proxy(renderer, { get: (r, key) => (key === 'render' ? draw : r[key]) }));
  return {
    bake(groups, groundHex, groundGain, link) {
      disc.material.color.set(groundHex).multiplyScalar(groundGain);
      scene.add(...groups);
      issued = link ? new Set() : null;
      const target = pmrem.fromScene(scene, E.blur, 1, radius * 2.5, { size: E.size });
      scene.remove(...groups);
      return target;
    },
    dispose() {
      pmrem.dispose();
      disc.geometry.dispose();
      disc.material.dispose();
    },
  };
}
