// The vault the swarm has grown over the pit (BREACH.roof, sim/roof.ts): a crust of rock and flesh metres thick, closed from rim to rim like a cave, with veins of light in it
// and gloom under it. A panel of it hangs on every gate. When that opens, or a giant breaks through, the ground under it is marked (roof/warning.ts), the panel dies from there on: the light goes out of it and slab by slab it comes
// down, lies there and sinks away. All of a panel is one mesh whose pieces the vertex shader drops, so that its fall costs nothing but the drawing.
import type { World, GameEvent } from '../sim/types.ts';
import type { RenderContext } from './types.ts';
import * as THREE from 'three';
import { RENDER } from '../config/index.ts';
import { clamp } from '../core/math.ts';
import { createRng } from '../core/rng.ts';
import { roofPanels, roofSections } from '../core/world/roof.ts';
import { buildGloom } from './roof/gloom.ts';
import { createSkin, panelMaterials } from './roof/material.ts';
import { createFallWarning } from './roof/warning.ts';
import { sectionGeometries } from './roof/vault.ts';

const roofLook = RENDER.roof, fallLook = roofLook.fall;

/** Step generator: the roof of a breakthrough's pit -> {group, update(world, dt, time), handleEvent(ev), dispose}, or null where there is none. */
export function* buildRoof(ctx: RenderContext, world: World) {
  if (world.roof === null) return null;
  const group = new THREE.Group(), rng = createRng((world.map.seed ?? 1) + 77), quality = roofLook.quality[ctx.quality.name] ?? roofLook.quality.medium, skin = createSkin(), panels: {
    own: { uFall: { value: number }; uFrom: { value: THREE.Vector2 } }; shade: { value: number };
    shell: THREE.Mesh<THREE.BufferGeometry, THREE.Material>; gloom: ReturnType<typeof buildGloom>;
    warning: ReturnType<typeof createFallWarning>; t: number
  }[] = [], pillars = world.map.obstacles.filter((obstacle) => obstacle.kind === 'pillar');
  group.name = 'roof';
  for (const [line, span] of roofSections.entries()) {
    const geometries = yield* sectionGeometries(line, span, ctx.heightAt, pillars, rng, quality);
    for (const [gain, panel] of roofPanels.filter((point) => point.line === line).entries()) {
      const own = { uFall: { value: -1 }, uFrom: { value: new THREE.Vector2(world.arena.w / 2, span.from) } }, shade = { value: 1 }, { body, depth } = panelMaterials(skin, own);
      const shell = new THREE.Mesh(geometries[gain], body), gloom = buildGloom(panel, ctx.heightAt, shade);
      shell.customDepthMaterial = depth;
      shell.castShadow = true;
      shell.geometry.computeBoundingSphere();
      for (const material of [shell, gloom]) { material.matrixAutoUpdate = false; group.add(material); }
      panels.push({ own, shade, shell, gloom, warning: null!, t: -1 });
    }
    yield;
  }
  for (const [index, scale] of panels.entries()) {
    scale.warning = createFallWarning(index, ctx.heightAt);
    group.add(scale.warning.mesh);
    yield;
  }
  let met = false;
  return {
    group,
    handleEvent(ev: GameEvent) {
      if (ev.type === 'roofFall') panels[ev.panel].own.uFrom.value.set(ev.x, ev.y);
      if (ev.type === 'roofHit') skin.hit(ev.x, ev.y, ev.r);
    },
    update({ roof, falls }: World, dt: number, now: number) {
      skin.uniforms.uTime.value = now;
      panels.forEach((panel, index) => {
        if (!roof?.up[index]) panel.t = met ? Math.max(0, panel.t) + dt : fallLook.over; // what fell before it was first seen is gone
        panel.own.uFall.value = panel.t < 0 ? -1 : Math.max(0, panel.t - fallLook.after);
        panel.shade.value = panel.t < 0 ? 1 : clamp(1 - (panel.t - fallLook.after) / fallLook.light, 0, 1);
        panel.shell.visible = panel.t < fallLook.over;
        panel.gloom.visible = panel.shade.value > 0;
        panel.warning.update(falls.find((fall) => fall.panel === index), now);
      });
      met = true;
    },
    dispose() {
      for (const { shell, gloom, warning } of panels) {
        warning.dispose();
        for (const mesh of [shell, gloom]) { mesh.geometry.dispose(); mesh.material.dispose(); }
        shell.customDepthMaterial!.dispose();
      }
    },
  };
}
