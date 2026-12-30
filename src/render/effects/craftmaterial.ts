// The paint and the lights of what flies (fleetplanes.ts, jets.ts).
import * as THREE from 'three';

/** { body, glow } materials; self: share of its paint that shows without any light on it, so that it is not a black shape in the night. */
export function craftMaterials({ roughness, metalness, self }: { roughness: number; metalness: number; self: number }) {
  const body = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness, metalness });
  body.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * ${self.toFixed(3)};`);
  };
  body.customProgramCacheKey = () => `craft${self}`;
  return { body, glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) };
}
