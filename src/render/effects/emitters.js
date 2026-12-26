// Particle helpers on the ring buffers (particles.js): what the effect modules emit fire, smoke, sparks, dust and ripples with.
import { FX } from '../../config/index.js';
import { TAU, clamp } from '../../core/math.js';
import { rand, pick, NO_FLOOR } from './util.js';

const E = FX.emit;

export function createEmitters({ fire, smoke, splash, sparks, ripples }) {
  /** Billowing fire sprite: half-size s0 → s1, rising with terminal speed rise; stretch makes it a taller flame. */
  function fireball(x, y, z, vx, vy, vz, c, k, s0, s1, life, rise, drag, delay, floor, stretch = 0) {
    fire.emit(x, y, z, vx, vy, vz, c[0] * k, c[1] * k, c[2] * k, 0, s0, s1, -rise * drag, drag, life, delay, rand(0, TAU),
      rand(-E.fireSpin, E.fireSpin), floor, stretch);
  }
  /**
   * Lit smoke sprite; heat 0..1 makes it glow fire-orange early in life; grav (> 0 falls) overrides the rise; opacity 0..1
   * thins it (haze); stretch makes it taller (thrown dirt, water columns). Opacity and heat share one attribute (see SMOKE_FRAG).
   */
  const puffOn = (ring) => (x, y, z, vx, vy, vz, c, s0, s1, life, rise, drag, delay, floor, heat = 0, grav = null, opacity = 1, stretch = 0) => {
    const w = Math.round(clamp(opacity, 0, 1) * 255) + clamp(heat, 0, 0.99);
    ring.emit(x, y, z, vx, vy, vz, c[0], c[1], c[2], w, s0, s1, grav ?? -rise * drag, drag, life, delay, rand(0, TAU),
      rand(-E.smokeSpin, E.smokeSpin), floor, stretch);
  };
  const smokePuff = puffOn(smoke);
  /** The same for what lives a second or two (droplets, thrown dirt): a pool of its own, so that a firefight never eats up the smoke. */
  const droplet = puffOn(splash);
  /** Hot streak (trail seconds of motion blur), width w0 → w1, cooling as it dies (hold 1: it keeps its colour); clamped above floor. */
  function spark(x, y, z, vx, vy, vz, c, k, life, w0, w1, grav, drag, trail, floor, delay = 0, hold = 0) {
    sparks.emit(x, y, z, vx, vy, vz, c[0] * k, c[1] * k, c[2] * k, trail, w0, w1, grav, drag, life, delay, 0, 0, floor, hold);
  }
  /** Burst of n sparks from (x,y,z), mostly upward. */
  function sparkBurst(x, y, z, n, speed, c, life, width, grav = 700, trail = 0.04, floor = NO_FLOOR, up = 0.3) {
    const B = E.burst;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, u = pick(B.lift) + up, sp = speed * pick(B.speed);
      const h = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u)));
      spark(x, y, z, Math.cos(a) * sp * h, u * sp, Math.sin(a) * sp * h, c, pick(B.gain), life * pick(B.life),
        width, width * B.thin, grav, B.drag, trail, floor);
    }
  }
  /** Flash: a zero-velocity glow that grows from size to size × grow. */
  const flash = (x, y, z, size, c, k, life, grow = 1.3, delay = 0) => spark(x, y, z, 0, 0, 0, c, k, life, size, size * grow, 0, 0, 0, NO_FLOOR, delay);
  /** Simple smoke puffs around a point. */
  function puff(x, y, z, n, r, c, life, rise = 20, heat = 0) {
    const P = E.puff;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, d = Math.random() * r * P.scatter;
      smokePuff(x + Math.cos(a) * d, y + r * P.height, z + Math.sin(a) * d, Math.cos(a) * pick(P.speed), rise * pick(P.rise), Math.sin(a) * pick(P.speed),
        c, r * P.size[0], r * P.size[1], life * pick(P.life), rise, P.drag, pick(P.delay), y, heat);
    }
  }
  /** Ground-hugging dust thrown outward from (x, z) in a dust style {speed, size, life, drag, c}. */
  function dustRing(x, z, y, r, n, st) {
    const D = E.dustRing;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + Math.random() * D.jitter, sp = r * st.speed * pick(D.speed);
      smokePuff(x + Math.cos(a) * r * D.from, y + r * D.height, z + Math.sin(a) * r * D.from, Math.cos(a) * sp, pick(D.up), Math.sin(a) * sp,
        st.c, r * st.size[0], r * st.size[1], pick(st.life), D.rise, st.drag, 0, y);
    }
  }
  /** Flat ring on water/ground at three (x, y, z): radius r0 → r1 over life, colour c × alpha a, band width, drift. */
  function ripple(x, y, z, r0, r1, life, c, a, band = 0.18, delay = 0, vx = 0, vz = 0) {
    ripples.emit(x, y, z, vx, 0, vz, c[0], c[1], c[2], a, r0, r1, 0, 0, life, delay, 0, 0, 0, band);
  }
  return { fireball, smokePuff, droplet, spark, sparkBurst, flash, puff, dustRing, ripple };
}
