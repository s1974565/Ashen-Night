// What a giant (VISUALS.giants) does to the air and the ground around it: smoke from its stacks, slag from its hopper, the glow of
// its furnaces in the haze, dust under its feet, the horizon that lights up behind it as it comes, the wounds in its hull, and its fall.
import { ENEMIES, FX, VISUALS } from '../../config/index.js';
import { clamp, lerp, smoothstep, TAU } from '../../core/math.js';
import { risen, sunkOf } from '../../sim/enemies.js';
import { blend, count, emits, hash, memo, pick, rand, rgb } from './util.js';
import { MARK } from './marks.js';
import { DECAL } from './decals.js';
import { createBulk } from './giantbulk.js';

const G = FX.giants;

/** The giants' effects on the shared toolkit; combat: the combat effects (for blasts). Returns {handlers, draw(world, dt)}. */
export function createGiants(fx, combat) {
  const { smokePuff, spark, sparkBurst, flash, dustRing, transient, streaks, marks, decals, debris, lights, em, ground } = fx;
  const color = memo((css) => rgb(css)), listening = memo((k) => memo((css) => blend(css, VISUALS.enemyAnim.listen.color, k)));
  /** The CSS colour of a light on one that a sound may have: violet for as far as it has it. */
  const lightOf = ({ rapt }, css) => (rapt ? listening(rapt)(css) : css), hue = (g, css) => color(lightOf(g, css));
  const at = [0, 0, 0];
  /** Three-space place of a model point [ahead, up, right] on giant g (a scratch array). */
  function place(g, ahead, up, right) {
    const k = g.unit, c = Math.cos(g.facing), s = Math.sin(g.facing);
    at[0] = g.x + (ahead * c - right * s) * k;
    at[1] = ground(g.x, g.y) + up * k * (1 - g.sunk);
    at[2] = g.y + (ahead * s + right * c) * k;
    return at;
  }

  const { mist, slide, searchlight } = createBulk(fx, place);

  function stackSmoke(g, dt, amount = 1) {
    const S = G.stack, [wx, wz] = fx.wind();
    for (const [ahead, right, top, r] of g.model.stacks) {
      for (let i = emits(S.rate * amount * em * dt); i > 0; i--) {
        const [x, y, z] = place(g, ahead, top + r, right), size = r * g.unit * rand(2, 3);
        smokePuff(x, y, z, wx * S.wind + rand(-1, 1) * S.drift, pick(S.up), wz * S.wind + rand(-1, 1) * S.drift, color(S.color), size,
          size * pick(S.grow), pick(S.life), S.rise, S.drag, 0, 0, S.heat, null, S.opacity);
      }
      if (Math.random() < S.sparks * amount * em * dt) {
        const [x, y, z] = place(g, ahead, top + r, right);
        spark(x, y, z, rand(-30, 30) + wx, rand(90, 190), rand(-30, 30) + wz, color(S.sparkColor), 2, rand(1.2, 2.6), 2.2, 0.8, -20, 0.8, 0.05, 0);
      }
    }
  }

  /** Slag runs from the hopper in clots that burst on the ground. */
  function slag(g, dt) {
    const S = G.slag;
    for (let i = emits(S.rate * dt); i > 0; i--) {
      const a = Math.random() * TAU, [x, y, z] = place(g, Math.cos(a) * 0.3, g.model.hopper, Math.sin(a) * 0.25), y0 = ground(x, z);
      const fall = Math.sqrt((2 * Math.max(1, y - y0)) / S.gravity);
      spark(x, y, z, rand(-6, 6), 0, rand(-6, 6), color(S.color), S.gain, fall * 1.05, pick(S.width), S.width[0], S.gravity, 0, S.trail, y0);
      if (Math.random() < S.splash) {
        for (let n = count(S.drops * em, 2); n > 0; n--) {
          spark(x, y0 + 2, z, rand(-1, 1) * S.throw, rand(0.3, 1) * S.throw, rand(-1, 1) * S.throw, color(S.color), 1.6,
            rand(0.5, 1), 1.8, 0.5, 420, 0.5, 0.04, y0 + 0.5, fall);
        }
        decals.add(x, z, pick(S.pool), DECAL.EMBER, fx.now);
      }
    }
  }

  /** The furnaces light the haze about the belly and the ground under it; what it is about to do shows in them. */
  function fires(g) {
    const H = G.halo, charge = H.states[g.state] ?? 1, breath = 1 + H.breath * Math.sin(fx.now * H.rate + g.id);
    const [bx, by, bz] = place(g, 0, g.model.belly, 0), lift = fx.through(bx, by, bz, H.floor) * g.glow * breath;
    streaks.glow(bx, by, bz, H.size, hue(g, H.color), H.gain * lift * lerp(1, charge, 0.4));
    if (!g.down) { // the maw is shut by the fall
      const open = clamp(1 - 2.5 * g.sunk, 0, 1);
      const [ahead, up] = g.model.maw, [mx, my, mz] = place(g, ahead, up, 0);
      streaks.glow(mx, my, mz, H.maw * lerp(H.shut, 1, g.open) * charge * (1 + H.bared * g.slabs), hue(g, H.mawColor), H.mawGain * charge * lift * open);
    }
    const y0 = fx.discGround(g.x, g.y, H.ground) + FX.telegraph.lift;
    marks.add(MARK.GLOW, g.x, y0, g.y, 0, H.ground, H.ground, 0, hue(g, H.color), H.groundGain * g.glow * breath * charge, 0, 0);
    if (lights.size > H.lightFrom) lights.pulse(bx, y0 + H.lightUp, bz, lightOf(g, H.color), H.light * g.glow * charge, H.reach, 0.3, g);
  }

  // the giants alive, by id: what their effects need, and where they were when they fell
  const giants = new Map();
  function follow(e) {
    let g = giants.get(e.id);
    if (!g) {
      const unit = ENEMIES[e.type].radius * VISUALS.enemies[e.type].scale;
      g = { id: e.id, type: e.type, down: false, model: VISUALS.giants[e.type], unit, sunk: 0, glow: 1, since: fx.now, stepAt: -Infinity, pour: 0 };
      giants.set(e.id, g);
    }
    Object.assign(g, { x: e.x, y: e.y, facing: e.facing || 0, state: e.state, seen: fx.now, slabs: e.slabs ?? 0, whole: e.whole, open: e.stance.open, rapt: Math.round((e.rapt || 0) * 20) / 20 });
    g.up = risen(e);
    if (e.state === 'rise' || g.sunk) g.sunk = sunkOf(e);
    g.glow = g.up;
    g.far = Math.hypot(e.x - fx.camPos.x, e.y - fx.camPos.z);
    return g;
  }

  // ---------- on the horizon ----------
  /** While it is far off the sky glows behind it, smoke stands over it and lit dust leaps up at every step, so that it is seen through any haze. */
  function horizon(g, dt) {
    const O = G.omen, show = smoothstep(...O.away, g.far) * smoothstep(0, O.show, fx.now - g.since);
    if (!show) return;
    const c = Math.cos(g.facing), s = Math.sin(g.facing), x = g.x - c * O.behind, z = g.y - s * O.behind, y = ground(x, z);
    const lift = fx.through(x, y + O.up, z, G.halo.floor) * show * g.glow, flicker = 1 + 0.12 * Math.sin(fx.now * 1.7) + 0.06 * Math.sin(fx.now * 5.3);
    streaks.glow(x, y + O.up, z, O.size, hue(g, O.color), O.gain * lift * flicker);
    streaks.glow(x, y + O.up * 1.2, z, O.size * 0.35, hue(g, O.core), O.coreGain * lift * flicker);
    const jump = clamp(1 - (fx.now - g.stepAt) / O.jump, 0, 1) ** 2;
    for (let i = 0; i < O.clouds; i++) {
      const side = ((i + 0.5) / O.clouds - 0.5) * 2 + (hash(i) - 0.5) * 0.3, k = 1 - side * side,
        size = O.cloud * (0.6 + 0.8 * hash(i + 9)) * (0.8 + 0.35 * jump);
      streaks.glow(x - s * O.bank * side, y + size * (0.1 + 0.3 * jump * hash(i + 5)), z + c * O.bank * side, size, hue(g, O.color),
        O.cloudGain * k * lift * lerp(0.4, 1, jump));
    }
    const [wx, wz] = fx.wind();
    for (let i = emits(O.smoke * em * dt * show); i > 0; i--) {
      smokePuff(x + rand(-1, 1) * O.wide, y + rand(300, 800), z + rand(-1, 1) * O.wide, wx + rand(-20, 20), rand(30, 70), wz + rand(-20, 20),
        color(O.soot), 90, rand(260, 420), rand(7, 11), 14, 0.5, 0, y, 0.2, null, 0.7);
    }
  }

  /** Dust boiling out from (x, z) to about r on all sides, tall and slow. */
  function dustWall(x, z, r, n, opacity = 1) {
    const D = G.dust, c = fx.surfaceDust(fx.surface(x, z)), y0 = ground(x, z);
    for (let i = 0; i < n; i++) {
      const a = ((i + Math.random()) / n) * TAU, d = r * rand(0.15, 0.45), sp = r * pick(D.speed), size = r * pick(D.size);
      smokePuff(x + Math.cos(a) * d, y0 + size * 0.3, z + Math.sin(a) * d, Math.cos(a) * sp, sp * pick(D.up), Math.sin(a) * sp, c, size * 0.4, size,
        pick(D.life), D.rise, D.drag, rand(0, 0.15), y0, 0, null, D.opacity * opacity);
    }
  }

  // ---------- it gets up ----------
  /** Earth runs off it in sheets and boils up around it as it heaves itself out of the ground. */
  function rise(g, dt) {
    const R = G.rise;
    shed(g, dt * R.shed);
    if (Math.random() < R.slides * dt) slide(g);
    for (let i = emits(R.walls * (g.whole ? R.whole : 1) * dt); i > 0; i--) dustWall(g.x, g.y, pick(R.dust), count(R.puffs * em, 4), 0.8);
  }

  /** Before one gets up close by the ground there heaves: dust and earth thrown up, ever harder until it breaks out. */
  const beds = [];
  function heave(b, dt) {
    const H = G.rise.heave, k = (b.t += dt) / b.total, y0 = ground(b.x, b.y);
    for (let i = emits(H.dust * k * em * dt); i > 0; i--) dustWall(b.x + rand(-1, 1) * H.wide, b.y + rand(-1, 1) * H.wide, pick(H.size), 4, 0.8);
    for (let i = emits(H.clods * k * em * dt); i > 0; i--) debris.spawn(b.x + rand(-1, 1) * H.wide, y0 + 6, b.y + rand(-1, 1) * H.wide, y0, rand(0.4, 1) * H.up * k, rand(4, 16), color(G.fall.rubble));
    return k < 1;
  }

  // ---------- its hull ----------
  /** A slab of its hull breaks away. */
  function hurt(ev) {
    const g = nearest(ev), H = G.hurt;
    if (!g) return;
    g.pour = H.pour;
    for (let i = 0; i < H.blasts; i++) {
      const [x, y, z] = place(g, rand(-1.9, 1.9), rand(3.4, 7.4), rand(-1.7, 1.7));
      combat.explosion(x, z, pick(H.blast), true, 'kill', y - ground(x, z));
    }
    const [x, y, z] = place(g, ...g.model.wounds.at[ev.slabs - 1]);
    flash(x, y, z, G.fall.flash, color(G.halo.mawColor), 1.4, 0.45, 1.6);
    sparkBurst(x, y, z, count(H.sparks * em), 460, color(G.slag.color), 2.6, 4, 260, 0.06, 0, -0.1);
    dustWall(ev.x, ev.y, H.dust, count(H.puffs * em), 0.8);
  }
  /** What the slabs it has lost laid bare smoulders and smokes. */
  function wounds(g, dt) {
    const W = G.hurt.wound, [wx, wz] = fx.wind();
    for (let i = 0; i < g.slabs; i++) {
      const [x, y, z] = place(g, ...g.model.wounds.at[i]), flicker = 0.75 + 0.25 * Math.sin(fx.now * (5 + i) + i * 2.1);
      streaks.glow(x, y, z, W.size, color(W.color), W.gain * flicker * fx.through(x, y, z, G.halo.floor));
      for (let n = emits(W.rate * em * dt); n > 0; n--) {
        smokePuff(x, y, z, wx + rand(-15, 15), pick(W.up), wz + rand(-15, 15), color(G.stack.color), W.size0, pick(W.size1), pick(W.life), G.stack.rise,
          G.stack.drag, 0, 0, 0.6, null, G.stack.opacity);
      }
    }
    if (g.pour > 0) {
      g.pour -= dt;
      shed(g, dt);
    }
  }

  // ---------- its fall ----------
  const falls = [];
  function fall(ev) {
    if (!VISUALS.giants[ev.enemy]) return;
    const g = giants.get(ev.id) ?? { id: ev.id ?? 0, type: ev.enemy, model: VISUALS.giants[ev.enemy], unit: 100,
      x: ev.x, y: ev.y, facing: 0, sunk: 0, glow: 1 };
    giants.delete(ev.id);
    falls.push(Object.assign(g, { t: 0, next: 0, down: false, state: 'dying' }));
    const [x, y, z] = place(g, ...G.fall.breach);
    flash(x, y, z, G.fall.flash, color(G.halo.mawColor), 1.6, 0.5, 1.6);
    sparkBurst(x, y, z, count(G.fall.sparks * em), 420, color(G.slag.color), 2.4, 4, 260, 0.06, 0, -0.1);
  }
  /** Rust, ash and rubble pour off it while its legs give way. */
  function shed(g, dt) {
    const S = G.fall.shed;
    for (let i = emits(S.rate * em * dt); i > 0; i--) {
      const [x, y, z] = place(g, rand(-2.4, 2.4), rand(0.4, 6), rand(-2.2, 2.2)), size = pick(S.size);
      smokePuff(x, y, z, rand(-1, 1) * S.drift, rand(-1, 0.1) * S.drop, rand(-1, 1) * S.drift, color(S.color), size * 0.35, size, pick(S.life),
        6, 0.8, 0, ground(x, z), 0, null, S.opacity);
      if (Math.random() < S.rubble) debris.spawn(x, y, z, ground(x, z), rand(30, 120), rand(6, 18), color(G.fall.rubble), false);
    }
  }
  /** Until it is down blasts run through it, faster and faster; then the wreck burns out under its smoke. */
  function drawFall(g, dt) {
    const F = G.fall;
    g.t += dt;
    const out = clamp(1 - g.t / F.burn, 0, 1);
    g.glow = out * (hash(Math.floor(g.t * 14) + g.id) > 0.35 ? 1.25 : 0.55);
    g.sunk = VISUALS.enemies[g.type].corpse.drop * smoothstep(0.5, 1, g.t / VISUALS.enemies[g.type].corpse.collapse);
    if (!g.down && g.t >= g.next) {
      g.next = g.t + lerp(F.gap[0], F.gap[1], clamp(g.t / F.rush, 0, 1)) * rand(0.7, 1.3);
      const [x, y, z] = place(g, rand(-1.9, 1.9), rand(3.2, 7.6), rand(-1.5, 1.5));
      combat.explosion(x, z, pick(F.blast), true, 'kill', y - ground(x, z));
    }
    if (!g.down) shed(g, dt);
    if (out > 0) { fires(g); stackSmoke(g, dt, F.smoke * out); }
    if (g.down) for (let i = 0; i < F.pyres.length; i++) {
      const [ahead, right, r] = F.pyres[i], [x, , z] = place(g, ahead, 0, right);
      fx.flameField(x, z, ground(x, z), r, out, dt, FX.burn, color(FX.burn.color), color(FX.burn.glowColor), null, 1, false);
    }
    return out > 0;
  }
  function crash(ev) {
    const F = G.fall, y0 = ground(ev.x, ev.y), g = falls.find((f) => !f.down);
    if (g) g.down = true;
    dustWall(ev.x, ev.y, F.wall, count(F.puffs * em));
    dustWall(ev.x, ev.y, F.wall * 0.5, count(F.puffs * 0.5 * em));
    for (let i = 0; i < F.crash; i++) {
      const a = (i / F.crash) * TAU + 0.5;
      combat.explosion(ev.x + Math.cos(a) * ev.r * 0.8, ev.y + Math.sin(a) * ev.r * 0.8, F.crashBlast, true, 'kill', 40);
    }
    sparkBurst(ev.x, y0 + 200, ev.y, count(F.fountain * em), 620, color(G.slag.color), 3.4, 4, 230, 0.07, y0, -0.1);
    for (let i = count(F.debris * em); i > 0; i--) {
      debris.spawn(ev.x + rand(-1, 1) * ev.r, y0 + rand(40, 300), ev.y + rand(-1, 1) * ev.r, y0, rand(180, 460), rand(6, 22), color(F.rubble), i % 3 === 0);
    }
    transient('shock', ev.x, ev.y, y0, F.wall * 1.6, 1.4, color(FX.explosion.ringColor), 0.35);
    lights.pulse(ev.x, y0 + 260, ev.y, G.halo.color, F.light, F.wall * 4, 2.2);
    decals.add(ev.x, ev.y, ev.r * F.scorch, DECAL.SCORCH, fx.now);
  }

  function footfall(ev) {
    const S = G.step, y0 = ground(ev.x, ev.y), g = VISUALS.giants[ev.enemy] && nearest(ev);
    if (g) g.stepAt = fx.now;
    if (g?.far < G.slide.within) slide(g);
    if (g?.far > G.omen.away[1]) return dustWall(ev.x, ev.y, G.omen.dust, count(G.omen.puffs * em, 4), 0.6);
    dustRing(ev.x, ev.y, y0, ev.r * S.ring, count(S.puffs * em, 6), fx.blastDust(fx.surface(ev.x, ev.y)));
    transient('shock', ev.x, ev.y, y0, ev.r * S.shock, 0.6, color(FX.explosion.ringColor), 0.12);
    decals.add(ev.x, ev.y, ev.r * 1.25, DECAL.DUST, fx.now);
    for (let i = count(S.clods * em); i > 0; i--) {
      debris.spawn(ev.x + rand(-1, 1) * ev.r, y0 + 6, ev.y + rand(-1, 1) * ev.r, y0, rand(90, 220), rand(2, 7), color(G.fall.rubble));
    }
  }

  /** A round leaves the slag mortars on its shoulders. */
  let launchAt = 0, launched = 0;
  function launch(ev) {
    const g = ev.lob && VISUALS.giants[ev.enemy] ? nearest(ev) : null;
    if (!g) return;
    if (launchAt !== fx.now) { launchAt = fx.now; launched = 0; }
    if (++launched > G.launch.most) return;
    const L = G.launch, [ahead, right] = g.model.launchers[Math.floor(Math.random() * g.model.launchers.length)];
    const [x, y, z] = place(g, ahead + 0.1, g.model.launcherTop, right * 1.13);
    flash(x, y, z, Math.max(L.flash, L.least * g.far), color(G.halo.mawColor), 1.5, 0.16);
    sparkBurst(x, y, z, count(L.sparks * em, 3), 260, color(G.slag.color), 0.9, 2.4, 300, 0.05, 0, 0.5);
    for (let i = 0; i < L.smoke; i++) {
      smokePuff(x, y, z, rand(-40, 40), rand(60, 160), rand(-40, 40), color(G.stack.color), 14, rand(60, 100), rand(2.4, 4), 24, 1, 0, 0, 0.8, null, 0.8);
    }
  }
  function nearest(ev) {
    let best = null, least = Infinity;
    for (const g of giants.values()) {
      const d = Math.hypot(g.x - ev.x, g.y - ev.y);
      if (d < least) { least = d; best = g; }
    }
    return best;
  }

  /** Its packs come out from under the gates in a cloud of dust. */
  function release(ev) {
    if (VISUALS.giants[ev.enemy]) dustWall(ev.x, ev.y, G.step.release, count(G.step.puffs * em, 6));
  }

  return {
    handlers: {
      footfall,
      giantStir: ({ x, y, t }) => { if (x !== undefined) beds.push({ x, y, t: 0, total: t }); },
      giantRises: ({ x, y, t, whole }) => { if (whole) beds.push({ x, y, t: 0, total: t * G.rise.breaks }); },
      giantDown: crash,
      kill: fall,
      enemyShot: launch,
      summon: release,
      giantHurt: hurt,
    },
    draw(w, dt) {
      for (let i = beds.length - 1; i >= 0; i--) if (!heave(beds[i], dt)) beds.splice(i, 1);
      let sought = false; // by the ship's light, one at a time
      for (const e of [...w.enemies, ...w.rising]) {
        if (e.dead || !VISUALS.giants[e.type]) continue;
        const g = follow(e);
        stackSmoke(g, dt, 1 + G.hurt.smoke * g.slabs);
        if (g.far < G.slagWithin) slag(g, dt);
        fires(g);
        horizon(g, dt);
        mist(g, dt);
        if (!sought) searchlight(g, w.ship);
        sought = true;
        wounds(g, dt);
        if (g.up < 1) rise(g, dt);
      }
      for (const [id, g] of giants) if (g.seen !== fx.now) giants.delete(id); // walked off
      for (let i = falls.length - 1; i >= 0; i--) if (!drawFall(falls[i], dt)) falls.splice(i, 1);
    },
  };
}
