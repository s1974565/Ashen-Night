// Explosive tanks before they blow: a venting jet, hiss, a light that pulses faster and faster, and the danger mark of the coming blast.
import { FX } from '../../../config/index.js';
import { clamp, TAU } from '../../../core/math.js';
import { rgb, rand, pick, emits } from '../util.js';
import { ventAngle } from '../../ventangle.js';
import { MARK } from '../marks.js';
import { createPool } from './pool.js';

const TW = FX.tankWarn;
const TG = FX.telegraph;
const J = TW.jet, HS = TW.hiss, PU = TW.pulse;
const JET = rgb(J.color, 1.2), JET_CORE = rgb(J.core), HISS = rgb(HS.color), WARN = rgb(PU.color, 3);

/** index: the map's obstacles by id (Map-like). Returns {tankWarn(ev), endNear(ev), drawWarns(dt)}. */
export function createTankWarnings(fx, index) {
  const { em, ground, discGround, fireball, smokePuff, spark, marks, streaks, lights } = fx;
  const warns = createPool(TW.max, () => ({ id: -1, x: 0, y: 0, kind: '', total: 1, left: 1, r: 20, h: 40, a: 0, phase: 0, R: 100 }));

  function tankWarn(ev) {
    if (!Number.isFinite(ev.x + ev.y)) return;
    const t = ev.t > 0 ? ev.t : 1;
    let w = warns.items.find((it) => it.on && it.id === ev.id && ev.id !== undefined);
    if (!w) {
      const o = index.get(ev.id);
      w = Object.assign(warns.take(), {
        id: ev.id, x: ev.x, y: ev.y, kind: ev.kind || o?.kind || '', total: t, phase: 0,
        r: o ? o.r || Math.min(o.hw, o.hh) || 20 : 20, h: o?.height || 50, a: ventAngle(ev.id),
        R: ev.radius || TW.radius[ev.kind || o?.kind] || TW.radius.default,
      });
    }
    w.left = t;
  }

  /** Ends the warnings of what a chain blast has just taken. */
  function endNear(ev) {
    for (const w of warns.items) if (w.on && (w.id === ev.id || (w.x - ev.x) ** 2 + (w.y - ev.y) ** 2 < 60 * 60)) w.on = false;
  }

  function drawJet(w, prog, gy, dt) {
    const ca = Math.cos(w.a), sa = Math.sin(w.a);
    const vx = w.x + ca * w.r, vz = w.y + sa * w.r, vy = gy + w.h * TW.ventHeight;
    for (let i = 0, n = emits(J.perSec * dt * em * (0.5 + prog)); i < n; i++) {
      const sp = pick(J.speed) * (0.7 + 0.5 * prog), s = rand(-0.18, 0.18);
      fireball(vx, vy, vz, (ca - sa * s) * sp, rand(-10, 40), (sa + ca * s) * sp, JET, rand(0.8, 1.2),
        J.size[0], J.size[1] * (0.7 + prog), pick(J.life), 40, 3, 0, gy);
      if (Math.random() < 0.3) {
        spark(vx, vy, vz, (ca - sa * s) * sp * 1.3, rand(0, 60), (sa + ca * s) * sp * 1.3, JET, 1.6, 0.25, 0.9, 0.3, 200, 1.5, 0.04, gy);
      }
    }
    const jl = J.size[1] * (2 + 2 * prog) * (0.85 + 0.3 * Math.random()); // the white-hot core of the jet
    streaks.add(vx, vy, vz, vx + ca * jl, vy + jl * 0.08, vz + sa * jl, J.coreWidth * (0.7 + 0.5 * prog), JET_CORE, 2.2, 0.4);
  }

  function drawHiss(w, gy, dt) {
    for (let i = 0, n = emits(HS.perSec * dt * em); i < n; i++) {
      const b = w.a + Math.PI * 0.5 + rand(-0.6, 0.6), sp = HS.speed * rand(0.5, 1.2);
      smokePuff(w.x + Math.cos(b) * w.r, gy + w.h * rand(0.3, 0.9), w.y + Math.sin(b) * w.r, Math.cos(b) * sp, rand(10, 40), Math.sin(b) * sp,
        HISS, HS.size[0], HS.size[1], pick(HS.life), 20, 3, 0, gy);
    }
  }

  function drawBeacon(w, prog, gy, dt) {
    w.phase += dt * (PU.from + (PU.to - PU.from) * prog * prog) * TAU;
    const on = Math.sin(w.phase) > 0;
    lights.pulse(w.x, gy + w.h + 10, w.y, PU.color, PU.light * (on ? 1 : 0.2) * (0.6 + 0.4 * prog), PU.reach, 0.12, w);
    streaks.glow(w.x, gy + w.h + 3, w.y, PU.beacon * (on ? 1 : 0.6), WARN, on ? 2.5 : 0.4);
  }

  /** Venting jet, hiss, pulsing light that quickens toward the blast, and the red danger disc of the coming blast. */
  function drawWarns(dt) {
    for (const w of warns.items) {
      if (!w.on) continue;
      w.left -= dt;
      if (w.left < -0.3) { w.on = false; continue; }
      const prog = clamp(1 - w.left / w.total, 0, 1);
      const g = discGround(w.x, w.y, w.R);
      marks.add(MARK.DISC, w.x, g + TG.lift, w.y, 0, w.R, w.R, prog, fx.C.danger, TG.alpha,
        Math.min(0.5, (TG.edge * 1.6) / w.R), TG.rimPulse * (1 + prog * 2), 1 / TG.hatch);
      const gy = ground(w.x, w.y);
      drawJet(w, prog, gy, dt);
      drawHiss(w, gy, dt);
      drawBeacon(w, prog, gy, dt);
    }
  }

  return { tankWarn, endNear, drawWarns };
}
