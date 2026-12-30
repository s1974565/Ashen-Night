// Short-lived visuals drawn into the per-frame batches until they expire: shockwaves, shell trails, rails, domes, gun
// runs, ground glows.
import type { Streaks } from './streaks.ts';
import type { Color } from './toolkit.ts';
import { FX } from '../../config/index.ts';
import { MARK } from './marks.ts';
import { DOME } from './domes.ts';

interface TransientBatches {
  streaks: Streaks;
  tracers: Streaks;
  marks: ReturnType<typeof import('./marks.ts').createMarks>;
  domes: ReturnType<typeof import('./domes.ts').createDomes>;
}
interface Transient {
  on: boolean; kind: keyof ReturnType<typeof createDraws>; x: number; y: number; z: number;
  r: number; t: number; life: number; c: Color; dx: number; dz: number;
}

const transientLook = FX.transient;
const LIFT = FX.telegraph.lift;
const WHITE = [1, 1, 1];

/** Draws of one transient o at age share k; left = 1 − k. The meaning of r, dx and dz is each kind's own. */
const createDraws = ({ streaks, tracers, marks, domes }: TransientBatches) => ({
  /** Ring growing to r; dx scales its brightness. */
  shock(effect: Transient, gain: number, left: number) {
    const shockLook = transientLook.shock, radius = effect.r * (shockLook.from + (1 - shockLook.from) * Math.sqrt(gain));
    marks.add(MARK.RING, effect.x, effect.y + LIFT, effect.z, 0, radius, radius, 1, effect.c, FX.explosion.shock.gain * (effect.dx || 1) * left * left, shockLook.edge);
  },
  shockDome(effect: Transient, gain: number, left: number) {
    const shockDomeLook = transientLook.shockDome, radius = effect.r * (shockDomeLook.from + (1 - shockDomeLook.from) * Math.sqrt(gain));
    domes.add(effect.x, effect.y, effect.z, radius, radius * shockDomeLook.height, effect.c, FX.explosion.shock.domeGain * left * left, DOME.SHOCK);
  },
  /** Trail of a shell that came down r high, leaning by (dx, dz). */
  shell(effect: Transient, gain: number, left: number) {
    const shellStreakLook = FX.strike.shellStreak;
    streaks.add(
      effect.x + effect.dx * effect.r, effect.y + effect.r, effect.z + effect.dz * effect.r, effect.x, effect.y,
      effect.z, shellStreakLook.width * (1 - gain * 0.5), effect.c, shellStreakLook.intensity * left, 0
    );
  },
  /** The rail shot's beam from (dx, r, dz). */
  rail(effect: Transient, gain: number, left: number) {
    const railLook = FX.strike.rail, railEffect = transientLook.rail;
    tracers.add(effect.dx, effect.r, effect.dz, effect.x, effect.y, effect.z, railLook.width * (railEffect.widen + gain), effect.c, railLook.intensity * left * left, railEffect.tail);
    tracers.add(effect.dx, effect.r, effect.dz, effect.x, effect.y, effect.z, railLook.core * left, WHITE, railLook.intensity * railEffect.coreGain * left, railEffect.coreTail);
  },
  /** The air it tore through, glowing out along the same way. */
  railWake(effect: Transient, gain: number, left: number) {
    const railWakeLook = transientLook.railWake, width = FX.strike.rail.width * (railWakeLook.from + (railWakeLook.to - railWakeLook.from) * Math.sqrt(gain));
    tracers.add(effect.dx, effect.r, effect.dz, effect.x, effect.y, effect.z, width, effect.c, railWakeLook.gain * left * left * left, railWakeLook.tail);
  },
  /** A ring growing to r around a way that leans by (dx, dz) per unit up, square to it. */
  railRing(effect: Transient, gain: number, left: number) {
    const railRingLook = transientLook.railRing, radius = effect.r * (railRingLook.from + (1 - railRingLook.from) * Math.sqrt(gain)), segments = railRingLook.segments;
    for (let index = 0; index < segments; index++) {
      const angle = (index / segments) * Math.PI * 2, second = ((index + 1) / segments) * Math.PI * 2;
      const ax = Math.cos(angle) * radius, az = Math.sin(angle) * radius, bx = Math.cos(second) * radius, bz = Math.sin(second) * radius;
      tracers.add(
        effect.x + ax, effect.y - ax * effect.dx - az * effect.dz, effect.z + az, effect.x + bx,
        effect.y - bx * effect.dx - bz * effect.dz, effect.z + bz, railRingLook.width * left, effect.c,
        railRingLook.gain * left, 1
      );
    }
  },
  /** Tracer from (dx, r, dz). */
  line(effect: Transient, gain: number, left: number) {
    const lineLook = transientLook.line;
    streaks.add(effect.dx, effect.r, effect.dz, effect.x, effect.y, effect.z, lineLook.width, effect.c, lineLook.gain * left, lineLook.tail);
  },
  dome(effect: Transient, gain: number, left: number) {
    const domeLook = transientLook.dome, grow = domeLook.from + (1 - domeLook.from) * gain;
    domes.add(effect.x, effect.y, effect.z, effect.r * grow, effect.r * domeLook.height * grow, effect.c, domeLook.gain * left, DOME.CRACKLE, effect.x);
  },
  /** Ground glow of brightness dx. */
  glow(effect: Transient, gain: number, left: number) {
    marks.add(MARK.GLOW, effect.x, effect.y + LIFT, effect.z, 0, effect.r, effect.r, 0, effect.c, effect.dx * left * left, 0, 0);
  },
});

export function createTransients(batches: TransientBatches) {
  const draws = createDraws(batches);
  const pool: Transient[] = [];
  let head = 0;
  return {
    /** Start a transient at sim (x, z) with ground height y. */
    start(kind: keyof typeof draws, posX: number, posZ: number, posY: number, radius: number, life: number, color: Color, dx = 0, dz = 0) {
      if (!Number.isFinite(posX + posY + posZ + radius + life + dx + dz) || life <= 0) return;
      pool[head] = Object.assign(pool[head] ?? {}, {
        on: true, kind, x: posX, y: posY, z: posZ, r: radius, t: 0, life, c: color, dx, dz,
      });
      head = (head + 1) % transientLook.max;
    },
    draw(dt: number) {
      for (const effect of pool) {
        if (!effect.on) continue;
        effect.t += dt;
        const gain = effect.t / effect.life;
        if (gain >= 1) effect.on = false;
        else draws[effect.kind](effect, gain, 1 - gain);
      }
    },
  };
}
