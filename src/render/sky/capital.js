// The land as eyes high over it see it, on every map, and the capital on the horizon of the story's nights: where it stands for a map (config/capital.js), its light and its power.
import { BIOME_DEFS, RENDER, SURFACE_ID } from '../../config/index.js';
import { approach, smoothstep } from '../../core/math.js';
import { plainOf } from '../../core/plateau.js';
import { colorDial, dial } from '../dawn.js';
import { aloftGain, resolveLook, surfacePalette } from '../look.js';
import { courseOf, lowOf } from '../terrain/downriver.js';
import { HAZE } from './haze.js';
import { capitalMesh, landMesh } from './capital/mesh.js';
import { capitalMaterial } from './capital/material.js';

const UNITS = 10, KM = 1000 * UNITS; // units in a metre, in a kilometre
const C = RENDER.sky.capital;
const LAND = -1; // instead of a density: no city, only the land
const BEHIND = -0.5; // cosine: turned away farther than this, none of it can be in the picture

/** build(map, density) per map, tint(look) per look, update(camera, time, dark) per frame. The mesh is made once and stays; a map only moves it. */
export function createCapital(ctx, fogColor) {
  const { THREE } = ctx, group = new THREE.Group(), material = capitalMaterial(THREE, fogColor), u = material.uniforms;
  const gray = new THREE.Color(), look = new THREE.Vector3(), toward = new THREE.Vector3(), middle = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  let mesh = null, madeFor = 0, last = 0, fresh = true, land = null; // land: the look of the map
  group.name = 'capital';
  group.renderOrder = -10; // among the sky's groups: before the land, which covers its foot
  group.scale.setScalar(UNITS * C.unit);

  function drop() {
    if (mesh) group.remove(mesh);
    mesh?.geometry.dispose();
    mesh = null;
  }

  return {
    group,
    dials: [dial(u.keyDir.value, 'x y z', 'swap'), colorDial(u.keyCol.value, 'dip'), colorDial(u.skyCol.value)],
    /** Step generator: puts it where map.capital says; without one there is only the land around the field. */
    * build(map, density) {
      const view = map.capital;
      fresh = true;
      if (madeFor !== (view ? density : LAND)) {
        drop();
        mesh = view ? yield* capitalMesh(THREE, material, density) : landMesh(THREE, material);
        mesh.renderOrder = -7.9; // in front of the ridges, which are low there
        group.add(mesh);
        madeFor = view ? density : LAND;
      }
      u.city.value = view ? 1 : 0;
      u.away.value = (view?.km ?? 0) * KM;
      u.quarry.value = RENDER.places[map.place]?.quarry ? 1 : 0;
      u.arena.value.set(map.arena.w, map.arena.h);
      u.flows.value = map.outflow ? 1 : 0;
      u.ranges.value = map.outflow ? 1 : view || map.pall || map.plateau ? 0 : C.land.ranges.of[resolveLook(map).B.relief.style] ?? 0;
      u.low.value = (plainOf(map.plateau) + lowOf(map)) / UNITS;
      const { az, turn } = view ?? { az: 0, turn: 0 };
      toward.set(Math.cos(az), 0, Math.sin(az));
      group.rotation.y = turn;
      u.turn.value.set(Math.cos(turn), Math.sin(turn));
      middle.set(map.arena.w / 2, 0, map.arena.h / 2);
      group.position.copy(middle).addScaledVector(toward, u.away.value);
      const course = map.outflow ? courseOf(map) : [];
      u.river.value.forEach((p, i) => { const [x, y, half] = course[Math.min(i, course.length - 1)] ?? [0, 0, 0]; p.set((x - group.position.x) / UNITS, (y - group.position.z) / UNITS, half / UNITS); });
    },
    tint(look) {
      land = look;
      u.keyDir.value.set(...look.key.dir).applyAxisAngle(UP, -group.rotation.y); // as its faces are: in its plan
      u.keyCol.value.set(look.key.color).multiplyScalar(look.key.intensity * C.keyGain);
      const ground = BIOME_DEFS[look.biome].surface, pal = surfacePalette(look), [first, other] = [ground.base, ground.patches[0][0]].map((name) => pal[SURFACE_ID[name]]), dull = (c) => c.lerp(gray.setScalar((c.r + c.g + c.b) / 3), C.land.dull);
      dull(u.landA.value.set(first.a).lerp(gray.set(first.b), 0.5));
      u.landA.value.multiplyScalar(1 - C.land.pale * u.landA.value.g); // snow lies in the shade of its own drifts
      dull(u.landB.value.set(other.a)).lerp(u.landA.value, 0.4);
      u.farmed.value = ground.base === 'grass' ? 1 : 0;
      u.woodCol.value.copy(u.landA.value).multiplyScalar(C.land.wood);
      u.skyCol.value.set(look.T.hemi.sky).multiplyScalar(look.T.hemi.intensity * C.skyGain);
    },
    /** dark: whether its eastern half is without power; shows: share of it that comes through the ash (sky/ashpall.js). */
    update(camera, time, dark, shows) {
      const aloft = HAZE.hzH.value.w = smoothstep(...C.land.from, camera.position.y / UNITS) * shows; // land that the ash hides replaces no ground
      u.bright.value = aloftGain(camera.position.y - u.low.value * UNITS, land ?? undefined);
      if (mesh) mesh.visible = shows > 0.004 && (aloft > 0 || u.city.value > 0 && camera.getWorldDirection(look).dot(toward) > BEHIND);
      const goal = dark ? 1 : 0;
      u.dark.value = fresh ? goal : u.dark.value + (goal - u.dark.value) * approach(C.blackout, Math.max(0, time - last));
      last = time;
      fresh = false;
      u.time.value = time;
      u.shows.value = shows;
    },
    dispose() {
      drop();
      material.dispose();
    },
  };
}
