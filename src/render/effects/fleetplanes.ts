// The planes of the ark over the field: instanced bodies on the ways of core/flight/fleetplanes.ts, on their sides in a turn, with the light of their engines and lamps, the ribbon each leaves in the sky, and the bombs that
// fall from them. The blasts of those are `explosion` events.
import type { World } from '../../sim/types.ts';
import type { Position, Ev } from '../types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Streaks } from './streaks.ts';
import type { Falls } from './fromship.ts';
import * as THREE from 'three';
import { FLEET, FLIGHT, FX } from '../../config/index.ts';
import { flightTime, planeAt } from '../../core/flight/fleetplanes.ts';
import { angleDiff, approach, clamp } from '../../core/math.ts';
import { bombAt } from '../../sim/planes.ts';
import { prefixUploader } from '../geometry.ts';
import { buildGunshipModel } from '../models.ts';
import { craftMaterials } from './craftmaterial.ts';
import { newTrail } from './trails.ts';
import { hash, rgb } from './util.ts';

interface Plane { here: boolean; yaw: number; pitch: number; bank: number; m: THREE.Matrix4; smoke: ReturnType<typeof newTrail> }
interface BombRun { ev: Ev<'wingRun' | 'planeRun'>; t0: number; craft: Plane[] }

const planesLook = FLEET.planes, lightLook = planesLook.light, bombLook = FX.strike.bomb, { engines: ENGINES, lamp: LAMP } = planesLook.model;

