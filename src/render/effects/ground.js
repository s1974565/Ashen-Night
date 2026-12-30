// Ground interplay: footsteps by surface (dust, snow, splashes, mud, sparks on metal decks), shots into the ground by
// surface (dirt spray, sand, snow powder, water, mud, chips and sparks off hard ground), wakes around anything wading,
// blasts throwing up water, and rain bouncing off units and dimpling the water near the camera.
import { ENEMIES, ALLIES, FX } from '../../config/index.js';
import { TAU } from '../../core/math.js';
import { rgb, rand, pick, memo, count, budget, WET, emits } from './util.js';

const W = FX.wake;
const FS = FX.footstep;
const RS = FX.rainSplash;
const GL = FX.groundHitLook;
const BO = FX.boost;

/** Ground effects on the shared toolkit: returns {footstep(ev, force), handlers, draw(world, dt)}. */
export function createGround(fx) {
  const { droplet, spark, fireball, dustRing, ripple, ground } = fx;
  const em = fx.em;
  const C = { water: rgb(W.color), drop: rgb(RS.color, RS.gain), mud: rgb(FS.mud.color), clank: rgb(FS.spark.color, 2), thrust: rgb(BO.color, BO.gain) };
  const stepStyle = memo((name) => ({ ...FX.dust, c: rgb(FX.surfaces[name]?.dust || FX.dust.color) }));
  const snowStyle = memo((name) => ({ ...FX.dust, speed: 1.6, life: [1.6, 2.8], c: rgb(FX.surfaces[name]?.dust || '#ffffff') }));

  /** Water thrown up at sim (x, z): falling droplets, spray glints and spreading rings (k scales it). */
  function splash(x, z, k, drops = FS.splash.drops) {
    const S = FS.splash, y = fx.waterY(x, z);
    for (let i = 0, n = count(drops * k * em, 2); i < n; i++) {
      const a = Math.random() * TAU, sp = S.speed * rand(0.3, 1) * Math.sqrt(k);
      droplet(x, y + 2, z, Math.cos(a) * sp * 0.5, sp * rand(0.6, 1.2), Math.sin(a) * sp * 0.5, C.water, S.size[0] * k,
        S.size[1] * k, rand(0.6, 1), 0, 1.5, 0, y, 0, 420);
      if (i % 2) spark(x, y + 2, z, Math.cos(a) * sp * 0.6, sp, Math.sin(a) * sp * 0.6, C.drop, 1.2, 0.5, 0.45, 0.2, 700, 0.5, 0.02, y);
    }
    for (let i = 0; i < S.ripples; i++) {
      ripple(x, y + 0.4, z, S.rippleSize[0] * k, S.rippleSize[1] * k, S.life * rand(0.8, 1.2), C.water, S.alpha, 0.16, i * 0.18);
    }
  }

  /** A foot coming down, `force` times as hard as a step; on top of something (ev.height) it raises nothing. */
  function footstep(ev, force = 1) {
    if (!Number.isFinite(ev.x + ev.y) || ev.mode === 'dropping' || ev.height > 0) return;
    const name = fx.surface(ev.x, ev.y);
    const def = FX.surfaces[name] || FX.surfaces.ash;
    const k = (ev.mode === 'pilot' ? FS.pilotScale : 1) * def.amount * force;
    const g = ground(ev.x, ev.y);
    switch (def.step) {
      case 'splash': splash(ev.x, ev.y, k); break;
      case 'snow': dustRing(ev.x, ev.y, g, FS.snow[0] * Math.sqrt(k), count(FS.snow[1] * k * em, 1), snowStyle(name)); break;
      case 'mud':
        for (let i = 0, n = count(FS.mud.drops * k * em, 2); i < n; i++) {
          const a = Math.random() * TAU, sp = FS.mud.speed * rand(0.4, 1);
          droplet(ev.x, g + 2, ev.y, Math.cos(a) * sp, sp * rand(0.5, 1), Math.sin(a) * sp, C.mud, FS.mud.size[0],
            FS.mud.size[1], rand(0.6, 1.1), 0, 1.2, 0, g, 0, 500);
        }
        ripple(ev.x, g + 0.4, ev.y, 4, 22 * k, 0.9, C.water, 0.25, 0.2);
        break;
      case 'spark':
        fx.sparkBurst(ev.x, g + 2, ev.y, count(FS.spark.count * k * em, 1), FS.spark.speed, C.clank, 0.35, 0.6, 900, 0.03, g + 0.5, 0.1);
        fx.flash(ev.x, g + 2, ev.y, FS.spark.clank * k, C.clank, 1, 0.05);
        break;
      default:
        dustRing(ev.x, ev.y, g, FS.dust[0] * Math.sqrt(k), count(FS.dust[1] * k * em, 1), stepStyle(name));
    }
  }

  /** The thrusters of a mech or a pilot who leaps by them, `height` above the ground. */
  function thrust({ x, y: z, height, mode }) {
    const g = ground(x, z), y = g + height, a = fx.world?.player.aim ?? 0, [smoke, size, life] = BO.smoke, k = BO.power[mode], wide = Math.sqrt(k);
    for (let side = -1; side <= 1; side += 2) {
      const px = x - Math.sin(a) * BO.side * side, pz = z + Math.cos(a) * BO.side * side;
      for (let i = 0; i < BO.flames * k; i++) {
        fireball(px, y, pz, rand(-18, 18), -pick(BO.speed), rand(-18, 18), C.thrust, 1, BO.size[0] * wide, BO.size[1] * wide, pick(BO.life), 0, 3, i * 0.02, g);
      }
      for (let i = count(BO.sparks * k * em, 2); i > 0; i--) {
        spark(px, y, pz, rand(-60, 60), -pick(BO.speed), rand(-60, 60), C.thrust, 1.5, pick(BO.sparkLife), 0.7, 0.2, 200, 1, 0.04, g + 0.5);
      }
      for (let i = 0; i < smoke * k; i++) {
        droplet(px, y - 6, pz, rand(-24, 24), rand(-90, -30), rand(-24, 24), stepStyle('ash').c, size * 0.3 * wide, size * wide, life * rand(0.7, 1.3), 4, 2, 0.03, g,
          0, null, GL.dustAlpha);
      }
    }
    fx.lights.pulse(x, y, z, BO.color, BO.light * k, BO.lightReach * wide, 0.2);
    const near = 1 - height / BO.reach;
    if (near > 0) dustRing(x, z, g, BO.dust[0] * wide, count(BO.dust[1] * k * near * em, 1), stepStyle(fx.surface(x, z)));
  }

  /** How a surface answers a bullet: FX.groundHit style with its dust, spray and clod colours. */
  const hitStyle = memo((name) => {
    const G = FX.groundHit[FX.surfaces[name]?.hit] || FX.groundHit.soil;
    const dust = fx.surfaceDust(name);
    return { G, dust, spray: dust.map((v) => v * G.tint), wet: WET.has(name) };
  });

  const rich = budget(FX.hit.rich.ground);
  /** A round striking the ground at three (x, y, z): the surface decides what flies (FX.groundHit); in a storm of bullets most only raise a puff. */
  function groundHit(x, y, z) {
    const st = hitStyle(fx.surface(x, z)), G = st.G;
    const gy = st.wet ? fx.waterY(x, z) : y;
    if (near(x, z) > FX.hit.rich.range ** 2 || !rich(fx.now)) {
      droplet(x, gy + 1, z, 0, 24, 0, st.dust, 2, 7, 0.7, 10, 1.8, 0, gy, 0, null, GL.dustAlpha);
      return;
    }
    const up = G.up, side = Math.sqrt(Math.max(0, 1 - up * up));
    if (G.dust) {
      const [n, s0, s1, life] = G.dust;
      for (let i = 0, m = count(n * em, 1); i < m; i++) {
        droplet(x + rand(-2, 2), gy + 1, z + rand(-2, 2), rand(-10, 10), rand(14, 36), rand(-10, 10), st.dust, s0, s1 * rand(0.8, 1.2),
          life * rand(0.7, 1.3), 10, 1.8, rand(0, 0.04), gy, 0, null, GL.dustAlpha);
      }
    }
    if (G.jets) { // stretched clumps of dirt, sand, snow or water flung up and falling back
      const [n, speed, size] = G.jets;
      for (let i = 0, m = count(n * em, 1); i < m; i++) {
        const a = Math.random() * TAU, h = side * rand(0.3, 1.2), sp = speed * rand(0.55, 1.1);
        droplet(x, gy + 1, z, Math.cos(a) * h * sp, up * sp, Math.sin(a) * h * sp, fx.varied(st.spray, rand(0.75, 1.15)),
          size * 0.5, size * rand(1, 1.6), rand(0.5, 0.9), 0, 0.8, rand(0, 0.02), gy, 0, 520, 1, GL.jetStretch);
      }
    }
    if (G.clods) {
      const [n, speed, size] = G.clods;
      for (let i = 0, m = count(n * em); i < m; i++) fx.debris.spawn(x, gy + 1, z, gy, speed, size * rand(0.6, 1.1), fx.varied(st.spray, rand(0.6, 0.9)));
    }
    if (G.sparks) {
      fx.sparkBurst(x, gy + 0.5, z, count(G.sparks[0] * em, 1), G.sparks[1], C.clank, 0.2, 0.45, 800, 0.025, gy + 0.3, 0.05);
      fx.flash(x, gy + 1, z, FX.hit.flash, C.clank, 1, FX.hit.flashLife);
    }
    if (G.drops) {
      const [n, speed] = G.drops;
      for (let i = 0, m = count(n * em, 1); i < m; i++) {
        const a = Math.random() * TAU, sp = speed * rand(0.4, 1);
        spark(x, gy + 1, z, Math.cos(a) * sp * 0.4, sp * rand(0.8, 1.4), Math.sin(a) * sp * 0.4, C.drop, 1.2, rand(0.35, 0.6), 0.4, 0.15, 700, 0.5, 0.02, gy);
      }
      ripple(x, gy + 0.4, z, 1, 16, 0.9, C.water, FS.splash.alpha, 0.2);
    }
  }

  /** A blast landing in water: a white column falling back, spray and wide rings instead of a dust ring. */
  function waterBlast(ev) {
    const R = ev.radius || 60;
    if (!Number.isFinite(ev.x + ev.y) || ev.lift > R * W.blast.near || !WET.has(fx.surface(ev.x, ev.y))) return;
    const B = W.blast, x = ev.x, z = ev.y, y = fx.waterY(x, z);
    for (let i = 0, n = count(B.spray * (R / 100) * em, 6); i < n; i++) {
      const a = Math.random() * TAU, d = rand(0, 0.3) * R, up = R * B.column * rand(0.5, 1.1);
      droplet(x + Math.cos(a) * d, y + 4, z + Math.sin(a) * d, Math.cos(a) * R * rand(0.2, 0.8), up, Math.sin(a) * R * rand(0.2, 0.8),
        C.water, R * B.size[0], R * B.size[1], pick(B.life), 0, 0.9, rand(0, 0.08), y, 0, 600);
    }
    fx.sparkBurst(x, y + 6, z, count(B.spray * em, 6), R * 4, C.drop, 1.1, 0.7, 800, 0.03, y, 0.6);
    const { n, reach, life, alpha, band } = B.ripples;
    for (let i = 0; i < n; i++) ripple(x, y + 0.4, z, R * 0.2, R * (reach[0] + i * reach[1]), life + i * 0.4, C.water, alpha, band, i * 0.2);
  }

  /** Rings behind anything wading (and a slow ring while it stands), foam when it pushes through fast. */
  function wake(x, z, vx, vz, r, dt, budget) {
    if (budget <= 0) return 0;
    const sp = Math.hypot(vx, vz);
    if (Math.random() >= (sp * dt) / W.spacing + W.idlePerSec * dt) return 0;
    const y = fx.waterY(x, z);
    ripple(x, y + 0.4, z, r * W.size[0], r * W.size[1] * (0.7 + Math.min(1, sp / 120) * 0.5), W.life, C.water, W.alpha, 0.16, 0, vx * 0.1, vz * 0.1);
    if (sp > W.foamSpeed && Math.random() < W.foam) {
      spark(x + vx * 0.05, y + 1, z + vz * 0.05, vx * 0.4 + rand(-20, 20), rand(30, 80), vz * 0.4 + rand(-20, 20), C.drop, 1, 0.4, 0.5, 0.2, 600, 0.6, 0.02, y);
    }
    return 1;
  }

  const near = (x, z) => (x - fx.camPos.x) ** 2 + (z - fx.camPos.z) ** 2;

  function drawWakes(w, dt) {
    if (!fx.map?.surface) return;
    const R2 = W.range * W.range;
    let budget = W.maxPerFrame;
    const p = w.player;
    if (p && p.mode !== 'dropping' && !(p.z > 5) && WET.has(fx.surface(p.x, p.y))) budget -= wake(p.x, p.y, p.vx || 0, p.vy || 0, p.radius || 26, dt, budget);
    for (const e of w.enemies) {
      if (budget <= 0) break;
      if (e.dead || (e.z || 0) > 5 || near(e.x, e.y) > R2 || !WET.has(fx.surface(e.x, e.y))) continue;
      budget -= wake(e.x, e.y, e.vx || 0, e.vy || 0, ENEMIES[e.type]?.radius || 12, dt, budget);
    }
    for (const a of w.allies) {
      if (budget <= 0) break;
      if (a.dead || near(a.x, a.y) > R2 || !WET.has(fx.surface(a.x, a.y))) continue;
      budget -= wake(a.x, a.y, a.vx || 0, a.vy || 0, ALLIES[a.type]?.radius || 10, dt, budget);
    }
  }

  /** Rain bouncing off the tops of units near the camera, and dimples on nearby water. */
  function drawRain(w, dt) {
    const wx = fx.map?.weather;
    if (!wx || (wx.kind !== 'rain' && wx.kind !== 'storm')) return;
    const k = (wx.intensity ?? 0.6) * em * (wx.kind === 'storm' ? 1.4 : 1);
    const list = w.enemies, R2 = RS.range * RS.range;
    for (let i = 0, n = list.length ? emits(RS.units * k * dt) : 0; i < n; i++) {
      const e = list[(Math.random() * list.length) | 0];
      if (e.dead || near(e.x, e.y) > R2) continue;
      const top = ground(e.x, e.y) + (e.z || 0) + (ENEMIES[e.type]?.height || 20);
      for (let d = 0; d < RS.drops; d++) {
        const a = Math.random() * TAU;
        spark(e.x + rand(-0.5, 0.5) * (ENEMIES[e.type]?.radius || 10), top, e.y + rand(-0.5, 0.5) * (ENEMIES[e.type]?.radius || 10),
          Math.cos(a) * RS.speed, RS.speed * rand(0.8, 1.6), Math.sin(a) * RS.speed, C.drop, 1, 0.22, 0.35, 0.15, 700, 0.5, 0.015, top - 30);
      }
    }
    if (!fx.map.surface) return;
    for (let i = 0, n = emits(RS.water * k * dt); i < n; i++) {
      const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * RS.waterRange;
      const x = fx.camPos.x + Math.cos(a) * d, z = fx.camPos.z + Math.sin(a) * d;
      if (WET.has(fx.surface(x, z))) ripple(x, fx.waterY(x, z) + 0.3, z, RS.rippleSize[0], RS.rippleSize[1], 0.7, C.water, 0.45, 0.25);
    }
  }

  return {
    footstep,
    handlers: {
      footstep: (ev) => footstep(ev),
      jump: (ev) => (ev.boost ? thrust(ev) : footstep(ev, FS.jump)),
      land: (ev) => footstep(ev, FS.land * ev.impact),
      explosion: waterBlast,
      hit: (ev) => { if (ev.ground && Number.isFinite(ev.x + ev.y)) groundHit(ev.x, ev.z ?? ground(ev.x, ev.y), ev.y); },
    },
    draw(w, dt) {
      drawWakes(w, dt);
      drawRain(w, dt);
    },
  };
}
