import type * as Three from 'three';
import type { RenderContext, ResolvedLook, HeightAt, WeatherFlash } from '../types.ts';
import type { World } from '../../sim/types.ts';
import type { GameMap } from '../../sim/terrain.ts';
// The clouds of a night (OPENING.clouds, core/flight/opening.ts), the same ones from the ship, on the way down through them and from the ground: separate heaps of soft puffs (cloudfield.ts, cloudpuffs.ts) over the field as over everything
// else, what an eye sees inside one (cloudveil.ts), and a sheet of them out to the horizon (cloudsheet.ts). How much of the sky they take is the weather's
// (look.heaps); 0 is a clear sky. Also the haze on the land, for eyes high above it (groundmist.ts). A map with an ash cover of its own (map.pall) brings that instead of all this.
import { RENDER } from '../../config/index.ts';
import { clamp, lerp, norm } from '../../core/math.ts';
import { cloudsOver, isClosed } from '../../core/flight/opening.ts';
import { cloudField } from './cloudfield.ts';
import { createCloudPuffs } from './cloudpuffs.ts';
import { createCloudSheet } from './cloudsheet.ts';
import { createCloudVeil } from './cloudveil.ts';
import { createGroundMist } from './groundmist.ts';

export interface CloudAir { fog: Three.Color; lit: Three.Color; dark: Three.Color; keyDir: Three.Vector3 }

const deck = RENDER.sky.deck, OVER = 8.1, UNDER = -6.4; // where the puffs are drawn: from above after the light and smoke of the field, from below right after the sky and what hangs in it

const NONE = { puffs: new Float32Array(0), clouds: [] };

export function createCloudDeck(ctx: RenderContext) {
  const { THREE, env } = ctx, lit = new THREE.Color(), dark = new THREE.Color(), grey = new THREE.Color(), flare = new THREE.Color(RENDER.weather.flash.color);
  const puffs = createCloudPuffs(ctx), sheet = createCloudSheet(ctx), veil = createCloudVeil(ctx), mist = createGroundMist(ctx), group = new THREE.Group(), middle = new THREE.Vector3();
  let drop: World['opening'] = null, heaps = 0, height = 0, closed = false, last = 0, way = [1, 0], gone = 0; // drop: the opening these clouds were set for; height: theirs over the start; closed: they are a cover; last: time of the last frame; way, gone: the unit way of the wind and how far it has carried them
  group.name = 'cloud-deck';
  group.add(mist.mesh, sheet.group, puffs.mesh, ...veil.meshes);

  /** Clouds over a place (x, y) of the map, set for one who falls there looking toward `yaw`. */
  function set(map: GameMap, posX: number, posY: number, ground: number, yaw: number) {
    middle.set(posX, ground + height, posY);
    way = norm(env.look.wind[0], env.look.wind[1]);
    gone = 0;
    puffs.set(heaps ? cloudField(map.seed ?? 1, heaps, env.keyDir, [Math.cos(yaw), Math.sin(yaw)], closed) : NONE, way);
  }

  return {
    group,
    /** Step generator: the clouds of a map, for its look. */
    * build({ map, player }: World, look: ResolvedLook, heightAt: HeightAt) {
      group.visible = !map.pall;
      drop = null;
      height = cloudsOver(map) ?? 0;
      heaps = height && look.heaps;
      closed = isClosed(map);
      if (heaps) yield* puffs.build();
      set(map, player.x, player.y, heightAt(player.x, player.y), player.aim);
    },
    update({ opening, map, player }: World, camera: Three.PerspectiveCamera, time: number, fog: Three.FogExp2, flash: WeatherFlash, heightAt: HeightAt) {
      const dt = clamp(time - last, 0, 1);
      last = time;
      if (!group.visible) return;
      const { key, hemi, fill } = env.lights, eye = camera.position, ground = heightAt(player.x, player.y), { cloudy, wind } = env.look;
      if (opening && drop !== opening) set(map, player.x, player.y, ground, opening.yaw);
      drop = opening ?? drop;
      const over = eye.y - middle.y, up = over + height, dim = lerp(1, deck.closed, cloudy);
      if (!opening) gone += Math.hypot(...wind) * deck.drift * dt; // they stand still as long as one falls toward them
      grey.copy(hemi.color).multiplyScalar(fill.sky * deck.sky);
      dark.copy(fog.color).multiplyScalar(deck.dark).add(grey);
      lit.copy(key.color).multiplyScalar(key.intensity * deck.key).add(dark).add(grey).multiplyScalar(dim);
      dark.multiplyScalar(dim);
      grey.copy(flare).multiplyScalar(flash.sky * deck.flash);
      dark.add(grey);
      lit.add(grey);
      const air = { fog: fog.color, lit, dark, keyDir: env.keyDir };
      mist.update(eye, up, ground, time, air, map);
      puffs.mesh.renderOrder = over > -deck.puffs.horizon.under[1] ? OVER : UNDER; // the land and its haze may cut them once none reaches down to the horizon any more
      sheet.layer(over <= 0); // far off they lie behind the capital, whose roofs they are higher than
      sheet.update(middle, eye, heaps, way, gone, air);
      const { berth, drawn } = env.ship, thick = puffs.update(
        middle, eye, over, gone, berth.over ? drawn.value.y : 1, air
      ); // the ship that lets go of the player hangs over them, however near it is drawn (ship.ts)
      veil.update(thick, up, eye, air);
    },
    dispose() { for (const part of [puffs, sheet, veil, mist]) part.dispose(); },
  };
}
