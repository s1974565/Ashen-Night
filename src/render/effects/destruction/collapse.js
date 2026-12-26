// A building coming down: dust cracking out of the walls, falling with them and rolling away, debris, glints of glass, sparks of metal.
import { FX } from '../../../config/index.js';
import { clamp, TAU } from '../../../core/math.js';
import { rand, pick, count } from '../util.js';
import { DECAL } from '../decals.js';
import { SHAPE, WINDOWED, GLINT, METAL_SPARK, materialByName, materialOf } from './materials.js';
import { inside, outline } from './footprint.js';

const CO = FX.collapse;

/** Returns collapse(ev) for what does not topple. */
export function createCollapse(fx) {
  const { em, ground, discGround, smokePuff, spark, flash, decals, debris, varied, wind } = fx;

  /**
   * The dust of a collapse, from the first crack to the haze it leaves. The site: m: material; ext: reach of the footprint; perim: its outline
   * in units of 100; H: height, hk: sqrt(H / 100); S: scale of the cloud; g: ground; fall: s the walls take to come down.
   */
  function dust(ev, { m, ext, perim, H, hk, S, g, fall }) {
    const [wx, wz] = wind();
    const K = CO.crack;
    for (let i = 0, n = count(K.dust * perim * em, 3); i < n; i++) {
      const p = outline(ev, Math.random()), sp = K.speed * Math.sqrt(H) * rand(0.6, 1.3);
      smokePuff(p.x, g + rand(2, 8), p.z, p.nx * sp, rand(5, 20), p.nz * sp, m.dustC, S * K.size[0], S * K.size[1], pick(K.life), 6, 2.5, rand(0, 0.08), g);
    }
    const FD = CO.fallDust;
    for (let i = 0, n = count(Math.min(FD.max, FD.perEdge * perim) * em, 3); i < n; i++) {
      const q = Math.random(), p = outline(ev, Math.random()), sp = FD.speed * rand(0.5, 1.3);
      smokePuff(p.x + p.nx * 4, g + H * (1 - q) * rand(0.8, 1), p.z + p.nz * 4, p.nx * sp, -rand(0, 30), p.nz * sp, m.dustC,
        S * FD.size[0], S * FD.size[1], pick(FD.life), 0, 1.4, q * fall, g, 0, FD.gravity);
    }
    const B = CO.billow;
    for (let i = 0, n = count(Math.min(B.max, B.per * perim * hk) * em, 4); i < n; i++) {
      const p = i % 4 ? outline(ev, Math.random()) : inside(ev);
      const sp = B.speed * Math.sqrt(H) * rand(0.55, 1.3), tan = rand(-0.5, 0.5);
      smokePuff(p.x, g + S * 0.25, p.z, (p.nx - p.nz * tan) * sp + wx, rand(4, 18), (p.nz + p.nx * tan) * sp + wz, m.dustC,
        S * B.size[0], S * B.size[1] * rand(0.8, 1.2), pick(B.life), B.rise, B.drag, fall * B.delay + rand(0, 0.35), g);
    }
    const HZ = CO.haze;
    for (let i = 0, n = count(Math.min(HZ.max, HZ.count * Math.min(2, ext / 80)) * em, 2); i < n; i++) {
      const p = inside(ev);
      smokePuff(p.x, g + S * 0.5, p.z, wx * HZ.wind + p.nx * 10, 2, wz * HZ.wind + p.nz * 10, m.dustC,
        S * HZ.size[0], S * HZ.size[1], pick(HZ.life), HZ.rise, 0.05, pick(HZ.delay), g, 0, null, HZ.opacity);
    }
  }

  function rubble(ev, { m, perim, H, hk, S, g }) {
    const D = CO.debris, dsz = clamp(S / 80, 0.6, 1.6);
    for (let i = 0, n = count(Math.min(D.max, D.per * perim * hk) * em, 3); i < n; i++) {
      const p = inside(ev), sp = D.speed * rand(0.2, 1);
      const shape = m.shapeIds[i % m.shapeIds.length];
      debris.launch(p.x, g + H * rand(0.25, 0.85), p.z, g, p.nx * sp, sp * pick(D.up), p.nz * sp, pick(D.size) * dsz,
        varied(m.chunkC, rand(0.75, 1.2)), 0, shape, pick(D.life), m.bounce);
    }
  }

  /** Glass panes bursting along the facades as it comes down: bright falling glints and a few shards. */
  function glints(o, H, perim, fall, k) {
    const G = CO.glints, glass = materialByName('glass');
    const n = count(Math.min(G.max, G.per * perim * Math.sqrt(H / 100) * k) * em, 2);
    for (let i = 0; i < n; i++) {
      const p = outline(o, Math.random()), h = H * rand(0.1, 1), sp = G.speed * rand(0.3, 1);
      spark(p.x + p.nx * 2, ground(p.x, p.z) + h, p.z + p.nz * 2, p.nx * sp + rand(-20, 20), rand(-20, 60), p.nz * sp + rand(-20, 20),
        GLINT, rand(0.6, 1.4), pick(G.life), G.width, G.width * 0.4, G.gravity, 0.6, 0.02, ground(p.x, p.z) + 0.5, (1 - h / H) * fall * rand(0.6, 1));
    }
    for (let i = 0, s = Math.ceil(n / 6); i < s; i++) {
      const p = outline(o, Math.random()), sp = G.speed * rand(0.4, 1);
      debris.launch(p.x, ground(p.x, p.z) + H * rand(0.2, 0.9), p.z, ground(p.x, p.z), p.nx * sp, rand(0, 80), p.nz * sp, rand(1.5, 3.5),
        glass.chunkC, 0, SHAPE.shard, rand(3, 5), glass.bounce);
    }
  }

  /** Metal frames tearing: short spark showers at random points on the outline while it falls. */
  function metalSparks(o, H, fall) {
    const M = CO.sparks;
    for (let b = 0; b < M.bursts; b++) {
      const p = outline(o, Math.random()), gy = ground(p.x, p.z), h = H * rand(0.1, 0.9), delay = rand(0, fall);
      for (let i = 0, n = count(M.count * em, 2); i < n; i++) {
        const a = Math.random() * TAU, sp = M.speed * rand(0.3, 1);
        spark(p.x, gy + h, p.z, Math.cos(a) * sp * 0.6 + p.nx * sp * 0.5, rand(-0.2, 0.8) * sp, Math.sin(a) * sp * 0.6 + p.nz * sp * 0.5,
          METAL_SPARK, rand(0.7, 1.3), M.life * rand(0.6, 1.2), M.width, M.width * 0.3, 800, 1.2, 0.04, gy + 0.5, delay);
      }
      flash(p.x, gy + h, p.z, 6, METAL_SPARK, 1.2, 0.06, 1.3, delay);
    }
  }

  return function collapse(ev) {
    const m = materialOf(ev.kind, ev.style);
    const box = ev.hw > 0;
    const ext = box ? Math.hypot(ev.hw, ev.hh) : ev.r || 20;
    const perim = (box ? 4 * (ev.hw + ev.hh) : TAU * (ev.r || 20)) / 100;
    const H = Math.max(10, ev.height || 40), hk = Math.sqrt(H / 100);
    const S = clamp(0.5 * ext + 0.25 * H, 30, 260);
    const g = ground(ev.x, ev.y);
    const fall = CO.fall[0] + CO.fall[1] * H;
    const site = { m, ext, perim, H, hk, S, g, fall };
    dust(ev, site);
    rubble(ev, site);
    if (WINDOWED.has(ev.kind) || m.glints) glints(ev, H, perim, fall, m.glints ? 2 : 1);
    if (m.sparks) metalSparks(ev, H, fall);
    decals.add(ev.x, discGround(ev.x, ev.y, ext) + FX.decal.lift, ev.y, ext * CO.decal, DECAL.DUST, fx.now);
  };
}
