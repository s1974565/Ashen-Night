// The planes of the ark over the field: instanced bodies on the ways of core/fleetplanes.js, on their sides in a turn, with the light of their engines and lamps, the ribbon each leaves in the sky, and the bombs that
// fall from them. The blasts of those are `explosion` events.
import * as THREE from 'three';
import { FLEET, FLIGHT, FX } from '../../config/index.js';
import { flightTime, planeAt } from '../../core/fleetplanes.js';
import { angleDiff, approach, clamp } from '../../core/math.js';
import { bombAt } from '../../sim/planes.js';
import { liveInstances, prefixUploader } from '../geometry.js';
import { buildGunshipModel } from '../models.js';
import { craftMaterials } from './craftmaterial.js';
import { newTrail } from './trails.js';
import { hash, rgb } from './util.js';

const P = FLEET.planes, L = P.light, B = FX.strike.bomb, { engines: ENGINES, lamp: LAMP } = P.model;

/** Step generator. tracers: the fleet's streaks, which haze doesn't swallow; falls: createFalls on them. */
export function* buildFleetPlanes(fx, tracers, falls) {
  const { scene, trails } = fx, WHITE = [1, 1, 1];
  const C = { drive: rgb(L.drive), lamp: rgb(L.lamp), port: rgb(L.nav[0]), starboard: rgb(L.nav[1]), smoke: rgb(P.smoke.color), bomb: rgb(P.bomb) };
  const model = yield* buildGunshipModel();
  const { body, glow } = craftMaterials(L);
  const meshes = [[model.body, body], [model.glow, glow]].map(([geometry, material]) => liveInstances(THREE, geometry, material, P.most));
  const uploads = meshes.map((mesh) => { mesh.instanceColor = null; scene.add(mesh); return prefixUploader([mesh.instanceMatrix]); });
  const at = {}, now3 = {}, then3 = {}, q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YZX'), p = new THREE.Vector3(), s = new THREE.Vector3(), v = new THREE.Vector3();
  let world = null, flights = []; // {ev, t0 (world.time of its event), craft: [{here, yaw, pitch, bank, m, smoke}]}

  /** Nose along the way, on its side in a turn; both follow with a little delay, as something heavy does. */
  function steer(c, dt) {
    const flat = Math.hypot(at.dx, at.dz), yaw = Math.atan2(at.dz, at.dx), turn = c.here ? angleDiff(c.yaw, yaw) / Math.max(dt, 1e-3) : 0, k = c.here ? approach(L.follow, dt) : 1;
    c.yaw = yaw;
    c.bank += (clamp(Math.atan((turn * flat) / P.bank.half), -P.bank.most, P.bank.most) - c.bank) * k;
    c.pitch += (Math.atan2(at.dy, flat) - c.pitch) * k;
    c.here = true;
    c.m.compose(p.set(at.x, at.y, at.z), q.setFromEuler(e.set(c.bank, -yaw, c.pitch)), s.setScalar(P.scale * Math.max(at.seen, 0.01)));
  }

  /** A point of the model of craft c in the world. */
  const on = (c, [x, y, z], side = 1) => v.set(x, y, z * side).applyMatrix4(c.m);

  function drawLights(c, i) {
    const blink = (fx.now * L.blink + hash(i)) % 1 < 0.14 ? 1 : 0.12, long = L.flame;
    for (let side = -1; side <= 1; side += 2) {
      const { x, y, z } = on(c, ENGINES, side);
      tracers.add(x - at.dx * long, y - at.dy * long, z - at.dz * long, x, y, z, falls.wide(L.width, at, L.least), C.drive, L.gain * at.seen, 0);
      tracers.glow(x, y, z, falls.wide(L.glow, at, L.least * 1.6), C.drive, L.gain * 0.8 * at.seen);
      const tip = on(c, L.tip, side);
      tracers.glow(tip.x, tip.y, tip.z, falls.wide(L.size, at, L.least), side > 0 ? C.starboard : C.port, 1.6 * blink * at.seen);
    }
    const { x, y, z } = on(c, LAMP);
    tracers.glow(x, y, z, falls.wide(L.lampSize, at, L.least * 1.8), C.lamp, 1.1 * at.seen);
    trails.lay(c.smoke, at.x - at.dx * 0.03, at.y, at.z - at.dz * 0.03, P.smoke, at.turns ? C.smoke.map((v) => v * (1 + (P.smoke.turn - 1) * at.turns)) : C.smoke, P.smoke.opacity * at.seen);
  }

  /** Its bombs, on the last part of their fall: each keeps the way of its plane and leans out to where it strikes. */
  function drawBombs({ ev, t0 }, now) {
    const { fall } = FLIGHT.bomb, speed = ev.length / ev.dur;
    for (const b of ev.bombs) {
      const left = b.at - (now - t0);
      if (left <= 0 || left >= fall) continue;
      const y = fx.ground(b.x, b.y), out = b.side - ((b.y - ev.y) * ev.dirX - (b.x - ev.x) * ev.dirY);
      const place = (t, o) => {
        bombAt(b.x, y, b.y, ev.dirX, ev.dirY, speed, ev.top, t, o);
        o.x -= (ev.dirY * out * t) / fall;
        o.z += (ev.dirX * out * t) / fall;
        return o;
      };
      place(left, now3); place(Math.min(fall, left + B.trail), then3);
      const lit = Math.min(1, (fall - left) / B.lights) * B.gain;
      fx.streaks.add(then3.x, then3.y, then3.z, now3.x, now3.y, now3.z, falls.wide(B.width, now3, B.least), C.bomb, lit, 0.1);
      fx.streaks.glow(now3.x, now3.y, now3.z, falls.wide(B.glow, now3, B.least * 2), C.bomb, lit);
      fx.streaks.glow(now3.x, now3.y, now3.z, falls.wide(B.core, now3, B.least * 0.7), WHITE, lit);
    }
  }

  return {
    /** An event wingRun or planeRun. */
    send(ev) {
      flights.push({ ev, t0: fx.world.time, craft: Array.from({ length: ev.n }, () => ({ here: false, yaw: 0, pitch: 0, bank: 0, m: new THREE.Matrix4(), smoke: newTrail() })) });
    },
    draw(w, dt) {
      if (world !== w) { world = w; flights = []; }
      const { time: now } = w;
      flights = flights.filter(({ ev, t0 }) => now - t0 < flightTime(ev));
      let n = 0;
      for (const f of flights) {
        for (let i = 0; i < f.ev.n && n < P.most; i++) {
          planeAt(f.ev, i, now - f.t0, at);
          steer(f.craft[i], dt);
          for (const mesh of meshes) f.craft[i].m.toArray(mesh.instanceMatrix.array, n * 16);
          n++;
          drawLights(f.craft[i], i);
        }
        drawBombs(f, now);
      }
      meshes.forEach((mesh, i) => { mesh.count = n; uploads[i](n); });
    },
    dispose() {
      for (const mesh of meshes) { scene.remove(mesh); mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); }
    },
  };
}
