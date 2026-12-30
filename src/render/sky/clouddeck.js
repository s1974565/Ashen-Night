// The clouds of a night (OPENING.clouds, core/opening.js), the same ones from the ship, on the way down through them and from the ground: separate heaps of soft puffs (cloudfield.js, cloudpuffs.js) over the field as over everything
// else, what an eye sees inside one (cloudveil.js), and a sheet of them out to the horizon (cloudsheet.js). How much of the sky they take is the weather's
// (look.heaps); 0 is a clear sky. Also the haze on the land, for eyes high above it (groundmist.js). A map with an ash cover of its own (map.pall) brings that instead of all this.
import { RENDER } from '../../config/index.js';
import { clamp, lerp, norm } from '../../core/math.js';
import { cloudsOver, isClosed } from '../../core/opening.js';
import { cloudField } from './cloudfield.js';
import { createCloudPuffs } from './cloudpuffs.js';
import { createCloudSheet } from './cloudsheet.js';
import { createCloudVeil } from './cloudveil.js';
import { createGroundMist } from './groundmist.js';

const L = RENDER.sky.deck, OVER = 8.1, UNDER = -6.4; // where the puffs are drawn: from above after the light and smoke of the field, from below right after the sky and what hangs in it

const NONE = { puffs: new Float32Array(0), clouds: [] };

export function createCloudDeck(ctx) {
  const { THREE, env } = ctx, lit = new THREE.Color(), dark = new THREE.Color(), grey = new THREE.Color(), flare = new THREE.Color(RENDER.weather.flash.color);
  const puffs = createCloudPuffs(ctx), sheet = createCloudSheet(ctx), veil = createCloudVeil(ctx), mist = createGroundMist(ctx), group = new THREE.Group(), middle = new THREE.Vector3();
  let drop = null, heaps = 0, height = 0, closed = false, last = 0, way = [1, 0], gone = 0; // drop: the opening these clouds were set for; height: theirs over the start; closed: they are a cover; last: time of the last frame; way, gone: the unit way of the wind and how far it has carried them
  group.name = 'cloud-deck';
  group.add(mist.mesh, sheet.group, puffs.mesh, ...veil.meshes);

  /** Clouds over a place (x, y) of the map, set for one who falls there looking toward `yaw`. */
  function set(map, x, y, ground, yaw) {
    middle.set(x, ground + height, y);
    way = norm(...env.look.wind);
    gone = 0;
    puffs.set(heaps ? cloudField(map.seed ?? 1, heaps, env.keyDir, [Math.cos(yaw), Math.sin(yaw)], closed) : NONE, way);
  }

  return {
    group,
    /** Step generator: the clouds of a map, for its look. */
    * build({ map, player: p }, look, heightAt) {
      group.visible = !map.pall;
      drop = null;
      height = cloudsOver(map) ?? 0;
      heaps = height && look.heaps;
      closed = isClosed(map);
      if (heaps) yield* puffs.build();
      set(map, p.x, p.y, heightAt(p.x, p.y), p.aim);
    },
    update({ opening, map, player: p }, camera, time, fog, flash, heightAt) {
      const dt = clamp(time - last, 0, 1);
      last = time;
      if (!group.visible) return;
      const { key, hemi, fill } = env.lights, eye = camera.position, ground = heightAt(p.x, p.y), { cloudy, wind } = env.look;
      if (opening && drop !== opening) set(map, p.x, p.y, ground, opening.yaw);
      drop = opening ?? drop;
      const over = eye.y - middle.y, up = over + height, dim = lerp(1, L.closed, cloudy);
      if (!opening) gone += Math.hypot(...wind) * L.drift * dt; // they stand still as long as one falls toward them
      grey.copy(hemi.color).multiplyScalar(fill.sky * L.sky);
      dark.copy(fog.color).multiplyScalar(L.dark).add(grey);
      lit.copy(key.color).multiplyScalar(key.intensity * L.key).add(dark).add(grey).multiplyScalar(dim);
      dark.multiplyScalar(dim);
      grey.copy(flare).multiplyScalar(flash.sky * L.flash);
      dark.add(grey);
      lit.add(grey);
      const air = { fog: fog.color, lit, dark, keyDir: env.keyDir };
      mist.update(eye, up, ground, time, air, map);
      puffs.mesh.renderOrder = over > -L.puffs.horizon.under[1] ? OVER : UNDER; // the land and its haze may cut them once none reaches down to the horizon any more
      sheet.layer(over <= 0); // far off they lie behind the capital, whose roofs they are higher than
      sheet.update(middle, eye, heaps, way, gone, air);
      const { berth, drawn } = env.ship, thick = puffs.update(middle, eye, over, gone, berth.over ? drawn.value.y : 1, air); // the ship that lets go of the player hangs over them, however near it is drawn (ship.js)
      veil.update(thick, up, eye, air);
    },
    dispose() { for (const part of [puffs, sheet, veil, mist]) part.dispose(); },
  };
}
