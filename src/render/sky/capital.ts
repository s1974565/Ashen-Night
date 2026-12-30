import type * as Three from 'three';
import type { RenderContext, ResolvedLook } from '../types.ts';
import type { GameMap } from '../../sim/terrain.ts';
// The land as eyes high over it see it, on every map, and the capital on the horizon of the story's nights: where it stands for a map (config/world/capital.ts), its light and its power.
import { BIOME_DEFS, RENDER, SURFACE_ID } from '../../config/index.ts';
import { approach, smoothstep } from '../../core/math.ts';
import { plainOf } from '../../core/world/plateau.ts';
import { colorDial, dial } from '../dawn.ts';
import { aloftGain, resolveLook, surfacePalette } from '../look.ts';
import { courseOf, lowOf } from '../terrain/downriver.ts';
import { HAZE } from './haze.ts';
import { capitalMesh, landMesh } from './capital/mesh.ts';
import { capitalMaterial } from './capital/material.ts';

const UNITS = 10, KM = 1000 * UNITS; // units in a metre, in a kilometre
const capital = RENDER.sky.capital;
const LAND = -1; // instead of a density: no city, only the land
const BEHIND = -0.5; // cosine: turned away farther than this, none of it can be in the picture

/** build(map, density) per map, tint(look) per look, update(camera, time, dark) per frame. The mesh is made once and stays; a map only moves it. */
export function createCapital(ctx: RenderContext, fogColor: Three.IUniform<Three.Color>) {
  const { THREE } = ctx, group = new THREE.Group(), material = capitalMaterial(THREE, fogColor), world = material.uniforms;
  const gray = new THREE.Color(), look = new THREE.Vector3(), toward = new THREE.Vector3(), middle = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  let mesh: Three.Mesh | null = null, madeFor = 0, last = 0, fresh = true, land: ResolvedLook | null = null; // land: the look of the map
  group.name = 'capital';
  group.renderOrder = -10; // among the sky's groups: before the land, which covers its foot
  group.scale.setScalar(UNITS * capital.unit);

  function drop() {
    if (mesh) group.remove(mesh);
    mesh?.geometry.dispose();
    mesh = null;
  }

  return {
    group,
    dials: [dial(world.keyDir.value, 'x y z', 'swap'), colorDial(world.keyCol.value, 'dip'), colorDial(world.skyCol.value)],
    /** Step generator: puts it where map.capital says; without one there is only the land around the field. */
    * build(map: GameMap, density: number) {
      const view = map.capital;
      fresh = true;
      if (madeFor !== (view ? density : LAND)) {
        drop();
        mesh = view ? yield* capitalMesh(THREE, material, density) : landMesh(THREE, material);
        mesh.renderOrder = -7.9; // in front of the ridges, which are low there
        group.add(mesh);
        madeFor = view ? density : LAND;
      }
      world.city.value = view ? 1 : 0;
      world.away.value = (view?.km ?? 0) * KM;
      world.quarry.value = (RENDER.places[map.place as keyof typeof RENDER.places] as { quarry?: boolean } | undefined)?.quarry ? 1 : 0;
      world.arena.value.set(map.arena.w, map.arena.h);
      world.flows.value = map.outflow ? 1 : 0;
      world.ranges.value = map.outflow ? 1 : view || map.pall || map.plateau ? 0 : capital.land.ranges.of[resolveLook(map).B.relief.style as keyof typeof capital.land.ranges.of] ?? 0;
      world.low.value = (plainOf(map.plateau) + lowOf(map)) / UNITS;
      const { az, turn } = view ?? { az: 0, turn: 0 };
      toward.set(Math.cos(az), 0, Math.sin(az));
      group.rotation.y = turn;
      world.turn.value.set(Math.cos(turn), Math.sin(turn));
      middle.set(map.arena.w / 2, 0, map.arena.h / 2);
      group.position.copy(middle).addScaledVector(toward, world.away.value);
      const course = map.outflow ? courseOf(map) : [];
      world.river.value.forEach((point: Three.Vector3, index: number) => { const [posX, posY, half] = course[Math.min(index, course.length - 1)] ?? [0, 0, 0]; point.set(
        (posX - group.position.x) / UNITS, (posY - group.position.z) / UNITS, half / UNITS
      ); });
    },
    tint(look: ResolvedLook) {
      land = look;
      world.keyDir.value.set(...look.key.dir).applyAxisAngle(UP, -group.rotation.y); // as its faces are: in its plan
      world.keyCol.value.set(look.key.color).multiplyScalar(look.key.intensity * capital.keyGain);
      const ground = BIOME_DEFS[look.biome as keyof typeof BIOME_DEFS].surface, pal = surfacePalette(look), [first, other] = [ground.base, ground.patches[0][0]].map((name) => pal[SURFACE_ID[name]]), dull = (color: Three.Color) => color.lerp(gray.setScalar((color.r + color.g + color.b) / 3), capital.land.dull);
      dull(world.landA.value.set(first.a).lerp(gray.set(first.b), 0.5));
      world.landA.value.multiplyScalar(1 - capital.land.pale * world.landA.value.g); // snow lies in the shade of its own drifts
      dull(world.landB.value.set(other.a)).lerp(world.landA.value, 0.4);
      world.farmed.value = ground.base === 'grass' ? 1 : 0;
      world.woodCol.value.copy(world.landA.value).multiplyScalar(capital.land.wood);
      world.skyCol.value.set(look.T.hemi.sky).multiplyScalar(look.T.hemi.intensity * capital.skyGain);
    },
    /** dark: whether its eastern half is without power; shows: share of it that comes through the ash (sky/ashpall.ts). */
    update(camera: Three.PerspectiveCamera, time: number, dark: boolean, shows: number) {
      const aloft = HAZE.hzH.value.w = smoothstep(...capital.land.from, camera.position.y / UNITS) * shows; // land that the ash hides replaces no ground
      world.bright.value = aloftGain(camera.position.y - world.low.value * UNITS, land ?? undefined);
      if (mesh) mesh.visible = shows > 0.004 && (aloft > 0 || world.city.value > 0 && camera.getWorldDirection(look).dot(toward) > BEHIND);
      const goal = dark ? 1 : 0;
      world.dark.value = fresh ? goal : world.dark.value + (goal - world.dark.value) * approach(capital.blackout, Math.max(0, time - last));
      last = time;
      fresh = false;
      world.time.value = time;
      world.shows.value = shows;
    },
    dispose() {
      drop();
      material.dispose();
    },
  };
}
