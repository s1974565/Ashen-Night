// The ark as it jumps in, and its gun (config/ark.js): the light that comes in with it and the streak behind it; the light that gathers at the mouth of the barrel, the flash, and the beam it fires over the horizon: there at once
// from end to end of the sky, blinding for a moment, then the air it tore open, glowing, with rings that run outward from it. The blast is arkblast.js.
import { ARK, RENDER } from '../../config/index.js';
import { beamEnd } from '../../core/ark.js';
import { clamp, lerp, smoothstep, TAU } from '../../core/math.js';
import { createStreaks } from './streaks.js';
import { rgb } from './util.js';

const S = ARK.shot, B = S.beam, J = ARK.way.jump, MOUTH = ARK.barrel.wide[1] * ARK.scale; // half as wide as the mouth of the barrel, units

export function createArkGun(fx) {
  const { scene, env } = fx, C = { shot: rgb(S.color), wake: rgb(B.wake.color), white: [1, 1, 1], jump: rgb(ARK.way.cast.color) };
  const beams = createStreaks(scene, 420, { ...fx.U, uShip: env.arkDrawn }, true), shots = []; // {from, to (the end of the beam), across, up (unit, square to it), begun}

  /** It fires at (x, y): out of the barrel, which is laid on it (sky/ark.js), to the horizon. */
  function fire({ x, y }) {
    const gun = env.ark?.gun, from = gun ? { ...gun } : { x, y: 60000, z: y + 60000 }, to = beamEnd({ x, y }, fx.camPos.x, fx.camPos.z, {}), dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, flat = Math.hypot(dx, dz), long = Math.hypot(flat, dy);
    shots.push({ from, to, across: [-dz / flat, 0, dx / flat], up: [(-dx * dy) / flat / long, flat / long, (-dz * dy) / flat / long], begun: fx.now });
    if (env.ark) env.ark.shot = 1;
  }

  /** How it jumps in, t s after it begins to show: a streak from where it came, which dies away behind it, a glow around its bow and one at its stern. */
  function drawJump({ now, lamp }, t) {
    const [width, gain, fade] = J.trail, k = smoothstep(0, 0.2, t) * (1 - smoothstep(J.time, J.time + fade, t));
    if (k <= 0 || !lamp) return;
    const c = Math.cos(now.yaw), s = Math.sin(now.yaw), half = (ARK.length / 2) * ARK.scale, x = now.x - c * half, z = now.z + s * half, [size, bright] = J.glow, flash = Math.sin(Math.PI * clamp(t / (J.time * 1.3), 0, 1));
    beams.add(x - c * J.reach, now.y, z + s * J.reach, x, now.y, z, width, C.jump, gain * k, 0);
    beams.add(x - c * J.reach * 0.4, now.y, z + s * J.reach * 0.4, x, now.y, z, width * 0.3, C.white, gain * k, 0);
    beams.glow(x, now.y, z, J.flare, C.jump, gain * k);
    beams.glow(lamp.x, lamp.y, lamp.z, size, C.jump, bright * flash);
    beams.glow(lamp.x, lamp.y, lamp.z, size * 0.3, C.white, bright * flash);
  }

  /** Light gathers between the prows, then the flash as the round leaves them. */
  function drawMuzzle({ gun, charge = 0, shot }) {
    const { gather: G, muzzle: M } = S, k = charge ** 2;
    if (k > 0.01) {
      const beat = 1 + 0.08 * Math.sin(fx.now * 31) * charge;
      beams.glow(gun.x, gun.y, gun.z, G.size * k * beat, C.shot, G.gain * k);
      beams.glow(gun.x, gun.y, gun.z, G.size * 0.35 * k, C.white, G.gain * 1.5 * k);
    }
    if (shot > 0) beams.glow(gun.x, gun.y, gun.z, M.size * (1.3 - 0.6 * shot), C.shot, M.gain * shot * shot);
  }

  /** The point at share u of a beam. */
  const along = ({ from: a, to: b }, u) => [lerp(a.x, b.x, u), lerp(a.y, b.y, u), lerp(a.z, b.z, u)];

  /** How bright the beam is, t s after the shot: in full while it lasts, trembling, then gone. */
  const lasts = (t) => (t < B.hold ? 1 - 0.12 * Math.random() : Math.exp((B.hold - t) / B.fade));

  /** A ring of torn air round the beam at share u of it, `r` wide. */
  function drawRing({ across: a, up: b }, [x, y, z], r, wide, gain) {
    const n = B.rings.sides, at = (i) => { const c = Math.cos((i / n) * TAU) * r, s = Math.sin((i / n) * TAU) * r; return [x + a[0] * c + b[0] * s, y + b[1] * s, z + a[2] * c + b[2] * s]; };
    for (let i = 0, p = at(0); i < n; i++) { const q = at(i + 1); beams.add(...p, ...q, wide, C.shot, gain, 1); p = q; }
  }

  function drawBeam(o, calm) {
    const t = fx.now - o.begun, start = along(o, 0), head = along(o, Math.min(1, t / B.cross)), k = lasts(t) * calm, wide = MOUTH * (1 + B.swell * smoothstep(0, B.hold, t));
    if (k > 0.01) {
      beams.add(...start, ...head, wide * B.halo.wide, C.shot, B.halo.gain * k, 1);
      beams.add(...start, ...head, wide * B.sheath.wide, C.shot, B.sheath.gain * k, 1);
      beams.add(...start, ...head, wide * B.core.wide, C.white, B.core.gain * k, 1);
      if (t > B.cross) beams.glow(...head, B.strikes.size, C.shot, B.strikes.gain * k);
    }
    const { wake: W, rings: R } = B, left = clamp(1 - t / W.life, 0, 1), old = clamp((t - B.cross) / R.life, 0, 1);
    beams.add(...start, ...head, MOUTH * W.wide * (1 + W.spreads * (1 - left)), C.wake, W.gain * left * left * calm, 1);
    if (old < 1) for (const u of R.at) drawRing(o, along(o, u), R.size * (0.35 + 0.65 * (1 - (1 - old) ** 3)), R.width, R.gain * (1 - old) ** 1.5 * calm);
  }

  return {
    fire,
    draw(w, dt) {
      const { ark } = env;
      beams.begin();
      if (ark) {
        ark.shot = Math.max(0, (ark.shot ?? 0) - dt / S.muzzle.life);
        if (w.fleet) drawJump(ark, w.time - w.fleet.t0);
        if (ark.gun) drawMuzzle(ark);
      }
      for (let i = shots.length - 1; i >= 0; i--) { if (fx.now > shots[i].begun + B.wake.life) shots.splice(i, 1); else drawBeam(shots[i], fx.calm ? RENDER.glareCalm : 1); }
      beams.end();
    },
    /** How much the beam lights the whole land now, from over the middle of it: { light, sky, x, y, z } or null. */
    glare() {
      const o = shots.at(-1), t = o ? fx.now - o.begun : Infinity;
      if (t > B.wake.life) return null;
      const { at, rest, quick } = B.light, k = lasts(t) * (rest + (1 - rest) * Math.exp(-t / quick)), [x, y, z] = along(o, at);
      return { light: B.light.light * k, sky: B.light.sky * k, x, y, z };
    },
    dispose() { beams.dispose(); },
  };
}