/** Step generator. tracers: the fleet's streaks, which haze doesn't swallow; falls: createFalls on them. */
export function* buildFleetPlanes(fx: Toolkit, tracers: Streaks, falls: Falls) {
  const { scene, trails } = fx, WHITE = [1, 1, 1];
  const colors = {
    drive: rgb(lightLook.drive), lamp: rgb(lightLook.lamp), port: rgb(lightLook.nav[0]),
    starboard: rgb(lightLook.nav[1]), smoke: rgb(planesLook.smoke.color), bomb: rgb(planesLook.bomb)
  };
  const model = yield* buildGunshipModel();
  const { body, glow } = craftMaterials(lightLook);
  if (!model.glow) throw new Error('Gunship has no glow geometry');
  const meshes = ([[model.body, body], [model.glow, glow]] as const).map(([geometry, material]) => {
    const mesh = new THREE.InstancedMesh(geometry, material, planesLook.most);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  });
  const uploads = meshes.map((mesh) => prefixUploader([mesh.instanceMatrix]));
  const now3: Position = { x: 0, y: 0, z: 0 }, then3 = { ...now3 };
  const at: ReturnType<typeof planeAt> = { ...now3, dx: 0, dy: 0, dz: 0, seen: 0, turns: 0 };
  const orientation = new THREE.Quaternion(), rotation = new THREE.Euler(0, 0, 0, 'YZX');
  const vector = new THREE.Vector3(), direction = new THREE.Vector3(), offset = new THREE.Vector3();
  let world: World | null = null, flights: BombRun[] = []; // {ev, t0 (world.time of its event), craft: [{here, yaw, pitch, bank, m, smoke}]}

  /** Nose along the way, on its side in a turn; both follow with a little delay, as something heavy does. */
  function steer(plane: Plane, dt: number) {
    const flat = Math.hypot(at.dx, at.dz), yaw = Math.atan2(at.dz, at.dx), turn = plane.here ? angleDiff(plane.yaw, yaw) / Math.max(dt, 1e-3) : 0, gain = plane.here ? approach(lightLook.follow, dt) : 1;
    plane.yaw = yaw;
    plane.bank += (clamp(Math.atan((turn * flat) / planesLook.bank.half), -planesLook.bank.most, planesLook.bank.most) - plane.bank) * gain;
    plane.pitch += (Math.atan2(at.dy, flat) - plane.pitch) * gain;
    plane.here = true;
    plane.m.compose(vector.set(at.x, at.y, at.z), orientation.setFromEuler(rotation.set(plane.bank, -yaw, plane.pitch)), direction.setScalar(planesLook.scale * Math.max(at.seen, 0.01)));
  }

  /** A point of the model of craft c in the world. */
  const on = (plane: Plane, [posX, posY, posZ]: readonly number[], side = 1) => offset.set(posX, posY, posZ * side).applyMatrix4(plane.m);

  function drawLights(plane: Plane, index: number) {
    const blink = (fx.now * lightLook.blink + hash(index)) % 1 < 0.14 ? 1 : 0.12, long = lightLook.flame;
    for (let side = -1; side <= 1; side += 2) {
      const { x: posX, y: posY, z: posZ } = on(plane, ENGINES, side);
      tracers.add(
        posX - at.dx * long, posY - at.dy * long, posZ - at.dz * long, posX, posY, posZ,
        falls.wide(lightLook.width, at, lightLook.least), colors.drive, lightLook.gain * at.seen, 0
      );
      tracers.glow(posX, posY, posZ, falls.wide(lightLook.glow, at, lightLook.least * 1.6), colors.drive, lightLook.gain * 0.8 * at.seen);
      const tip = on(plane, lightLook.tip, side);
      tracers.glow(tip.x, tip.y, tip.z, falls.wide(lightLook.size, at, lightLook.least), side > 0 ? colors.starboard : colors.port, 1.6 * blink * at.seen);
    }
    const { x: pointX, y: pointY, z: pointZ } = on(plane, LAMP);
    tracers.glow(pointX, pointY, pointZ, falls.wide(lightLook.lampSize, at, lightLook.least * 1.8), colors.lamp, 1.1 * at.seen);
    trails.lay(
      plane.smoke, at.x - at.dx * 0.03, at.y, at.z - at.dz * 0.03, planesLook.smoke,
      at.turns ? colors.smoke.map((channel) => channel * (1 + (planesLook.smoke.turn - 1) * at.turns)) : colors.smoke,
      planesLook.smoke.opacity * at.seen
    );
  }

  /** Its bombs, on the last part of their fall: each keeps the way of its plane and leans out to where it strikes. */
  function drawBombs({ ev, t0 }: BombRun, now: number) {
    const { fall } = FLIGHT.bomb, speed = ev.length / ev.dur;
    for (const bomb of ev.bombs) {
      const left = bomb.at - (now - t0);
      if (left <= 0 || left >= fall) continue;
      const groundY = fx.ground(bomb.x, bomb.y), out = bomb.side - ((bomb.y - ev.y) * ev.dirX - (bomb.x - ev.x) * ev.dirY);
      const place = (time: number, position: Position) => {
        bombAt(bomb.x, groundY, bomb.y, ev.dirX, ev.dirY, speed, ev.top, time, position);
        position.x -= (ev.dirY * out * time) / fall;
        position.z += (ev.dirX * out * time) / fall;
        return position;
      };
      place(left, now3); place(Math.min(fall, left + bombLook.trail), then3);
      const lit = Math.min(1, (fall - left) / bombLook.lights) * bombLook.gain;
      fx.streaks.add(then3.x, then3.y, then3.z, now3.x, now3.y, now3.z, falls.wide(bombLook.width, now3, bombLook.least), colors.bomb, lit, 0.1);
      fx.streaks.glow(now3.x, now3.y, now3.z, falls.wide(bombLook.glow, now3, bombLook.least * 2), colors.bomb, lit);
      fx.streaks.glow(now3.x, now3.y, now3.z, falls.wide(bombLook.core, now3, bombLook.least * 0.7), WHITE, lit);
    }
  }

  return {
    /** An event wingRun or planeRun. */
    send(ev: Ev<'wingRun' | 'planeRun'>) {
      flights.push({ ev, t0: fx.world.time, craft: Array.from({ length: ev.n }, () => ({ here: false, yaw: 0, pitch: 0, bank: 0, m: new THREE.Matrix4(), smoke: newTrail() })) });
    },
    draw(battle: World, dt: number) {
      if (world !== battle) { world = battle; flights = []; }
      const { time: now } = battle;
      flights = flights.filter(({ ev, t0 }) => now - t0 < flightTime(ev));
      let count = 0;
      for (const flight of flights) {
        for (let index = 0; index < flight.ev.n && count < planesLook.most; index++) {
          planeAt(flight.ev, index, now - flight.t0, at);
          steer(flight.craft[index], dt);
          for (const mesh of meshes) flight.craft[index].m.toArray(mesh.instanceMatrix.array, count * 16);
          count++;
          drawLights(flight.craft[index], index);
        }
        drawBombs(flight, now);
      }
      meshes.forEach((mesh, index) => { mesh.count = count; mesh.visible = count > 0; uploads[index](count); });
    },
    dispose() {
      for (const mesh of meshes) { scene.remove(mesh); mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); }
    },
  };
}
