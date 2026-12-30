// Tall thin things falling over, and what happens where they land: dust along their length, leaves, water, shorting power lines.
import type { Point } from '../../../core/math.ts';
import type { Toolkit } from '../toolkit.ts';
import type { Ev } from '../../types.ts';
import { FX } from '../../../config/index.ts';
import { clamp, TAU } from '../../../core/math.ts';
import { rgb, rand, pick, count } from '../util.ts';
import { SHAPE, METAL_SPARK, materialByName, materialOf } from './materials.ts';
import { createPool } from './pool.ts';

const TP = FX.topple;
const WATER = rgb(TP.water.color), ARC = rgb(TP.arcs.color, 1), LEAVES = rgb(TP.leaves.color);

/** Toppling direction as an angle: accepts an angle, [dx, dy] or {x, y}. */
function dirAngle(dir: Point | number | number[]) {
  if (typeof dir === 'number') return dir;
  if (Array.isArray(dir)) return Math.atan2(dir[1], dir[0]);
  return dir ? Math.atan2(dir.y ?? 0, dir.x ?? 1) : 0;
}

/** Returns {topple(ev), drawPending(dt), drawArcs(dt)}. */
export function createTopples(fx: Toolkit) {
  const { em, ground, smokePuff, spark, sparkBurst, puff, dustRing, ripple, transient, streaks, debris, lights, varied } = fx;
  const pending = createPool(12, () => ({ t: 0, x: 0, y: 0, a: 0, len: 0, kind: '', style: '', r: 0 }));
  /** Power lines shorting out where a pylon came down: jagged arcs, a blue-white flicker and spark spits. */
  const arcs = createPool(6, () => ({ t: 0, x: 0, y: 0, z: 0, life: 1 }));

  /** Tall thin things: the base cracks now; the length crashes into the ground along dir after the fall time. */
  function topple(ev: Ev<'collapse'>, fall: NonNullable<Ev<'collapse'>['topple']>) {
    const material = materialOf(ev.kind, ev.style);
    const groundY = ground(ev.x, ev.y);
    const radius = ev.r || ev.hw || 15;
    dustRing(ev.x, ev.y, groundY, radius * 1.2, count(5 * em, 3), material.dustStyle);
    for (let index = 0, amount = count(4 * em, 2); index < amount; index++) {
      const angle = Math.random() * TAU;
      debris.launch(ev.x + Math.cos(angle) * radius, groundY + rand(2, 10), ev.y + Math.sin(angle) * radius, groundY, Math.cos(angle) * 90, rand(40, 120), Math.sin(angle) * 90,
        rand(1.5, 4), varied(material.chunkC, rand(0.8, 1.1)), 0, material.shapeIds[index % material.shapeIds.length], rand(4, 7), material.bounce);
    }
    for (let index = 0; material.sparks && index < 2; index++) {
      spark(ev.x, groundY + 4, ev.y, rand(-150, 150), rand(80, 220), rand(-150, 150), METAL_SPARK, 1, 0.7, 1, 0.3, 800, 1.2, 0.04, groundY + 0.5);
    }
    const len = fall.len || ev.height || 100;
    const time = TP.fall[0] + TP.fall[1] * len;
    Object.assign(pending.take(), { t: time, x: ev.x, y: ev.y, a: dirAngle(fall.dir), len, kind: ev.kind, style: ev.style || '', r: radius });
  }

  /** The fallen length hitting the ground: a line of dust and debris, plus a burst by kind (leaves, water, shorting power). */
  type Tree = typeof pending.items[number];
  function toppleImpact(object: Tree) {
    const material = materialOf(object.kind, object.style);
    const ca = Math.cos(object.a), sa = Math.sin(object.a);
    const size = clamp(object.len * 0.25, 20, 110);
    for (let index = 0, amount = count(Math.min(TP.max, object.len * TP.dust) * em, 3); index < amount; index++) {
      const progress = rand(0.15, 1), px = object.x + ca * object.len * progress, pz = object.y + sa * object.len * progress, gy = ground(px, pz);
      const side = Math.random() < 0.5 ? -1 : 1, sp = rand(30, 110);
      smokePuff(px, gy + size * 0.2, pz, -sa * side * sp, rand(5, 25), ca * side * sp, material.dustC, size * TP.size[0] * 4, size * TP.size[1] * 4,
        pick(TP.life), 8, 2, rand(0, 0.1), gy);
    }
    for (let index = 0, amount = count(Math.min(TP.debrisMax, object.len * TP.debris) * em, 2); index < amount; index++) {
      const progress = rand(0.2, 1), px = object.x + ca * object.len * progress, pz = object.y + sa * object.len * progress, gy = ground(px, pz), sp = rand(40, 140), angle = Math.random() * TAU;
      debris.launch(px, gy + 4, pz, gy, Math.cos(angle) * sp, rand(60, 200), Math.sin(angle) * sp, rand(1.5, 5), varied(material.chunkC, rand(0.8, 1.15)),
        0, material.shapeIds[index % material.shapeIds.length], rand(5, 8), material.bounce);
    }
    const tx = object.x + ca * object.len, tz = object.y + sa * object.len, tg = ground(tx, tz);
    transient('shock', tx, tz, tg, size * 1.4, 0.45, fx.C.xdust);
    if (object.kind === 'tree' && object.style !== 'dead') leafBurst(tx - ca * object.len * 0.2, tz - sa * object.len * 0.2, tg, size, object.style === 'snowpine');
    else if (object.kind === 'watertower') waterBurst(tx, tz, tg);
    else if (object.kind === 'pylon' || object.kind === 'turbine') Object.assign(arcs.take(), { t: 0, x: tx, z: tz, y: tg + 6, life: TP.arcs.life });
  }

  function leafBurst(posX: number, posZ: number, floor: number, size: number, snowy: boolean) {
    const leavesLook = TP.leaves;
    for (let index = 0, amount = count(leavesLook.count * em, 4); index < amount; index++) {
      const angle = Math.random() * TAU, sp = rand(30, 120);
      debris.launch(posX + Math.cos(angle) * size * 0.4, floor + rand(5, 30), posZ + Math.sin(angle) * size * 0.4, floor, Math.cos(angle) * sp, rand(80, 200), Math.sin(angle) * sp,
        rand(1.5, 3), varied(LEAVES, rand(0.7, 1.4)), 0, SHAPE.leaf, rand(4, 7), 0.15);
    }
    puff(posX, floor, posZ, count(4 * em, 2), size * 0.8, snowy ? fx.blastDust('snow').c : materialByName('foliage').dustC, 3, 15);
  }

  function waterBurst(posX: number, posZ: number, floor: number) {
    const waterLook = TP.water;
    for (let index = 0, amount = count(waterLook.spray * em, 6); index < amount; index++) {
      const angle = Math.random() * TAU, sp = waterLook.speed * rand(0.3, 1);
      smokePuff(posX, floor + rand(10, 40), posZ, Math.cos(angle) * sp, rand(60, 220), Math.sin(angle) * sp,
        WATER, waterLook.size[0], waterLook.size[1], pick(waterLook.life), 0, 1.2, rand(0, 0.1), floor, 0, 380);
    }
    sparkBurst(posX, floor + 20, posZ, count(waterLook.spray * em, 6), waterLook.speed * 1.4, varied(WATER, 0.9), 1.2, 0.7, 700, 0.03, floor + 0.5, 0.4);
    for (let index = 0; index < waterLook.ripples; index++) ripple(posX, floor + 0.6, posZ, 10, waterLook.rippleSize * rand(0.6, 1), rand(1.6, 2.6), WATER, 0.6, 0.15, index * 0.25);
  }

  function drawArcs(dt: number) {
    const arcsLook = TP.arcs;
    for (const item of arcs.items) {
      if (!item.on) continue;
      item.t += dt;
      if (item.t >= item.life) { item.on = false; continue; }
      const live = 1 - item.t / item.life;
      if (Math.random() > 0.35 + 0.5 * live) continue; // arcs crackle on and off
      for (let index = 0; index < arcsLook.count; index++) {
        let px = item.x, py = item.y, pz = item.z;
        const angle = Math.random() * TAU, step = (arcsLook.reach * rand(0.5, 1)) / arcsLook.segs;
        for (let stepIndex = 0; stepIndex < arcsLook.segs; stepIndex++) {
          const nx = px + Math.cos(angle) * step + rand(-1, 1) * arcsLook.jitter, nz = pz + Math.sin(angle) * step + rand(-1, 1) * arcsLook.jitter;
          const ny = Math.max(ground(nx, nz) + 0.5, py + rand(-1, 0.6) * arcsLook.jitter);
          streaks.add(px, py, pz, nx, ny, nz, 0.8, ARC, arcsLook.gain * live, 1);
          px = nx; py = ny; pz = nz;
        }
      }
      if (Math.random() < 0.3) sparkBurst(item.x, item.y, item.z, count(arcsLook.sparks * 0.2 * em, 2), 260, ARC, 0.5, 0.8, 700, 0.03, item.y - 5.5);
      lights.pulse(item.x, item.y + 20, item.z, arcsLook.color, arcsLook.light * live, 500, 0.1, item);
    }
  }

  /** Lets what has finished falling hit the ground. */
  function drawPending(dt: number) {
    for (const item of pending.items) {
      if (!item.on || (item.t -= dt) > 0) continue;
      item.on = false;
      toppleImpact(item);
    }
  }

  return { topple, drawPending, drawArcs };
}
