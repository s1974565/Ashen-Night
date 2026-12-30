// From the world to the screen, for what the HUD points at.
import * as THREE from 'three';

/** css: the canvas size {w, h} in CSS pixels, kept up to date by its owner. Returns project(x, y, h, out). */
export function createProjection({ camera, heightAt }, css) {
  const at = new THREE.Vector3(), fwd = new THREE.Vector3(), rel = new THREE.Vector3();
  /** Sim point (x, y) at height h above the ground -> CSS pixels on a canvas {w, h}; visible = in front and on screen. */
  return function project(x, y, h = 0, out = {}) {
    at.set(x, heightAt(x, y) + h, y);
    camera.getWorldDirection(fwd);
    const inFront = fwd.dot(rel.subVectors(at, camera.position)) > 0;
    at.project(camera);
    out.x = ((at.x + 1) / 2) * css.w;
    out.y = ((1 - at.y) / 2) * css.h;
    out.w = css.w;
    out.h = css.h;
    out.inFront = inFront;
    out.visible = inFront && Math.abs(at.x) <= 1 && Math.abs(at.y) <= 1;
    return out;
  };
}
