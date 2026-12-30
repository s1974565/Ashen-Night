// The layered blast every explosion is drawn with, and how a crowd of them is thinned out.
import { STRIKES, VISUALS, FX } from '../../../config/index.js';
import { clamp, TAU } from '../../../core/math.js';
import { rand, pick, memo, count, WET, emits } from '../util.js';
import { createFountain, earthOf } from './fountain.js';
import { resolveSource } from './style.js';

const X = FX.explosion;

/** Rounded count of at least `min`, but none at all where the source wants none. */
const some = (n, min) => (n > 0 ? count(n, min) : 0);

/** Blasts on the shared toolkit, C: palette of combat.js. Returns explosion(x, z, radius, big, source, lift). */
export function createBlast(fx, C) {
  const { em, ground, fireball, smokePuff, droplet, spark, flash, dustRing, transient, debris, lights, varied } = fx;
  const fountain = createFountain(fx);
  const blastStyle = memo((source) => resolveSource(source, STRIKES[source]?.color));
  /** Ground under a blast: its surface name, whether it is water, and its dust, clod, ejecta and fountain colours. */
  const groundLook = memo((name) => {
    const dust = fx.surfaceDust(name);
    return {
      name, wet: WET.has(name), dust, clod: dust.map((v) => v * FX.debris.clod), eject: dust.map((v) => v * X.ejecta.tint), earth: earthOf(dust),
    };
  });

  let crowd = 0, crowdAt = 0;
  /** How crowded with blasts the view has been in the last moments; adds a blast of radius R, `far` from the camera, that counts for `share` of one. */
  function joinCrowd(R, far, share) {
    const K = X.crowd;
    crowd *= Math.exp(-Math.max(0, fx.now - crowdAt) / K.settle);
    crowdAt = fx.now;
    const before = crowd;
    crowd += share * clamp((R * K.reach) / Math.max(R, far), 0, 1);
    return before;
  }

  /**
   * The blast being drawn, shared by its layers (a scratch record). x, z: sim position; y0: ground; yc: its centre's height; R: drawn radius;
   * k: count multiplier; soot: the same for smoke; o: style of its source; gl: look of the ground; dim: how bright it may flash.
   */
  const B = { x: 0, z: 0, y0: 0, yc: 0, R: 0, k: 0, soot: 0, huge: false, dim: 1, o: null, gl: null };

  function flashes({ x, z, yc, R, huge, dim, o }) {
    const F = X.flash;
    const glow = dim * o.glow;
    flash(x, yc + R * 0.25, z, R * F.size, o.flash, F.gain * glow, F.life);
    flash(x, yc + R * 0.35, z, R * F.halo, o.flash, F.haloGain * glow, F.haloLife, 1.5);
    lights.pulse(x, yc + VISUALS.lights.height + R * 0.3, z, o.light, X.light.intensity * (huge ? 1.5 : 1) * glow,
      R * X.light.distance, X.light.life * (huge ? 1.6 : 1));
  }

  function flames({ x, z, y0, yc, R, k, huge, o }) {
    const N = X.counts;
    const FB = X.fire;
    for (let i = 0, n = some(N.fireballs * k * o.fire, 3); i < n; i++) {
      const a = Math.random() * TAU, u = Math.random(), h = Math.sqrt(1 - u * u), sp = R * pick(FB.speed);
      const ox = Math.cos(a) * h, oz = Math.sin(a) * h;
      fireball(x + ox * R * FB.spread, yc + R * (0.12 + 0.2 * u), z + oz * R * FB.spread, ox * sp, u * sp * 0.7, oz * sp,
        o.fire3, rand(0.8, 1.25), R * FB.size[0] * rand(0.7, 1.2), R * FB.size[1] * rand(0.75, 1.15), pick(FB.life) * (huge ? 1.25 : 1),
        R * FB.rise, FB.drag, rand(0, 0.03), y0);
    }
  }

  /** The stem of fire under a large one. */
  function fireColumn({ x, z, y0, yc, R, k, o }) {
    const CF = X.columnFire;
    for (let i = 0, n = count(X.counts.column * k * o.fire * o.column, 1); i < n; i++) {
      const q = i / Math.max(1, n - 1);
      fireball(x + rand(-0.15, 0.15) * R, yc + R * 0.3, z + rand(-0.15, 0.15) * R, rand(-0.2, 0.2) * R, R * CF.rise * (0.6 + q), rand(-0.2, 0.2) * R,
        o.fire3, rand(0.8, 1.1), R * CF.size[0], R * CF.size[1] * (1.2 - q * 0.4), pick(CF.life), R * 0.3, 1.6, CF.delay * q * 3, y0);
    }
  }

  function sparksAndEmbers({ x, z, y0, yc, R, k, o }) {
    const N = X.counts;
    const SK = X.spark, EB = X.ember;
    for (let i = 0, n = some(N.sparks * k * o.sparks, 4); i < n; i++) {
      const a = Math.random() * TAU, u = rand(0.05, 1), h = Math.sqrt(1 - u * u), sp = R * pick(SK.speed);
      spark(x, yc + R * 0.15, z, Math.cos(a) * h * sp, u * sp, Math.sin(a) * h * sp, o.spark, rand(0.6, 1.3), pick(SK.life),
        SK.width * rand(0.6, 1.3), SK.width * 0.25, SK.gravity, SK.drag, SK.trail, y0 + 0.5, 0, o.hold);
    }
    for (let i = 0, n = some(N.embers * k * o.sparks, 2); i < n; i++) {
      const a = Math.random() * TAU, sp = R * pick(EB.speed);
      spark(x + rand(-0.3, 0.3) * R, yc + R * rand(0.2, 0.6), z + rand(-0.3, 0.3) * R, Math.cos(a) * sp * 0.6, sp, Math.sin(a) * sp * 0.6,
        o.ember, rand(0.6, 1.2), pick(EB.life), EB.width, EB.width * 0.5, EB.gravity, EB.drag, EB.trail, y0 + 0.5, rand(0, 0.3), o.hold);
    }
  }

  function smokeOf({ x, z, y0, yc, R, soot, huge, o }) {
    const N = X.counts;
    const SMK = X.smoke;
    for (let i = 0, n = emits(N.smoke * soot); i < n; i++) { // soot rolling out of the fireball as it burns out
      const a = Math.random() * TAU, d = Math.random(), sp = R * SMK.speed * rand(0.4, 1);
      smokePuff(x + Math.cos(a) * d * R * 0.35, yc + R * rand(0.15, 0.5), z + Math.sin(a) * d * R * 0.35, Math.cos(a) * sp, R * 0.25, Math.sin(a) * sp,
        o.soot, R * SMK.size[0], R * SMK.size[1] * rand(0.8, 1.2), pick(SMK.life) * o.linger, R * SMK.rise * rand(0.6, 1.3), 1.3,
        pick(SMK.delay), y0, SMK.heat, null, o.thin);
    }
    if (huge && o.column) {
      const SC = X.smokeColumn;
      for (let i = 0, n = emits(N.smokeColumn * soot * o.column); i < n; i++) {
        smokePuff(x + rand(-0.2, 0.2) * R, yc + R * 0.5, z + rand(-0.2, 0.2) * R, rand(-0.15, 0.15) * R, R * SC.rise, rand(-0.15, 0.15) * R,
          o.soot, R * SC.size[0], R * SC.size[1] * rand(0.8, 1.2), pick(SC.life) * o.linger, R * SC.rise * rand(0.7, 1.2), 0.9,
          pick(SC.delay), y0, SC.heat, null, o.thin);
      }
    }
  }

  /** The dirt crown: tall clumps of earth thrown up in a cone that fall back, and a mist of fine dust above them. */
  function ejecta(x, z, y0, R, k, gl) {
    const E = X.ejecta;
    for (let i = 0, n = count(X.counts.ejecta * k); i < n; i++) {
      const a = (i / Math.max(1, n)) * TAU + rand(-0.3, 0.3), h = E.cone * rand(0.25, 1), v = Math.sqrt(1 - h * h);
      const sp = Math.sqrt(2 * E.gravity * R * pick(E.height)) / v; // climbs about height × R
      const s = R * pick(E.size);
      droplet(x + Math.cos(a) * R * 0.1, y0 + 2, z + Math.sin(a) * R * 0.1, Math.cos(a) * h * sp, v * sp, Math.sin(a) * h * sp,
        varied(gl.eject, rand(0.7, 1.15)), s * 0.6, s * rand(1.2, 1.8), pick(E.life), 0, 0.3, rand(0, 0.03), y0, 0, E.gravity, 1, E.stretch);
    }
    for (let i = 0, n = count(X.counts.ejecta * k * E.mist); i < n; i++) {
      const a = Math.random() * TAU, d = rand(0.1, 0.4) * R;
      smokePuff(x + Math.cos(a) * d, y0 + R * rand(0.3, 0.8), z + Math.sin(a) * d, Math.cos(a) * R * 0.3, R * rand(0.2, 0.6), Math.sin(a) * R * 0.3,
        gl.dust, R * 0.2, R * rand(0.5, 0.8), rand(2.5, 4), 8, 1.4, rand(0.08, 0.2), y0);
    }
  }

  /** Thin haze left hanging over a blast site, drifting downwind (n may be fractional). */
  function haze(x, z, yc, R, n, c) {
    const HZ = X.haze, [wx, wz] = fx.wind();
    for (let i = 0, m = emits(n); i < m; i++) {
      const a = Math.random() * TAU, d = rand(0, 0.5) * R, s = R * pick(HZ.size);
      smokePuff(x + Math.cos(a) * d, yc + s * 0.35, z + Math.sin(a) * d, wx * HZ.wind, HZ.rise, wz * HZ.wind, c, s * 0.6, s,
        pick(HZ.life), HZ.rise, 0.05, pick(HZ.delay), yc, 0, null, HZ.opacity);
    }
  }

  function clods({ x, z, y0, R, k, o, gl }) {
    for (let i = 0, n = count(X.counts.debris * k * o.debris); i < n; i++) {
      const c = gl.wet || i % 3 === 0 ? C.rock : gl.clod;
      debris.spawn(x, y0 + 5, z, y0, FX.debris.speed * rand(1, 1.8) * Math.sqrt(R / 100), rand(1.5, FX.debris.maxSize) * Math.min(1.6, R / 80),
        varied(c, rand(0.75, 1.2)), Math.random() < X.trailShare);
    }
  }

  let turn = 0; // of the small blasts, one after another

  /** One of hundreds of small blasts at once (X.pop): a spark of fire, and the earth it throws up. */
  function pop(x, z, radius, o, lift) {
    const K = X.pop, far = Math.hypot(x - fx.camPos.x, z - fx.camPos.z), distant = far > K.far;
    turn++;
    if (distant && turn % 2) return;
    const R = radius * pick(K.vary) * (distant ? K.more : 1), y0 = ground(x, z), y = y0 + lift, { fire: F, dirt: E, dust: D } = K;
    const dim = clamp(far / (R * X.crowd.near), X.crowd.floor, 1) / (1 + joinCrowd(R, far, o.crowd) * X.crowd.flash);
    flash(x, y + R * 0.3, z, R * K.flash[0], o.flash, K.flash[1] * dim, K.flash[2]);
    for (let i = emits(F.count * em); i > 0; i--) {
      const a = Math.random() * TAU, sp = R * pick(F.speed);
      fireball(x, y + R * 0.2, z, Math.cos(a) * sp * 0.6, sp, Math.sin(a) * sp * 0.6, o.fire3, rand(0.7, 1.1), R * F.size[0], R * F.size[1], pick(F.life), R * 0.5, 4, 0, y);
    }
    for (let i = emits(K.sparks * em); i > 0; i--) {
      const a = Math.random() * TAU, sp = R * pick(X.spark.speed);
      spark(x, y + 2, z, Math.cos(a) * sp * 0.7, sp * rand(0.4, 1), Math.sin(a) * sp * 0.7, o.spark, rand(0.6, 1.2), pick(X.spark.life), X.spark.width, 0.2, X.spark.gravity, X.spark.drag, X.spark.trail, y + 0.5, 0, o.hold);
    }
    if (turn % K.lit === 0) lights.pulse(x, y + VISUALS.lights.height, z, o.light, K.light, R * X.light.distance * 2, X.light.life);
    if (lift > R) return; // up on a hull there is no earth to throw
    const gl = groundLook(fx.surface(x, z));
    for (let i = emits(E.count * em); i > 0; i--) {
      const a = Math.random() * TAU, h = X.ejecta.cone * Math.random(), v = Math.sqrt(2 * X.ejecta.gravity * R * pick(E.height)), s = R * pick(E.size);
      droplet(x, y0 + 2, z, Math.cos(a) * h * v, v, Math.sin(a) * h * v, varied(gl.eject, rand(0.7, 1.15)), s, s * 1.7, pick(E.life), 0, 0.3, 0, y0, 0, X.ejecta.gravity, 1, X.ejecta.stretch);
    }
    for (let i = emits(D.count * em); i > 0; i--) {
      const a = Math.random() * TAU;
      smokePuff(x, y0 + R * 0.4, z, Math.cos(a) * R * 0.7, R * rand(0.5, 1.3), Math.sin(a) * R * 0.7, gl.dust, R * D.size[0], R * D.size[1] * rand(0.8, 1.2), pick(D.life), 6, 1.6, rand(0, 0.05), y0, 0, null, D.opacity);
    }
  }

  /**
   * Layered blast at sim (x, z): a short white-hot flash and light, a fireball (+ stem) that burns out into soot, fast
   * fragments and embers, billowing lit smoke (+ column), a dirt crown and dust skirt in the ground's colours, clods,
   * a faint shock ring and the haze that lingers after.
   */
  return function explosion(x, z, radius, big, source, lift = 0) {
    if (!Number.isFinite(x + z + radius + lift) || radius <= 0) return;
    const o = blastStyle(source);
    if (o.pops) return pop(x, z, radius, o, lift);
    const R = radius * o.scale;
    const y0 = ground(x, z);
    const K = X.crowd, far = Math.hypot(x - fx.camPos.x, z - fx.camPos.z), crowded = joinCrowd(R, far, o.crowd);
    const k = ((R / 100) * em) / (1 + crowded * K.count);
    const huge = big || R >= X.bigRadius;
    const gl = groundLook(o.ground ?? fx.surface(x, z));
    B.x = x; B.z = z; B.y0 = y0; B.yc = y0 + lift;
    B.R = R; B.k = k; B.huge = huge; B.o = o; B.gl = gl;
    B.soot = ((R / 100) * em * o.smoke) / (1 + crowded * K.smoke);
    B.dim = clamp(far / (R * K.near), K.floor, 1) / (1 + crowded * K.flash);
    if (o.glow) flashes(B);
    flames(B);
    if (huge && o.column && o.fire) fireColumn(B);
    sparksAndEmbers(B);
    smokeOf(B);
    if (!gl.wet && lift < R * 0.3) {
      ejecta(x, z, y0, R, k * o.ejecta, gl);
      if (o.fountain) fountain(x, z, y0, R, o.fountain, gl.earth, em / (1 + crowded * K.fountain));
    }
    if (lift < R) dustRing(x, z, y0, R * 0.6, count(X.counts.dust * Math.sqrt(k) * o.dust, 3), fx.blastDust(gl.name));
    if (lift < R) clods(B);
    haze(x, z, B.yc, R, (X.counts.haze * fx.Q.haze * o.haze * em) / (1 + crowded * K.smoke), gl.dust);
    if (huge && lift < R) transient('shock', x, z, y0, radius, X.shock.life, C.ring, X.shock.blast / X.shock.gain);
  };
}
