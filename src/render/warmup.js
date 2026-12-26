// Warm-up of a scene behind the loading screen: every shader program linked, everything drawn once, so nothing that shows up
// later in a fight (an explosion, a strike, a collapse, a new enemy) has to be linked or uploaded while the player watches.
import * as THREE from 'three';
import { LOADING } from '../config/index.js';
import { part } from '../core/tasks.js';

const LAYER = 1; // objects are drawn a few at a time by putting them, the lights and the camera on this layer
const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };

const isDrawn = (o) => o.isMesh || o.isPoints || o.isLine || o.isSprite;

/** Show everything under root that can ever be drawn, hidden and empty pools too, except lights. Returns the way back. */
function reveal(root) {
  const undo = [];
  const set = (o, key, value) => {
    if (o[key] === value) return;
    undo.push([o, key, o[key]]);
    o[key] = value;
  };
  root.traverse((o) => {
    if (o.isLight) return;
    set(o, 'visible', true);
    set(o, 'frustumCulled', false);
    if (o.isLOD) set(o, 'autoUpdate', false);
    if (o.count === 0) set(o, 'count', 1);
    if (o.geometry?.instanceCount === 0) set(o.geometry, 'instanceCount', 1);
    if (o.geometry?.drawRange.count === 0) set(o.geometry.drawRange, 'count', 3);
  });
  return () => { for (const [o, key, value] of undo.reverse()) o[key] = value; };
}

/** What makes three.js compile another program for the same material. */
function variant(o) {
  const a = o.geometry.attributes;
  return `${o.material.uuid},${!!o.isInstancedMesh},${!!o.instanceColor},${!!a.normal},${!!a.tangent},${!!a.uv1},${a.color?.itemSize}`;
}

const plainDepth = new THREE.MeshDepthMaterial(); // three's own for shadows is private; one with the same settings shares its program

/** An object as three.js draws it into a shadow map: same mesh, depth material set up like WebGLShadowMap does. */
function shadowOf(o) {
  const m = o.material;
  const depth = Object.assign(o.customDepthMaterial ?? plainDepth,
    { side: m.shadowSide ?? SHADOW_SIDE[m.side], alphaMap: m.alphaMap, alphaTest: m.alphaTest, map: m.map });
  return Object.create(o, { material: { value: depth } });
}

/** One object per program, and the rest. */
function sortByProgram(objects) {
  const seen = new Set(), first = [], rest = [];
  for (const o of objects) {
    const key = variant(o);
    (seen.has(key) ? rest : first).push(o);
    seen.add(key);
  }
  return { first, rest };
}

/**
 * Steps (promises among them) that link the programs of the whole scene, shadows included, and draw everything once into
 * `target` (same format as the scene's real target). Lights, fog and environment must be final: they are part of the programs.
 */
export function* warmUp({ renderer, gpu, scene, camera, target }) {
  const restore = reveal(scene), shadows = renderer.shadowMap, layers = camera.layers.mask;
  const drawn = [];
  scene.traverse((o) => {
    if (o.isLight) o.layers.enable(LAYER);
    else if (isDrawn(o)) drawn.push(o);
  });
  const { first, rest } = sortByProgram(drawn), { drawAtOnce, progress } = LOADING;
  const shadowed = sortByProgram(shadows.enabled ? drawn.filter((o) => o.castShadow).map(shadowOf) : []).first;
  const lightsOnly = { traverseVisible: (f) => scene.traverseVisible(f) }; // shadows are drawn without the scene's fog and environment

  function draw(objects) {
    for (const o of objects) o.layers.enable(LAYER);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    for (const o of objects) o.layers.disable(LAYER);
  }

  shadows.autoUpdate = false;
  camera.layers.set(LAYER);
  try {
    for (let i = 0; i < first.length; i += gpu.atOnce) {
      const batch = first.slice(i, i + gpu.atOnce);
      yield* gpu.link(batch, { camera, scene, target })();
      draw(batch);
      yield gpu.fence();
      yield progress.programs * Math.min(1, (i + gpu.atOnce) / first.length);
    }
    // shadows after the first draw: their programs carry the light counts of the last one, and the same draw shows the objects lit
    yield* part(gpu.linkAll(shadowed, { camera, scene: lightsOnly, target }), progress.programs, progress.shadows);
    shadows.needsUpdate = true;
    draw(shadowed);
    yield gpu.fence();
    for (let i = 0; i < rest.length; i += drawAtOnce) {
      draw(rest.slice(i, i + drawAtOnce));
      yield gpu.fence();
      yield progress.shadows + (1 - progress.shadows) * Math.min(1, (i + drawAtOnce) / rest.length);
    }
  } finally {
    camera.layers.mask = layers;
    shadows.autoUpdate = true;
    restore();
  }
}

/**
 * Runs `teardown`, which disposes a finished map's content, but holds its materials back: three.js deletes a program together with
 * its last material, and the next map needs the same programs again. The returned function frees them; call it after that warm-up.
 */
export function holdMaterials(root, teardown) {
  const held = new Set(), watched = [];
  root.traverse((o) => watched.push(...[o.material ?? [], o.customDepthMaterial ?? []].flat()));
  for (const m of watched) m.dispose = () => held.add(m);
  teardown();
  for (const m of watched) delete m.dispose;
  return () => { for (const m of held) m.dispose(); };
}
