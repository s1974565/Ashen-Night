// Tall thin things falling over, and what happens where they land: dust along their length, leaves, water, shorting power lines.
import { FX } from '../../../config/index.js';
import { clamp, TAU } from '../../../core/math.js';
import { rgb, rand, pick, count } from '../util.js';
import { SHAPE, METAL_SPARK, materialByName, materialOf } from './materials.js';
import { createPool } from './pool.js';

const TP = FX.topple;
const WATER = rgb(TP.water.color), ARC = rgb(TP.arcs.color, 1), LEAVES = rgb(TP.leaves.color);

/** Toppling direction as an angle: accepts an angle, [dx, dy] or {x, y}. */
function dirAngle(dir) {
  if (typeof dir === 'number') return dir;
  if (Array.isArray(dir)) return Math.atan2(dir[1], dir[0]);
  return dir ? Math.atan2(dir.y ?? 0, dir.x ?? 1) : 0;
}

/** Returns {topple(ev), drawPending(dt), drawArcs(dt)}. */
export function createTopples(fx) {
  const { em, ground, smokePuff, spark, sparkBurst, puff, dustRing, ripple, transient, streaks, debris, lights, varied } = fx;
  const pending = createPool(12, () => ({ t: 0, x: 0, y: 0, a: 0, len: 0, kind: '', style: '', r: 0 }));
  /** Power lines shorting out where a pylon came down: jagged arcs, a blue-white flicker and spark spits. */
  const arcs = createPool(6, () => ({ t: 0, x: 0, y: 0, z: 0, life: 1 }));

  /** Tall thin things: the base cracks now; the length crashes into the ground along dir after the fall time. */
  function topple(ev) {
    const m = materialOf(ev.kind, ev.style);
    const g = ground(ev.x, ev.y);
    const r = ev.r || ev.hw || 15;
    dustRing(ev.x, ev.y, g, r * 1.2, count(5 * em, 3), m.dustStyle);
    for (let i = 0, n = count(4 * em, 2); i < n; i++) {
      const a = Math.random() * TAU;
      debris.launch(ev.x + Math.cos(a) * r, g + rand(2, 10), ev.y + Math.sin(a) * r, g, Math.cos(a) * 90, rand(40, 120), Math.sin(a) * 90,
        rand(1.5, 4), varied(m.chunkC, rand(0.8, 1.1)), 0, m.shapeIds[i % m.shapeIds.length], rand(4, 7), m.bounce);
    }
    for (let i = 0; m.sparks && i < 2; i++) {
      spark(ev.x, g + 4, ev.y, rand(-150, 150), rand(80, 220), rand(-150, 150), METAL_SPARK, 1, 0.7, 1, 0.3, 800, 1.2, 0.04, g + 0.5);
    }
    const len = ev.topple.len || ev.height || 100;
    const t = TP.fall[0] + TP.fall[1] * len;
    Object.assign(pending.take(), { t, x: ev.x, y: ev.y, a: dirAngle(ev.topple.dir), len, kind: ev.kind, style: ev.style || '', r });
  }

  /** The fallen length hitting the ground: a line of dust and debris, plus a burst by kind (leaves, water, shorting power). */
  function toppleImpact(o) {
    const m = materialOf(o.kind, o.style);
    const ca = Math.cos(o.a), sa = Math.sin(o.a);
    const S = clamp(o.len * 0.25, 20, 110);
    for (let i = 0, n = count(Math.min(TP.max, o.len * TP.dust) * em, 3); i < n; i++) {
      const u = rand(0.15, 1), px = o.x + ca * o.len * u, pz = o.y + sa * o.len * u, gy = ground(px, pz);
      const side = Math.random() < 0.5 ? -1 : 1, sp = rand(30, 110);
      smokePuff(px, gy + S * 0.2, pz, -sa * side * sp, rand(5, 25), ca * side * sp, m.dustC, S * TP.size[0] * 4, S * TP.size[1] * 4,
        pick(TP.life), 8, 2, rand(0, 0.1), gy);
    }
    for (let i = 0, n = count(Math.min(TP.debrisMax, o.len * TP.debris) * em, 2); i < n; i++) {
      const u = rand(0.2, 1), px = o.x + ca * o.len * u, pz = o.y + sa * o.len * u, gy = ground(px, pz), sp = rand(40, 140), a = Math.random() * TAU;
      debris.launch(px, gy + 4, pz, gy, Math.cos(a) * sp, rand(60, 200), Math.sin(a) * sp, rand(1.5, 5), varied(m.chunkC, rand(0.8, 1.15)),
        0, m.shapeIds[i % m.shapeIds.length], rand(5, 8), m.bounce);
    }
    const tx = o.x + ca * o.len, tz = o.y + sa * o.len, tg = ground(tx, tz);
    transient('shock', tx, tz, tg, S * 1.4, 0.45, fx.C.xdust);
    if (o.kind === 'tree' && o.style !== 'dead') leafBurst(tx - ca * o.len * 0.2, tz - sa * o.len * 0.2, tg, S, o.style === 'snowpine');
    else if (o.kind === 'watertower') waterBurst(tx, tz, tg);
    else if (o.kind === 'pylon' || o.kind === 'turbine') Object.assign(arcs.take(), { t: 0, x: tx, z: tz, y: tg + 6, life: TP.arcs.life });
  }

  function leafBurst(x, z, g, S, snowy) {
    const L = TP.leaves;
    for (let i = 0, n = count(L.count * em, 4); i < n; i++) {
      const a = Math.random() * TAU, sp = rand(30, 120);
      debris.launch(x + Math.cos(a) * S * 0.4, g + rand(5, 30), z + Math.sin(a) * S * 0.4, g, Math.cos(a) * sp, rand(80, 200), Math.sin(a) * sp,
        rand(1.5, 3), varied(LEAVES, rand(0.7, 1.4)), 0, SHAPE.leaf, rand(4, 7), 0.15);
    }
    puff(x, g, z, count(4 * em, 2), S * 0.8, snowy ? fx.blastDust('snow').c : materialByName('foliage').dustC, 3, 15);
  }

  function waterBurst(x, z, g) {
    const W = TP.water;
    for (let i = 0, n = count(W.spray * em, 6); i < n; i++) {
      const a = Math.random() * TAU, sp = W.speed * rand(0.3, 1);
      smokePuff(x, g + rand(10, 40), z, Math.cos(a) * sp, rand(60, 220), Math.sin(a) * sp,
        WATER, W.size[0], W.size[1], pick(W.life), 0, 1.2, rand(0, 0.1), g, 0, 380);
    }
    sparkBurst(x, g + 20, z, count(W.spray * em, 6), W.speed * 1.4, varied(WATER, 0.9), 1.2, 0.7, 700, 0.03, g + 0.5, 0.4);
    for (let i = 0; i < W.ripples; i++) ripple(x, g + 0.6, z, 10, W.rippleSize * rand(0.6, 1), rand(1.6, 2.6), WATER, 0.6, 0.15, i * 0.25);
  }

  function drawArcs(dt) {
    const A = TP.arcs;
    for (const o of arcs.items) {
      if (!o.on) continue;
      o.t += dt;
      if (o.t >= o.life) { o.on = false; continue; }
      const live = 1 - o.t / o.life;
      if (Math.random() > 0.35 + 0.5 * live) continue; // arcs crackle on and off
      for (let i = 0; i < A.count; i++) {
        let px = o.x, py = o.y, pz = o.z;
        const a = Math.random() * TAU, step = (A.reach * rand(0.5, 1)) / A.segs;
        for (let s = 0; s < A.segs; s++) {
          const nx = px + Math.cos(a) * step + rand(-1, 1) * A.jitter, nz = pz + Math.sin(a) * step + rand(-1, 1) * A.jitter;
          const ny = Math.max(ground(nx, nz) + 0.5, py + rand(-1, 0.6) * A.jitter);
          streaks.add(px, py, pz, nx, ny, nz, 0.8, ARC, A.gain * live, 1);
          px = nx; py = ny; pz = nz;
        }
      }
      if (Math.random() < 0.3) sparkBurst(o.x, o.y, o.z, count(A.sparks * 0.2 * em, 2), 260, ARC, 0.5, 0.8, 700, 0.03, o.y - 5.5);
      lights.pulse(o.x, o.y + 20, o.z, A.color, A.light * live, 500, 0.1, o);
    }
  }

  /** Lets what has finished falling hit the ground. */
  function drawPending(dt) {
    for (const o of pending.items) {
      if (!o.on || (o.t -= dt) > 0) continue;
      o.on = false;
      toppleImpact(o);
    }
  }

  return { topple, drawPending, drawArcs };
}
