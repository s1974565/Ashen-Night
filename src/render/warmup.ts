// Warm-up of a scene behind the loading screen: every shader program linked, everything drawn once, so nothing that shows up
// later in a fight (an explosion, a strike, a collapse, a new enemy) has to be linked or uploaded while the player watches.
import type { Gpu } from './types.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { LOADING } from '../config/index.ts';
import { part } from '../core/tasks.ts';

interface WarmupOptions {
  renderer: Three.WebGLRenderer;
  gpu: Gpu;
  scene: Three.Scene;
  camera: Three.Camera;
  target: Three.WebGLRenderTarget;
}
interface Drawable extends Three.Object3D {
  geometry: Three.BufferGeometry & { instanceCount?: number };
  material: Three.Material & { map?: Three.Texture | null; alphaMap?: Three.Texture | null };
  isInstancedMesh?: boolean;
  instanceColor?: Three.InstancedBufferAttribute | null;
}

const LAYER = 1; // objects are drawn a few at a time by putting them, the lights and the camera on this layer
const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };

const isDrawn = (object: Three.Object3D): object is Drawable => 'isMesh' in object || 'isPoints' in object || 'isLine' in object || 'isSprite' in object;

/** Show everything under root that can ever be drawn, hidden and empty pools too, except lights. Returns the way back. */
function reveal(root: Three.Object3D) {
  const undo: (() => void)[] = [];
  const set = <Target, Key extends keyof Target>(target: Target, key: Key, value: Target[Key]) => {
    if (target[key] === value) return;
    const previous = target[key];
    undo.push(() => { target[key] = previous; });
    target[key] = value;
  };
  root.traverse((object) => {
    if ('isLight' in object) return;
    set(object, 'visible', true);
    set(object, 'frustumCulled', false);
    if (object instanceof THREE.LOD) set(object, 'autoUpdate', false);
    if (!isDrawn(object)) return;
    if (object.count === 0) set(object, 'count', 1);
    if (object.geometry?.instanceCount === 0) set(object.geometry, 'instanceCount', 1);
    if (object.geometry?.drawRange.count === 0) set(object.geometry.drawRange, 'count', 3);
  });
  return () => { for (const restore of undo.reverse()) restore(); };
}

/** What makes three.js compile another program for the same material. */
function variant(object: Drawable) {
  const attributes = object.geometry.attributes;
  return `${object.material.uuid},${!!object.isInstancedMesh},${!!object.instanceColor},${!!attributes.normal},${!!attributes.tangent},${!!attributes.uv1},${attributes.color?.itemSize}`;
}

const plainDepth = new THREE.MeshDepthMaterial(); // three's own for shadows is private; one with the same settings shares its program

/** An object as three.js draws it into a shadow map: same mesh, depth material set up like WebGLShadowMap does. */
function shadowOf(object: Drawable): Drawable {
  const material = object.material;
  const depth = Object.assign(object.customDepthMaterial ?? plainDepth,
    { side: material.shadowSide ?? SHADOW_SIDE[material.side], alphaMap: material.alphaMap, alphaTest: material.alphaTest, map: material.map });
  return Object.create(object, { material: { value: depth } });
}

/** One object per program, and the rest. */
function sortByProgram(objects: Drawable[]) {
  const seen = new Set<string>(), first: Drawable[] = [], rest: Drawable[] = [];
  for (const object of objects) {
    const key = variant(object);
    (seen.has(key) ? rest : first).push(object);
    seen.add(key);
  }
  return { first, rest };
}

/**
 * Steps (promises among them) that link the programs of the whole scene, shadows included, and draw everything once into
 * `target` (same format as the scene's real target). Lights, fog and environment must be final: they are part of the programs.
 */
export function* warmUp({ renderer, gpu, scene, camera, target }: WarmupOptions) {
  const restore = reveal(scene), shadows = renderer.shadowMap, layers = camera.layers.mask;
  const drawn: Drawable[] = [];
  scene.traverse((object) => {
    if ('isLight' in object) object.layers.enable(LAYER);
    else if (isDrawn(object)) drawn.push(object);
  });
  const { first, rest } = sortByProgram(drawn), { drawAtOnce, progress } = LOADING;

  const previousTarget = renderer.getRenderTarget(), autoUpdate = shadows.autoUpdate;
  function draw(objects: Three.Object3D[]) {
    for (const object of objects) object.layers.enable(LAYER);
    renderer.setRenderTarget(target);
    try {
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(previousTarget);
      for (const object of objects) object.layers.disable(LAYER);
    }
  }

  shadows.autoUpdate = false;
  camera.layers.set(LAYER);
  try {
    for (let index = 0; index < first.length; index += gpu.atOnce) {
      const batch = first.slice(index, index + gpu.atOnce);
      yield* gpu.link(batch, { camera, scene, target })();
      draw(batch);
      yield gpu.fence();
      yield progress.programs * Math.min(1, (index + gpu.atOnce) / first.length);
    }
    // shadows after the first draw: their programs carry the light counts of the last one, and the same draw shows the objects lit
    if (shadows.enabled) {
      const shadowed = sortByProgram(drawn.filter((object) => object.castShadow).map(shadowOf)).first;
      const lightsOnly = new THREE.Scene(); // shadows use the same lights without the scene's fog and environment
      lightsOnly.traverseVisible = (visit) => scene.traverseVisible(visit);
      yield* part(gpu.linkAll(shadowed, { camera, scene: lightsOnly, target }), progress.programs, progress.shadows);
      shadows.needsUpdate = true;
      draw(shadowed);
      yield gpu.fence();
    }
    for (let index = 0; index < rest.length; index += drawAtOnce) {
      draw(rest.slice(index, index + drawAtOnce));
      yield gpu.fence();
      yield progress.shadows + (1 - progress.shadows) * Math.min(1, (index + drawAtOnce) / rest.length);
    }
  } finally {
    camera.layers.mask = layers;
    shadows.autoUpdate = autoUpdate;
    restore();
  }
}

/**
 * Runs `teardown`, which disposes a finished map's content, but holds its materials back: three.js deletes a program together with
 * its last material, and the next map needs the same programs again. The returned function frees them; call it after that warm-up.
 */
export function holdMaterials(root: Three.Object3D, teardown: () => void) {
  const held = new Set<THREE.Material>(), watched = new Set<THREE.Material>();
  root.traverse((object) => {
    if ('material' in object) {
      if (Array.isArray(object.material)) for (const material of object.material) watched.add(material);
      else if (object.material instanceof THREE.Material) watched.add(object.material);
    }
    if (object.customDepthMaterial) watched.add(object.customDepthMaterial);
  });
  const release = () => {
    for (const material of held) material.dispose();
    held.clear();
  };
  const overrides = new Map<THREE.Material, PropertyDescriptor>();
  let finished = false;
  try {
    for (const material of watched) {
      const original = Object.getOwnPropertyDescriptor(material, 'dispose');
      if (original) overrides.set(material, original);
      material.dispose = () => { held.add(material); };
    }
    teardown();
    finished = true;
  } finally {
    for (const material of watched) {
      const original = overrides.get(material);
      if (original) Object.defineProperty(material, 'dispose', original);
      else Reflect.deleteProperty(material, 'dispose');
    }
    if (!finished) release();
  }
  return release;
}
