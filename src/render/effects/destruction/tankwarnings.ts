// Explosive tanks before they blow: a venting jet, hiss, a light that pulses faster and faster, and the danger mark of the coming blast.
import type { Point } from '../../../core/math.ts';
import type { Toolkit } from '../toolkit.ts';
import type { ObstacleIndex } from '../destruction.ts';
import type { Ev } from '../../types.ts';
import { FX } from '../../../config/index.ts';
import { clamp, TAU } from '../../../core/math.ts';
import { rgb, rand, pick, emits } from '../util.ts';
import { ventAngle } from '../../ventangle.ts';
import { MARK } from '../marks.ts';
import { createPool } from './pool.ts';

const TW = FX.tankWarn;
const TG = FX.telegraph;
const jetLook = TW.jet, HS = TW.hiss, PU = TW.pulse;
const JET = rgb(jetLook.color, 1.2), JET_CORE = rgb(jetLook.core), HISS = rgb(HS.color), WARN = rgb(PU.color, 3);

/** index: the map's obstacles by id (Map-like). Returns {tankWarn(ev), endNear(ev), drawWarns(dt)}. */
export function createTankWarnings(fx: Toolkit, index: ObstacleIndex) {
  const { em, ground, discGround, fireball, smokePuff, spark, marks, streaks, lights } = fx;
  const warns = createPool(TW.max, () => ({ id: -1, x: 0, y: 0, kind: '', total: 1, left: 1, r: 20, h: 40, a: 0, phase: 0, R: 100 }));

  function tankWarn(ev: Ev<'tankWarn'> & { radius?: number }) {
    if (!Number.isFinite(ev.x + ev.y)) return;
    const time = ev.t > 0 ? ev.t : 1;
    let warning = warns.items.find((it) => it.on && it.id === ev.id && ev.id !== undefined);
    if (!warning) {
      const obstacle = index.get(ev.id);
      warning = Object.assign(warns.take(), {
        id: ev.id, x: ev.x, y: ev.y, kind: ev.kind || obstacle?.kind || '', total: time, phase: 0,
        r: obstacle ? obstacle.r || Math.min(obstacle.hw!, obstacle.hh!) || 20 : 20, h: obstacle?.height || 50, a: ventAngle(ev.id),
        R: ev.radius || TW.radius[(ev.kind || obstacle?.kind) as keyof typeof TW.radius] || TW.radius.default,
      });
    }
    warning.left = time;
  }

  /** Ends the warnings of what a chain blast has just taken. */
  function endNear(ev: Point & { id?: number }) {
    for (const item of warns.items) if (item.on && (item.id === ev.id || (item.x - ev.x) ** 2 + (item.y - ev.y) ** 2 < 60 * 60)) item.on = false;
  }

  type Warning = typeof warns.items[number];
  function drawJet(warning: Warning, prog: number, gy: number, dt: number) {
    const ca = Math.cos(warning.a), sa = Math.sin(warning.a);
    const vx = warning.x + ca * warning.r, vz = warning.y + sa * warning.r, vy = gy + warning.h * TW.ventHeight;
    for (let slot = 0, count = emits(jetLook.perSec * dt * em * (0.5 + prog)); slot < count; slot++) {
      const sp = pick(jetLook.speed) * (0.7 + 0.5 * prog), scale = rand(-0.18, 0.18);
      fireball(vx, vy, vz, (ca - sa * scale) * sp, rand(-10, 40), (sa + ca * scale) * sp, JET, rand(0.8, 1.2),
        jetLook.size[0], jetLook.size[1] * (0.7 + prog), pick(jetLook.life), 40, 3, 0, gy);
      if (Math.random() < 0.3) {
        spark(vx, vy, vz, (ca - sa * scale) * sp * 1.3, rand(0, 60), (sa + ca * scale) * sp * 1.3, JET, 1.6, 0.25, 0.9, 0.3, 200, 1.5, 0.04, gy);
      }
    }
    const jl = jetLook.size[1] * (2 + 2 * prog) * (0.85 + 0.3 * Math.random()); // the white-hot core of the jet
    streaks.add(vx, vy, vz, vx + ca * jl, vy + jl * 0.08, vz + sa * jl, jetLook.coreWidth * (0.7 + 0.5 * prog), JET_CORE, 2.2, 0.4);
  }

  function drawHiss(warning: Warning, gy: number, dt: number) {
    for (let slot = 0, count = emits(HS.perSec * dt * em); slot < count; slot++) {
      const second = warning.a + Math.PI * 0.5 + rand(-0.6, 0.6), sp = HS.speed * rand(0.5, 1.2);
      smokePuff(warning.x + Math.cos(second) * warning.r, gy + warning.h * rand(0.3, 0.9), warning.y + Math.sin(second) * warning.r, Math.cos(second) * sp, rand(10, 40), Math.sin(second) * sp,
        HISS, HS.size[0], HS.size[1], pick(HS.life), 20, 3, 0, gy);
    }
  }

  function drawBeacon(warning: Warning, prog: number, gy: number, dt: number) {
    warning.phase += dt * (PU.from + (PU.to - PU.from) * prog * prog) * TAU;
    const on = Math.sin(warning.phase) > 0;
    lights.pulse(warning.x, gy + warning.h + 10, warning.y, PU.color, PU.light * (on ? 1 : 0.2) * (0.6 + 0.4 * prog), PU.reach, 0.12, warning);
    streaks.glow(warning.x, gy + warning.h + 3, warning.y, PU.beacon * (on ? 1 : 0.6), WARN, on ? 2.5 : 0.4);
  }

  /** Venting jet, hiss, pulsing light that quickens toward the blast, and the red danger disc of the coming blast. */
  function drawWarns(dt: number) {
    for (const item of warns.items) {
      if (!item.on) continue;
      item.left -= dt;
      if (item.left < -0.3) { item.on = false; continue; }
      const prog = clamp(1 - item.left / item.total, 0, 1);
      const floor = discGround(item.x, item.y, item.R);
      marks.add(MARK.DISC, item.x, floor + TG.lift, item.y, 0, item.R, item.R, prog, fx.C.danger, TG.alpha,
        Math.min(0.5, (TG.edge * 1.6) / item.R), TG.rimPulse * (1 + prog * 2), 1 / TG.hatch);
      const gy = ground(item.x, item.y);
      drawJet(item, prog, gy, dt);
      drawHiss(item, gy, dt);
      drawBeacon(item, prog, gy, dt);
    }
  }

  return { tankWarn, endNear, drawWarns };
}
