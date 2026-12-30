// The guns that people have mounted (units/mounts.js draws them): the great ones' shots shake the air about them and their breech throws out a case in a cloud of smoke; a plate that comes off sparks; a gun
// without plates smokes, one that is nearly gone burns, and its end is a blast after which the wreck burns on. A shell of a great one that meets a giant tears splinters off it. Turrets left behind or run
// out blow their charges.
import { FX, VISUALS } from '../../config/index.js';
import { TAU, dist2 } from '../../core/math.js';
import { loadingOf } from '../../sim/siegeguns.js';
import { emits, count, pick, rand, rgb, NO_FLOOR } from './util.js';

const M = FX.mounts, S = M.smoke, { siege: GREAT, load: LOAD } = VISUALS.sentries;

/** @returns {{handlers: object, draw: (world: object, dt: number) => void}} */
export function createMountEffects(fx, combat) {
  const { smokePuff, fireball, spark, sparkBurst, flash, dustRing, transient, streaks, lights, debris, ground, camPos } = fx;
  const looks = Object.fromEntries(['hurt', 'dying', 'wreck'].map((k) => [k, { ...S[k], c: rgb(S[k].color) }]));
  const C = { fire: rgb(S.fire.color), plate: rgb(M.plate.color), dust: rgb(M.plate.dust), shot: rgb(M.shot.color), muzzle: rgb(M.shot.fire.color), white: rgb('#fff4dc'), breech: rgb(M.breech.color), brass: rgb(M.breech.brass), struck: rgb(M.struck.color), steel: rgb(M.struck.steel) };
  const wrecks = [], opened = new WeakMap(); // sentry -> the share of its loading that was drawn last

  const near = (x, y, range) => dist2(x, y, camPos.x, camPos.z) < range * range;
  const sizeOf = (kind) => (kind === 'siege' ? S.great : 1);

  /** Smoke out of a gun, or what is left of it, whose top is at height y. */
  function smoke(look, x, y, z, k, dt, share = 1) {
    const [wx, wz] = fx.wind();
    for (let i = emits(look.rate * share * dt * fx.em); i > 0; i--) {
      smokePuff(x + rand(-7, 7) * k, y, z + rand(-7, 7) * k, wx + rand(-6, 6), look.rise * rand(0.7, 1.2), wz + rand(-6, 6), look.c, look.size[0] * k, look.size[1] * k * rand(0.7, 1.2), pick(look.life), look.rise, 0.6, 0, NO_FLOOR, 0, null, look.opacity * share);
    }
  }

  /** Flames that lick out of it, and the light they give. */
  function burn(x, y, z, k, dt, seed, share = 1) {
    const F = S.fire;
    for (let i = emits(F.rate * share * dt * fx.em); i > 0; i--) fireball(x + rand(-6, 6) * k, y - 4 * k, z + rand(-6, 6) * k, 0, F.rise, 0, C.fire, 1.5, F.size[0] * k, F.size[1] * k, pick(F.life), F.rise, 1.2, 0, NO_FLOOR, 0.6);
    streaks.glow(x, y, z, F.glow * k, C.fire, F.gain * share * (0.75 + 0.25 * Math.sin(fx.now * 11 + seed)));
  }

  function drawHurt(s, dt) {
    if (!s.town || !s.plates.length || s.plates.some((p) => p.hp > 0)) return;
    const k = sizeOf(s.kind);
    if (!near(s.x, s.y, S.range[k > 1 ? 0 : 1])) return;
    const y = ground(s.x, s.y) + s.up + 34 * k, dying = s.hp < s.maxHp / 2;
    smoke(looks[dying ? 'dying' : 'hurt'], s.x, y, s.y, k, dt);
    if (dying) burn(s.x, y - 6 * k, s.y, k, dt, s.id);
    if (Math.random() < S.sparks * dt) sparkBurst(s.x + rand(-9, 9) * k, y - 8 * k, s.y + rand(-9, 9) * k, 6, 120, C.plate, 0.5, 0.9, 500);
  }

  function drawWrecks(dt) {
    let n = 0;
    for (const w of wrecks) {
      w.t += dt;
      if (w.t > S.burns || Math.abs(ground(w.x, w.z) - w.floor) > 6) continue;
      wrecks[n++] = w;
      if (!near(w.x, w.z, S.range[w.k > 1 ? 0 : 1])) continue;
      const share = 1 - w.t / S.burns;
      smoke(looks.wreck, w.x, w.y, w.z, w.k, dt, 0.35 + 0.65 * share);
      if (share > 0.4) burn(w.x, w.y - 8 * w.k, w.z, w.k * 0.9, dt, w.x, (share - 0.4) / 0.6);
    }
    wrecks.length = n;
  }

  /** A gun on the wall goes off (look: M.shot, M.small): fire bursts out ahead of its muzzle at (x, y, z) and to both sides through its brake. */
  function blaze({ fire: F, flash: [size, gain, life] }, x, y, z, c, a, pitch) {
    const flat = Math.cos(pitch);
    flash(x + c * size * 0.07, y, z + a * size * 0.07, size, C.muzzle, gain, life);
    flash(x + c * size * 0.03, y, z + a * size * 0.03, size * 0.35, C.white, gain * 1.4, life * 0.7);
    const tongue = (n, ahead, aside) => {
      for (let i = 0; i < n; i++) {
        const v = pick(F.speed) * (aside ? 0.5 : 1), off = rand(-0.14, 0.14);
        fireball(x, y, z, (c * ahead - a * (aside + off)) * flat * v, (Math.sin(pitch) * ahead + rand(-0.1, 0.16)) * v, (a * ahead + c * (aside + off)) * flat * v, C.muzzle, F.gain, F.size[0], F.size[1] * rand(0.6, 1.1) * (aside ? 0.6 : 1), pick(F.life), 30, F.drag, 0, NO_FLOOR, 1.2);
      }
    };
    tongue(count(F.ahead * fx.em, 2), 1, 0);
    for (const side of [-1, 1]) tongue(count(F.aside * fx.em, 1), 0.25, side);
  }

  /** The breech of the barrel that fired last has just come open: smoke rolls out, and the case of the last shot with it. */
  function drawBreech(s) {
    const B = M.breech, u = loadingOf(s, s.side), was = opened.get(s) ?? 1, at = (LOAD.open[0] + LOAD.open[1]) / 2;
    opened.set(s, u);
    if (!(was < at && u >= at) || !near(s.x, s.y, B.range)) return;
    const c = Math.cos(s.aim), a = Math.sin(s.aim), back = B.at[0] * GREAT.scale, off = s.side * VISUALS.sentries.apart * GREAT.scale, x = s.x + c * back - a * off, z = s.y + a * back + c * off, floor = ground(s.x, s.y) + s.up, y = floor + (GREAT.axis + B.at[1]) * GREAT.scale;
    for (let i = count(B.puffs * fx.em, 3); i > 0; i--) smokePuff(x + rand(-8, 8), y + rand(-8, 8), z + rand(-8, 8), -c * rand(20, 90), rand(8, 40), -a * rand(20, 90), C.breech, B.size[0], B.size[1] * rand(0.6, 1.1), pick(B.life), 26, 1.8, 0, floor, 0.15, null, B.opacity);
    debris.launch(x, y, z, floor, -c * rand(70, 120) - a * rand(-30, 30), rand(30, 70), -a * rand(70, 120) + c * rand(-30, 30), B.case, C.brass, 1, 1);
  }

  return {
    handlers: {
      sentryShot({ kind, side, x, y: z, up, aim, pitch }) {
        const G = kind === 'siege' ? GREAT : kind === 'turret' ? VISUALS.sentries.turret : null;
        if (!G || (G !== GREAT && !near(x, z, M.small.range))) return;
        const T = M.shot, c = Math.cos(aim), a = Math.sin(aim), out = G.tip * G.scale * Math.cos(pitch), floor = ground(x, z) + up, y = floor + (G.axis + G.tip * Math.sin(pitch)) * G.scale, off = side * VISUALS.sentries.apart * G.scale, mx = x + c * out - a * off, mz = z + a * out + c * off;
        if (G !== GREAT) return blaze(M.small, mx, y, mz, c, a, pitch);
        lights.pulse(mx, y, mz, S.fire.color, T.light, T.reach, 0.22);
        blaze(M.shot, mx, y, mz, c, a, pitch);
        if (!near(x, z, S.range[0])) return;
        dustRing(x, z, floor, T.dust, T.ring, fx.blastDust(fx.surface(x, z)));
        for (let i = count(T.puffs * fx.em, 4); i > 0; i--) {
          const v = pick(T.speed), side = rand(-0.35, 0.35) * v;
          smokePuff(mx + c * rand(0, 50), y, mz + a * rand(0, 50), c * v - a * side, Math.sin(pitch) * v + rand(0, 40), a * v + c * side, C.shot, T.size[0], T.size[1] * rand(0.7, 1.2), pick(T.life), 18, 2.2, 0, NO_FLOOR, 0.55, null, 0.7);
        }
      },
      gunPlate({ kind, x, y: z, up, a }) {
        const P = M.plate, k = sizeOf(kind), { out } = VISUALS.sentries.plates[kind] ?? { out: 2 }, r = out * (k > 1 ? GREAT.scale : 10), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, floor = ground(x, z) + up, y = floor + 16 * k;
        if (!near(x, z, S.range[k > 1 ? 0 : 1])) return;
        flash(px, y, pz, P.flash * k, C.plate, 1, 0.12);
        sparkBurst(px, y, pz, count(P.sparks * k * fx.em, 6), P.speed * Math.sqrt(k), C.plate, 0.8, 1.2);
        for (let i = count(P.puffs * fx.em, 2); i > 0; i--) smokePuff(px, y, pz, Math.cos(a) * rand(10, 70), rand(5, 40), Math.sin(a) * rand(10, 70), C.dust, 5 * k, 24 * k, rand(0.8, 1.6), 16, 1.6, 0, floor, 0, null, 0.6);
      },
      sentryEnd({ kind, x, y: z, up = 0, town, cause }) {
        const E = (town && M.end[kind]) || M.end.other, k = sizeOf(kind), floor = ground(x, z), y = floor + up;
        combat.explosion(x, z, E.size, kind === 'siege', 'rocket', up + E.lift);
        for (let i = count(E.chunks * fx.em, 0); i > 0; i--) debris.spawn(x + rand(-12, 12) * k, y + rand(10, 40) * k, z + rand(-12, 12) * k, y, rand(140, 420), E.size2 * rand(0.5, 1.4), C.steel, i % 3 === 0);
        if (town && cause !== 'felled') wrecks.push({ x, z, y: y + 26 * k, floor, k, t: 0 });
      },
      siegeHit({ x, y: z, lift, weak }) {
        const T = M.struck, k = weak ? T.weak : 1, floor = ground(x, z), y = floor + lift * 0.85;
        flash(x, y, z, T.flash * k, C.struck, 1.2, 0.16);
        transient('shock', x, z, y, T.shock * k, 0.45, C.struck, 0.3);
        for (let i = count(T.sparks * k * fx.em, 12); i > 0; i--) {
          const a = Math.random() * TAU, v = rand(0.3, 1) * T.speed;
          spark(x, y, z, Math.cos(a) * v, rand(-0.2, 0.8) * T.speed, Math.sin(a) * v, C.struck, 2, rand(0.5, 1.2), 2.4, 0.5, 520, 0.8, 0.05, floor);
        }
        for (let i = count(T.chunks * k * fx.em, 3); i > 0; i--) debris.spawn(x + rand(-30, 30), y, z + rand(-30, 30), floor, rand(160, 420), pick(T.size), C.steel, i % 2 === 0);
      },
    },
    draw(w, dt) {
      for (const s of w.sentries) {
        drawHurt(s, dt);
        if (s.kind === 'siege') drawBreech(s);
      }
      drawWrecks(dt);
    },
  };
}
