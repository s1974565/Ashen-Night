// Scene lights that exist on every map: the key light with its shadow, sky fill, ambient, the camera floodlight and the
// flash. Their number never changes: it is part of every lit shader program, so adding one would relink them all.
import * as swatch from '../theme/materials.ts';
import type { World, Player } from '../sim/types.ts';
import type { RenderContext, RenderEnv, RenderQuality, ResolvedLook, WeatherFlash } from './types.ts';
import type { CameraRig } from './camera.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { ARK, RENDER } from '../config/index.ts';
import { aloftGain } from './look.ts';
import { colorDial, dial } from './dawn.ts';

type Lamp = typeof lightLook.flood.mech;

const lightLook = RENDER.light, FL = RENDER.weather.flash, BM = RENDER.weather.beam, CAST = ARK.way.cast;

/** Key light (sun or moon; its shadow camera follows the player, snapped to texels), fill lights, floodlight and flash. */
export function createLights(scene: Three.Scene, camera: Three.PerspectiveCamera) {
  const keyDir = new THREE.Vector3(...lightLook.moon.dir).normalize();
  const key = new THREE.DirectionalLight(swatch.white, 1);
  key.shadow.bias = lightLook.shadowBias;
  key.shadow.normalBias = lightLook.shadowNormalBias;
  scene.add(key, key.target);
  const hemi = new THREE.HemisphereLight(swatch.white, swatch.white, 1);
  const ambient = new THREE.AmbientLight(swatch.white, 1);
  const flashLight = new THREE.DirectionalLight(RENDER.weather.flash.color, 0);
  scene.add(hemi, ambient, flashLight, flashLight.target);
  const flood = new THREE.SpotLight(lightLook.flood.color, 0);
  camera.add(flood, flood.target);
  const basis = new THREE.Matrix4(), inverse = new THREE.Matrix4(); // light space, for texel snapping
  const origin = new THREE.Vector3(), vertical = new THREE.Vector3(0, 1, 0);
  const base = { color: new THREE.Color(), intensity: 1 };
  const toward = keyDir.clone(), other = new THREE.Vector3(), glow = new THREE.Color(CAST.color);
  const center = new THREE.Vector3(), up = new THREE.Vector3();
  const fill = { sky: 1 }; // the hemisphere light's intensity before a flash brightens it
  let texel = 1, extent = 1;
  let lamp: Lamp | null = null; // the floodlight's current settings (one of L.flood)
  const target = new THREE.Vector3();
  const beam = { pos: new THREE.Vector3(), dir: new THREE.Vector3(0, -1, 0), cos: 1, range: 0, color: new THREE.Color() };

  /** Give the floodlight the lamp of the player's mode. */
  function setLamp(fixture: Lamp) {
    if (fixture === lamp) return;
    lamp = fixture;
    const { offset, ...light } = fixture, { aim } = lightLook.flood;
    Object.assign(flood, light);
    flood.position.fromArray(offset);
    flood.target.position.set(offset[0] * aim.side, offset[1] - aim.drop, -aim.ahead);
    beam.cos = Math.cos(fixture.angle);
    beam.range = fixture.distance * BM.range;
    beam.color.set(lightLook.flood.color).multiplyScalar(fixture.intensity * BM.gain);
  }

  /** The shadow camera's axes follow the key light. */
  function turn() {
    if (!key.castShadow) return;
    basis.lookAt(toward, origin, vertical);
    inverse.copy(basis).invert();
  }

  /** The ark outshines the moon for a moment as it jumps in, and with every shot: its light throws the shadows then. That of the jump comes in behind its lamp (core/flight/ark.ts arkLook). */
  function outshine(ark: RenderEnv['ark'], player: Player) {
    const lamp = ark?.lamp && ark.charge !== undefined ? (ark.cast ?? 0) * (1 - ark.charge) : 0;
    const shot = ark?.gun ? ark.shot ** 2 : 0;
    const gain = Math.max(lamp, shot);
    key.color.copy(base.color); key.intensity = base.intensity;
    if (gain < 0.002 && toward.equals(keyDir)) return;
    toward.copy(keyDir);
    const from = shot > lamp ? ark?.gun : ark?.lamp;
    if (gain >= 0.002 && ark && from) {
      const late = shot > lamp ? 0 : ark.behind ?? 0;
      toward.lerp(other.set(from.x - Math.cos(ark.now.yaw) * late - player.x, from.y, from.z + Math.sin(ark.now.yaw) * late - player.y).normalize(), Math.min(1, gain * 1.6)).normalize();
      key.color.lerp(glow, gain);
      key.intensity *= 1 + lamp * CAST.gain + shot * CAST.shot;
    }
    turn();
  }

  return {
    /** The lights that carry the look, for what is lit without them (effects/lightpool.ts); fill.sky: the sky's share without a flash. */
    key, hemi, ambient, fill, turn,
    /** What applyLook sets (render/dawn.ts). */
    dials: [dial(keyDir, 'x y z', 'swap'), colorDial(base.color, 'swap'), dial(base, 'intensity', 'dip'), colorDial(hemi.color), colorDial(hemi.groundColor),
      dial(fill, 'sky'), colorDial(ambient.color), dial(ambient, 'intensity')],
    /** The floodlight cone in world space for weather (rain and mist inside it catch the light). */
    beam,
    applyLook(look: ResolvedLook) {
      keyDir.set(...look.key.dir);
      base.color.set(look.key.color);
      base.intensity = look.key.intensity;
      key.color.copy(base.color); key.intensity = base.intensity;
      toward.copy(keyDir);
      hemi.color.set(look.T.hemi.sky);
      hemi.groundColor.set(look.T.hemi.ground);
      fill.sky = look.T.hemi.intensity;
      ambient.color.set(look.T.ambient.color);
      ambient.intensity = look.T.ambient.intensity;
      turn();
    },
    applyQuality(quality: RenderQuality) {
      flood.castShadow = quality.floodShadow;
      key.castShadow = quality.shadows && quality.shadowSize > 0;
      if (!key.castShadow || key.shadow.mapSize.x !== quality.shadowSize) {
        key.shadow.map?.dispose();
        key.shadow.map = null;
      }
      if (!key.castShadow) {
        center.set(0, 0, 0);
        return;
      }
      turn();
      extent = quality.shadowExtent;
      const cam = key.shadow.camera;
      Object.assign(cam, { left: -extent, right: extent, top: extent, bottom: -extent, near: lightLook.shadowBox.near, far: lightLook.shadowBox.far });
      cam.updateProjectionMatrix();
      key.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
      texel = (2 * extent) / quality.shadowSize;
      key.shadow.radius = lightLook.shadowRadius;
    },
    update(world: World, rig: CameraRig, ctx: RenderContext, flash: WeatherFlash, ark: RenderEnv['ark']) {
      const player = world.player;
      outshine(ark, player);
      const ground = key.castShadow || !world.map.pall ? ctx.heightAt(player.x, player.y) : 0;
      if (key.castShadow) {
        const cosine = Math.cos(rig.yaw) * extent * lightLook.shadowBox.ahead;
        const sine = Math.sin(rig.yaw) * extent * lightLook.shadowBox.ahead;
        center.set(player.x + cosine, ground + player.z, player.y + sine).applyMatrix4(inverse);
        center.x = Math.round(center.x / texel) * texel;
        center.y = Math.round(center.y / texel) * texel;
        center.applyMatrix4(basis);
      }
      key.target.position.copy(center);
      key.position.copy(center).addScaledVector(toward, lightLook.shadowBox.distance);
      setLamp(player.mode === 'pilot' ? lightLook.flood.pilot : lightLook.flood.mech);
      flood.getWorldPosition(beam.pos);
      flood.target.getWorldPosition(target);
      beam.dir.subVectors(target, beam.pos).normalize();
      // a flash: a hard white light from high above where it is aimed, and the whole sky brightening the fill
      flashLight.intensity = flash.light * FL.intensity;
      if (flash.light > FL.source.min) {
        flashLight.target.position.copy(flash.at);
        up.copy(flash.dir).setY(Math.max(FL.source.minRise, flash.dir.y));
        flashLight.position.copy(flash.at).addScaledVector(up, FL.source.distance);
      }
      const aloft = world.map.pall ? 1 : aloftGain(camera.position.y - ground, ctx.env.look); // over closed ash there is no land to be seen
      hemi.intensity = fill.sky * (1 + flash.light * FL.hemi) * aloft;
    },
  };
}
