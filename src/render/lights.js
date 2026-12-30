// Scene lights that exist on every map: the key light with its shadow, sky fill, ambient, the camera floodlight and the
// flash. Their number never changes: it is part of every lit shader program, so adding one would relink them all.
import * as THREE from 'three';
import { ARK, RENDER } from '../config/index.js';
import { aloftGain } from './look.js';
import { colorDial, dial } from './dawn.js';

const L = RENDER.light, FL = RENDER.weather.flash, BM = RENDER.weather.beam, CAST = ARK.way.cast;

/** Key light (sun or moon; its shadow camera follows the player, snapped to texels), fill lights, floodlight and flash. */
export function createLights(scene, camera) {
  const keyDir = new THREE.Vector3(...L.moon.dir).normalize();
  const key = new THREE.DirectionalLight(0xffffff, 1);
  key.shadow.bias = L.shadowBias;
  key.shadow.normalBias = L.shadowNormalBias;
  scene.add(key, key.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  const ambient = new THREE.AmbientLight(0xffffff, 1);
  const flashLight = new THREE.DirectionalLight(RENDER.weather.flash.color, 0);
  scene.add(hemi, ambient, flashLight, flashLight.target);
  const flood = new THREE.SpotLight(L.flood.color, 0);
  camera.add(flood, flood.target);
  const basis = new THREE.Matrix4(), inv = new THREE.Matrix4(); // light space, for texel snapping
  const base = { color: new THREE.Color(), intensity: 1 }, toward = keyDir.clone(), other = new THREE.Vector3(), glow = new THREE.Color(CAST.color); // the key light of the map, and where it comes from now
  const center = new THREE.Vector3(), up = new THREE.Vector3();
  const fill = { sky: 1 }; // the hemisphere light's intensity before a flash brightens it
  let texel = 1, extent = 1;
  let lamp = null; // the floodlight's current settings (one of L.flood)
  const tgt = new THREE.Vector3();
  const beam = { pos: new THREE.Vector3(), dir: new THREE.Vector3(0, -1, 0), cos: 1, range: 0, color: new THREE.Color() };

  /** Give the floodlight the lamp of the player's mode. */
  function setLamp(F) {
    if (F === lamp) return;
    lamp = F;
    const { offset, ...light } = F, { aim } = L.flood;
    Object.assign(flood, light);
    flood.position.set(...offset);
    flood.target.position.set(offset[0] * aim.side, offset[1] - aim.drop, -aim.ahead);
    beam.cos = Math.cos(F.angle);
    beam.range = F.distance * BM.range;
    beam.color.set(L.flood.color).multiplyScalar(F.intensity * BM.gain);
  }

  /** The shadow camera's axes follow the key light. */
  function turn() {
    basis.lookAt(toward, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
    inv.copy(basis).invert();
  }

  /** The ark outshines the moon for a moment as it jumps in, and with every shot: its light throws the shadows then. That of the jump comes in behind its lamp (core/ark.js arkLook). */
  function outshine(ark, p) {
    const lamp = ark?.lamp ? (ark.cast ?? 0) * (1 - ark.charge) : 0, shot = ark?.gun ? (ark.shot ?? 0) ** 2 : 0, k = Math.max(lamp, shot);
    key.color.copy(base.color); key.intensity = base.intensity;
    if (k < 0.002 && toward.equals(keyDir)) return;
    toward.copy(keyDir);
    if (k >= 0.002) {
      const from = shot > lamp ? ark.gun : ark.lamp, late = shot > lamp ? 0 : ark.behind ?? 0;
      toward.lerp(other.set(from.x - Math.cos(ark.now.yaw) * late - p.x, from.y, from.z + Math.sin(ark.now.yaw) * late - p.y).normalize(), Math.min(1, k * 1.6)).normalize();
      key.color.lerp(glow, k);
      key.intensity *= 1 + lamp * CAST.gain + shot * CAST.shot;
    }
    turn();
  }

  return {
    /** The lights that carry the look, for what is lit without them (effects/smokelight.js); fill.sky: the sky's share without a flash. */
    key, hemi, ambient, fill, turn,
    /** What applyLook sets (render/dawn.js). */
    dials: [dial(keyDir, 'x y z', 'swap'), colorDial(base.color, 'swap'), dial(base, 'intensity', 'dip'), colorDial(hemi.color), colorDial(hemi.groundColor),
      dial(fill, 'sky'), colorDial(ambient.color), dial(ambient, 'intensity')],
    /** The floodlight cone in world space for weather (rain and mist inside it catch the light). */
    beam,
    applyLook(look) {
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
    applyQuality(Q) {
      extent = Q.shadowExtent;
      key.castShadow = Q.shadows;
      const cam = key.shadow.camera;
      Object.assign(cam, { left: -extent, right: extent, top: extent, bottom: -extent, near: L.shadowBox.near, far: L.shadowBox.far });
      cam.updateProjectionMatrix();
      if (key.shadow.mapSize.x !== Q.shadowSize) {
        key.shadow.mapSize.set(Q.shadowSize, Q.shadowSize);
        key.shadow.map?.dispose();
        key.shadow.map = null;
      }
      texel = (2 * extent) / Q.shadowSize;
      key.shadow.radius = L.shadowRadius;
      flood.castShadow = Q.floodShadow;
    },
    update(world, rig, ctx, flash, ark) {
      const p = world.player;
      outshine(ark, p);
      const f = Math.cos(rig.yaw) * extent * L.shadowBox.ahead, g = Math.sin(rig.yaw) * extent * L.shadowBox.ahead;
      center.set(p.x + f, ctx.heightAt(p.x, p.y) + p.z, p.y + g).applyMatrix4(inv);
      center.x = Math.round(center.x / texel) * texel;
      center.y = Math.round(center.y / texel) * texel;
      center.applyMatrix4(basis);
      key.target.position.copy(center);
      key.position.copy(center).addScaledVector(toward, L.shadowBox.distance);
      setLamp(p.mode === 'pilot' ? L.flood.pilot : L.flood.mech);
      flood.getWorldPosition(beam.pos);
      flood.target.getWorldPosition(tgt);
      beam.dir.subVectors(tgt, beam.pos).normalize();
      // a flash: a hard white light from high above where it is aimed, and the whole sky brightening the fill
      flashLight.intensity = flash.light * FL.intensity;
      if (flash.light > FL.source.min) {
        flashLight.target.position.copy(flash.at);
        up.copy(flash.dir).setY(Math.max(FL.source.minRise, flash.dir.y));
        flashLight.position.copy(flash.at).addScaledVector(up, FL.source.distance);
      }
      hemi.intensity = fill.sky * (1 + flash.light * FL.hemi) * (world.map.pall ? 1 : aloftGain(camera.position.y - ctx.heightAt(p.x, p.y), ctx.env.look)); // over closed ash there is no land to be seen
    },
  };
}
