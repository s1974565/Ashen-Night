// Particle helpers on the ring buffers (particles.ts): what the effect modules emit fire, smoke, sparks, dust and ripples with.
import type { Color, Dust } from './toolkit.ts';
import type { Ring } from './particles.ts';
import { FX } from '../../config/index.ts';
import { TAU, clamp } from '../../core/math.ts';
import { rand, pick, NO_FLOOR } from './util.ts';

type ParticlePools = Record<'fire' | 'smoke' | 'splash' | 'sparks' | 'ripples', Ring>;

const emitLook = FX.emit;

export function createEmitters({ fire, smoke, splash, sparks, ripples }: ParticlePools) {
  /** Billowing fire sprite: half-size s0 → s1, rising with terminal speed rise; stretch makes it a taller flame. */
  function fireball(
    posX: number, posY: number, posZ: number, vx: number, vy: number, vz: number, color: Color, gain: number,
    s0: number, s1: number, life: number, rise: number, drag: number, delay: number, floor: number, stretch = 0
  ) {
    fire.emit(posX, posY, posZ, vx, vy, vz, color[0] * gain, color[1] * gain, color[2] * gain, 0, s0, s1, -rise * drag, drag, life, delay, rand(0, TAU),
      rand(-emitLook.fireSpin, emitLook.fireSpin), floor, stretch);
  }
  /**
   * Lit smoke sprite; heat 0..1 makes it glow fire-orange early in life; grav (> 0 falls) overrides the rise; opacity 0..1
   * thins it (haze); stretch makes it taller (thrown dirt, water columns). Opacity and heat share one attribute (see SMOKE_FRAG).
   */
  const puffOn = (ring: Ring) => (
    posX: number, posY: number, posZ: number, vx: number, vy: number, vz: number, color: Color, s0: number,
    s1: number, life: number, rise: number, drag: number, delay: number, floor: number, heat = 0,
    grav: number | null = null, opacity = 1, stretch = 0
  ) => {
    const packed = Math.round(clamp(opacity, 0, 1) * 255) + clamp(heat, 0, 0.99);
    ring.emit(posX, posY, posZ, vx, vy, vz, color[0], color[1], color[2], packed, s0, s1, grav ?? -rise * drag, drag, life, delay, rand(0, TAU),
      rand(-emitLook.smokeSpin, emitLook.smokeSpin), floor, stretch);
  };
  const smokePuff = puffOn(smoke);
  /** The same for what lives a second or two (droplets, thrown dirt): a pool of its own, so that a firefight never eats up the smoke. */
  const droplet = puffOn(splash);
  /** Hot streak (trail seconds of motion blur), width w0 → w1, cooling as it dies (hold 1: it keeps its colour); clamped above floor. */
  function spark(
    posX: number, posY: number, posZ: number, vx: number, vy: number, vz: number, color: Color, gain: number,
    life: number, w0: number, w1: number, grav: number, drag: number, trail: number, floor?: number, delay = 0,
    hold = 0
  ) {
    if (floor === undefined) return; // As in particles.emit, a streak without a floor is discarded.
    sparks.emit(posX, posY, posZ, vx, vy, vz, color[0] * gain, color[1] * gain, color[2] * gain, trail, w0, w1, grav, drag, life, delay, 0, 0, floor, hold);
  }
  /** Burst of n sparks from (x,y,z), mostly upward. */
  function sparkBurst(
    posX: number, posY: number, posZ: number, count: number, speed: number, color: Color, life: number,
    width: number, grav = 700, trail = 0.04, floor = NO_FLOOR, up = 0.3
  ) {
    const burstLook = emitLook.burst;
    for (let index = 0; index < count; index++) {
      const angle = Math.random() * TAU, lifespan = pick(burstLook.lift) + up, sp = speed * pick(burstLook.speed);
      const height = Math.sqrt(Math.max(0, 1 - Math.min(1, lifespan * lifespan)));
      spark(posX, posY, posZ, Math.cos(angle) * sp * height, lifespan * sp, Math.sin(angle) * sp * height, color, pick(burstLook.gain), life * pick(burstLook.life),
        width, width * burstLook.thin, grav, burstLook.drag, trail, floor);
    }
  }
  /** Flash: a zero-velocity glow that grows from size to size × grow. */
  const flash = (
    posX: number, posY: number, posZ: number, size: number, color: Color, gain: number, life: number, grow = 1.3,
    delay = 0
  ) => spark(posX, posY, posZ, 0, 0, 0, color, gain, life, size, size * grow, 0, 0, 0, NO_FLOOR, delay);
  /** Simple smoke puffs around a point. */
  function puff(posX: number, posY: number, posZ: number, count: number, radius: number, color: Color, life: number, rise = 20, heat = 0) {
    const puffLook = emitLook.puff;
    for (let index = 0; index < count; index++) {
      const angle = Math.random() * TAU, distance = Math.random() * radius * puffLook.scatter;
      smokePuff(posX + Math.cos(angle) * distance, posY + radius * puffLook.height, posZ + Math.sin(angle) * distance, Math.cos(angle) * pick(puffLook.speed), rise * pick(puffLook.rise), Math.sin(angle) * pick(puffLook.speed),
        color, radius * puffLook.size[0], radius * puffLook.size[1], life * pick(puffLook.life), rise, puffLook.drag, pick(puffLook.delay), posY, heat);
    }
  }
  /** Ground-hugging dust thrown outward from (x, z) in a dust style {speed, size, life, drag, c}. */
  function dustRing(posX: number, posZ: number, posY: number, radius: number, count: number, st: Dust) {
    const dustRingLook = emitLook.dustRing;
    for (let index = 0; index < count; index++) {
      const angle = (index / count) * TAU + Math.random() * dustRingLook.jitter, sp = radius * st.speed * pick(dustRingLook.speed);
      smokePuff(posX + Math.cos(angle) * radius * dustRingLook.from, posY + radius * dustRingLook.height, posZ + Math.sin(angle) * radius * dustRingLook.from, Math.cos(angle) * sp, pick(dustRingLook.up), Math.sin(angle) * sp,
        st.c, radius * st.size[0], radius * st.size[1], pick(st.life), dustRingLook.rise, st.drag, 0, posY);
    }
  }
  /** Flat ring on water/ground at three (x, y, z): radius r0 → r1 over life, colour c × alpha a, band width, drift. */
  function ripple(posX: number, posY: number, posZ: number, r0: number, r1: number, life: number, color: Color, opacity: number, band = 0.18, delay = 0, vx = 0, vz = 0) {
    ripples.emit(posX, posY, posZ, vx, 0, vz, color[0], color[1], color[2], opacity, r0, r1, 0, 0, life, delay, 0, 0, 0, band);
  }
  return { fireball, smokePuff, droplet, spark, sparkBurst, flash, puff, dustRing, ripple };
}
