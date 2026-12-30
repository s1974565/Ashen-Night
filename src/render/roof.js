// The vault the swarm has grown over the pit (BREACH.roof, sim/roof.js): a crust of rock and flesh metres thick, closed from rim to rim like a cave, with veins of light in it
// and gloom under it. A panel of it hangs on every gate. When that opens, or a giant breaks through, the ground under it is marked (roof/warning.js), the panel dies from there on: the light goes out of it and slab by slab it comes
// down, lies there and sinks away. All of a panel is one mesh whose pieces the vertex shader drops, so that its fall costs nothing but the drawing.
import * as THREE from 'three';
import { RENDER } from '../config/index.js';
import { clamp } from '../core/math.js';
import { createRng } from '../core/rng.js';
import { roofPanels, roofSections } from '../core/roof.js';
import { buildGloom } from './roof/gloom.js';
import { createSkin, panelMaterials } from './roof/material.js';
import { createFallWarning } from './roof/warning.js';
import { sectionGeometries } from './roof/vault.js';

const R = RENDER.roof, F = R.fall;

/** Step generator: the roof of a breakthrough's pit -> {group, update(world, dt, time), handleEvent(ev), dispose}, or null where there is none. */
export function* buildRoof(ctx, world) {
  if (world.roof === null) return null;
  const group = new THREE.Group(), rng = createRng((world.map.seed ?? 1) + 77), quality = R.quality[ctx.quality.name] ?? R.quality.medium, skin = createSkin(), panels = [], pillars = world.map.obstacles.filter((o) => o.kind === 'pillar');
  group.name = 'roof';
  for (const [line, span] of roofSections.entries()) {
    const geometries = yield* sectionGeometries(line, span, ctx.heightAt, pillars, rng, quality);
    for (const [k, panel] of roofPanels.filter((p) => p.line === line).entries()) {
      const own = { uFall: { value: -1 }, uFrom: { value: new THREE.Vector2(world.arena.w / 2, span.from) } }, shade = { value: 1 }, { body, depth } = panelMaterials(skin, own);
      const shell = new THREE.Mesh(geometries[k], body), gloom = buildGloom(panel, ctx.heightAt, shade);
      shell.customDepthMaterial = depth;
      shell.castShadow = true;
      shell.geometry.computeBoundingSphere();
      for (const m of [shell, gloom]) { m.matrixAutoUpdate = false; group.add(m); }
      panels.push({ own, shade, shell, gloom, t: -1 });
    }
    yield;
  }
  for (const [i, s] of panels.entries()) {
    s.warning = createFallWarning(i, ctx.heightAt);
    group.add(s.warning.mesh);
    yield;
  }
  let met = false;
  return {
    group,
    handleEvent(ev) {
      if (ev.type === 'roofFall') panels[ev.panel].own.uFrom.value.set(ev.x, ev.y);
      if (ev.type === 'roofHit') skin.hit(ev.x, ev.y, ev.r);
    },
    update({ roof, falls }, dt, now) {
      skin.uniforms.uTime.value = now;
      panels.forEach((s, i) => {
        if (!roof?.up[i]) s.t = met ? Math.max(0, s.t) + dt : F.over; // what fell before it was first seen is gone
        s.own.uFall.value = s.t < 0 ? -1 : Math.max(0, s.t - F.after);
        s.shade.value = s.t < 0 ? 1 : clamp(1 - (s.t - F.after) / F.light, 0, 1);
        s.shell.visible = s.t < F.over;
        s.gloom.visible = s.shade.value > 0;
        s.warning.update(falls.find((f) => f.panel === i), now);
      });
      met = true;
    },
    dispose() {
      for (const { shell, gloom, warning } of panels) {
        warning.dispose();
        for (const m of [shell, gloom]) { m.geometry.dispose(); m.material.dispose(); }
        shell.customDepthMaterial.dispose();
      }
    },
  };
}
