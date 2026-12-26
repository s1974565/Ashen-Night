// Storm lightning: a red danger ring on the ground while a strike gathers ('lightning' warn), then a branching bolt
// from the sky with re-strokes, a blinding ground flash that lights the whole scene, a scorch and sparks ('strike').
//
import { FX } from '../../config/index.js';
import { clamp, TAU } from '../../core/math.js';
import { rgb, rand, count } from './util.js';
import { MARK } from './marks.js';
import { DECAL } from './decals.js';

const L = FX.lightning;
const TG = FX.telegraph;
const SEG = 7; // ax, ay, az, bx, by, bz, weight

/** Brightness over a bolt's life: a first stroke, a dark gap, a re-stroke, then a fading glow. */
function strokes(t, life) {
  if (t < 0.06) return 1;
  if (t < 0.1) return 0.12;
  if (t < 0.17) return 0.85;
  if (t < 0.23) return 0.1;
  return 0.55 * clamp(1 - (t - 0.23) / Math.max(0.01, life - 0.23), 0, 1);
}

/** Lightning on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createStorm(fx, destruction) {
  const { streaks, marks, lights, ground, discGround, spark, transient } = fx;
  const C = { bolt: rgb(L.color), core: [1, 1, 1], danger: fx.C.danger, scorch: rgb(L.color, 1.5) };
  const warns = Array.from({ length: 8 }, () => ({ on: false, x: 0, y: 0, t: 0, total: 1, r: L.radius }));
  const bolts = Array.from({ length: L.maxBolts }, () => ({ on: false, t: 0, n: 0 }));
  const segs = new Float32Array(L.maxBolts * L.maxSegs * SEG);

  function addSeg(bi, b, ax, ay, az, bx, by, bz, w) {
    if (b.n >= L.maxSegs) return;
    const j = (bi * L.maxSegs + b.n++) * SEG;
    segs[j] = ax; segs[j + 1] = ay; segs[j + 2] = az; segs[j + 3] = bx; segs[j + 4] = by; segs[j + 5] = bz; segs[j + 6] = w;
  }

  /** A jagged channel from the sky to (x, g, z) with forks hanging off it. */
  function buildBolt(bi, b, x, z, g) {
    const H = L.height, J = L.jitter * H / L.segs;
    let px = x + rand(-1, 1) * L.lean * H, py = g + H, pz = z + rand(-1, 1) * L.lean * H;
    const sx = px, sz = pz;
    b.n = 0;
    const nodes = [];
    for (let i = 1; i <= L.segs; i++) {
      const q = i / L.segs, j = J * (1 - q * 0.6);
      const nx = i === L.segs ? x : sx + (x - sx) * q + rand(-1, 1) * j * 3, ny = g + H * (1 - q) + rand(-0.3, 0.3) * j;
      const nz = i === L.segs ? z : sz + (z - sz) * q + rand(-1, 1) * j * 3;
      addSeg(bi, b, px, py, pz, nx, Math.max(g, ny), nz, 1);
      nodes.push(nx, ny, nz);
      px = nx; py = ny; pz = nz;
    }
    for (let k = 0, nb = Math.round(rand(L.branches[0], L.branches[1])); k < nb; k++) {
      const i = Math.floor(rand(1, L.segs * 0.75)) * 3;
      let bx = nodes[i], by = nodes[i + 1], bz = nodes[i + 2];
      const a = Math.random() * TAU, len = L.branchLen * H * rand(0.5, 1), ns = Math.round(rand(L.branchSegs[0], L.branchSegs[1]));
      for (let s = 0; s < ns; s++) {
        const step = len / ns;
        const nx = bx + Math.cos(a) * step * 0.6 + rand(-1, 1) * J, nz = bz + Math.sin(a) * step * 0.6 + rand(-1, 1) * J;
        const ny = Math.max(ground(nx, nz) + 5, by - step * rand(0.5, 0.9));
        addSeg(bi, b, bx, by, bz, nx, ny, nz, 0.45 * (1 - s / ns) + 0.1);
        bx = nx; by = ny; bz = nz;
      }
    }
  }

  function warn(ev) {
    const w = warns.find((o) => !o.on) || warns[0];
    Object.assign(w, { on: true, x: ev.x, y: ev.y, t: 0, total: ev.t > 0 ? ev.t : 1, r: ev.r || L.radius });
  }

  function strike(ev) {
    const x = ev.x, z = ev.y, g = ground(x, z);
    for (const w of warns) if (w.on && (w.x - x) ** 2 + (w.y - z) ** 2 < (w.r * 2) ** 2) w.on = false;
    const bi = bolts.findIndex((o) => !o.on);
    const i = bi < 0 ? 0 : bi;
    const b = bolts[i];
    b.on = true; b.t = 0;
    buildBolt(i, b, x, z, g);
    const F = L.flash;
    fx.flash(x, g + 30, z, F.size, C.bolt, F.gain, 0.25, 1.6);
    lights.pulse(x, g + 120, z, L.color, F.light, F.reach, L.life);
    lights.pulse(x, g + 900, z, L.color, F.sky, F.skyReach, L.life * 0.8);
    transient('glow', x, z, g, F.glow, 0.9, C.bolt, F.glowAlpha);
    transient('shock', x, z, g, F.glow * 0.8, 0.5, C.bolt);
    fx.decals.add(x, discGround(x, z, L.scorch) + FX.decal.lift, z, L.scorch, DECAL.EMBER, fx.now);
    fx.sparkBurst(x, g + 4, z, count(L.sparks * fx.em, 8), L.sparkSpeed, C.bolt, 0.8, 1.1, 800, 0.05, g + 0.5, 0.5);
    fx.dustRing(x, z, g, L.dust[0], count(L.dust[1] * fx.em, 4), fx.blastDust(fx.surface(x, z)));
    fx.puff(x, g, z, count(3 * fx.em, 1), 40, fx.C.smoke, 3, 25, 0.6);
    const B = FX.burn.lightning;
    if (B.surfaces.includes(fx.surface(x, z)) && fx.map?.weather?.kind !== 'rain') destruction.burner(x, z, B.r, rand(B.life[0], B.life[1]));
  }

  function drawWarns(dt) {
    for (const w of warns) {
      if (!w.on) continue;
      w.t += dt;
      if (w.t > w.total + 0.3) { w.on = false; continue; }
      const prog = clamp(w.t / w.total, 0, 1), g = discGround(w.x, w.y, w.r);
      marks.add(MARK.DISC, w.x, g + TG.lift, w.y, 0, w.r, w.r, prog, C.danger, TG.alpha, Math.min(0.5, (TG.edge * 1.6) / w.r),
        TG.rimPulse * (1 + prog * 2), 1 / TG.hatch);
      if (Math.random() < L.warnSparks * dt * (0.3 + prog)) { // static crawling up from the ground
        const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * w.r * 0.6;
        spark(w.x + Math.cos(a) * d, g + 1, w.y + Math.sin(a) * d, rand(-10, 10), rand(80, 200), rand(-10, 10), C.bolt, 1.5, 0.35, 0.6, 0.2, -60, 1, 0.05, g);
      }
    }
  }

  function drawBolts(dt) {
    for (let bi = 0; bi < bolts.length; bi++) {
      const b = bolts[bi];
      if (!b.on) continue;
      b.t += dt;
      if (b.t >= L.life) { b.on = false; continue; }
      const k = strokes(b.t, L.life);
      for (let s = 0; s < b.n; s++) {
        const j = (bi * L.maxSegs + s) * SEG, w = segs[j + 6];
        streaks.add(segs[j], segs[j + 1], segs[j + 2], segs[j + 3], segs[j + 4], segs[j + 5], L.width * w, C.bolt, L.gain * k * w, 1);
        if (w > 0.9) streaks.add(segs[j], segs[j + 1], segs[j + 2], segs[j + 3], segs[j + 4], segs[j + 5], L.core, C.core, L.gain * k, 1);
      }
    }
  }

  return {
    handlers: { lightning: (ev) => { if (Number.isFinite(ev.x + ev.y)) (ev.phase === 'warn' ? warn : strike)(ev); } },
    draw(w, dt) {
      drawWarns(dt);
      drawBolts(dt);
    },
  };
}
