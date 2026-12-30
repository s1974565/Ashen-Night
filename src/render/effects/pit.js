// What becomes of the swarm's roof over the pit of the breakthrough: earth and fire on its back where a strike bursts on it, and crumbs that it shakes from the ceiling; dust where the pieces of the swarm's roof come down (render/roof.js drops them), the wave of
// dust that runs out over the ground as something cries out below, and the breath of the mine once its mouth lies open.
import { BREACH, BREACH_RECIPE, FX, RENDER } from '../../config/index.js';
import { TAU, clamp } from '../../core/math.js';
import { panelAt, roofLift, roofOver, roofPanels, roofUnder } from '../../core/roof.js';
import { budget, count, emits, pick, rand, rgb } from './util.js';

const P = FX.pit, F = RENDER.roof.fall, R = BREACH.roof;

/** Its effects on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createPitEffects(fx) {
  const { smokePuff, droplet, fireball, spark, dustRing, transient, flash, ground, em } = fx, W = BREACH.arena[0];
  const dust = rgb(P.dust), lit = rgb(P.lit), ember = rgb(P.ember), falls = [], cracks = [];
  const { top: T, under: U } = P.hit, dark = rgb(T.dark), crumb = rgb(U.dust), room = budget([U.most, U.most / 2]);
  const mouth = BREACH_RECIPE.special.pit.bays.find((b) => b.kind === 'mouth');
  let wave = null; // {x, y, t}

  /** A piece as wide as `r` comes down at (x, y): dust thrown out, more that stands over it. */
  function land(x, y, r) {
    const y0 = ground(x, y);
    dustRing(x, y, y0, r, count(P.ring * em, 3), { ...P.land, c: dust });
    for (let i = count(P.puffs * em, 1); i > 0; i--) {
      smokePuff(x + rand(-r, r) * 0.6, y0 + rand(10, 60), y + rand(-r, r) * 0.6, rand(-30, 30), pick(P.rise), rand(-30, 30), Math.random() < 0.3 ? lit : dust, r * 0.4, r * rand(1, 1.7), pick(P.life), 12, 0.8, 0, y0, 0, null, P.opacity);
    }
  }

  /** A strike of radius r bursts on the back of the roof: its crust flies up in clods with the fire. */
  function burst(x, y, r) {
    const y0 = roofOver(x, y), n = count(T.clods * em, 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = pick(T.up), out = rand(0.2, 1) * T.out, s = pick(T.size);
      droplet(x + Math.cos(a) * r * 0.12, y0 + 4, y + Math.sin(a) * r * 0.12, Math.cos(a) * out, v, Math.sin(a) * out, Math.random() < 0.6 ? dark : dust, s, s * 1.5, pick(T.life), 0, 0.25, 0, y0 - 40, Math.random() < 0.4 ? 0.5 : 0, T.gravity, 1, 0.5);
    }
    for (let i = 0; i < T.fire[0]; i++) fireball(x + rand(-r, r) * 0.25, y0 + 12, y + rand(-r, r) * 0.25, 0, r * 0.8, 0, ember, 1, r * 0.2, r * T.fire[1], rand(0.4, 0.8), r * 0.5, 2, 0, y0);
    for (let i = count(T.smoke * em, 1); i > 0; i--) smokePuff(x + rand(-r, r) * 0.4, y0 + 14, y + rand(-r, r) * 0.4, rand(-20, 20), rand(40, 120), rand(-20, 20), Math.random() < 0.5 ? dark : dust, r * 0.3, r * rand(0.8, 1.3), rand(2.2, 4), 14, 0.7, 0, y0, 0.2, null, 0.7);
    dustRing(x, y, y0, r * 0.8, count(5 * em, 3), { ...P.land, c: dust });
  }

  /** And what it shakes from the ceiling under it: crumbs of stone and veils of dust that sink through the dark. */
  function shake(x, y, r) {
    if (!room(fx.now)) return;
    const wide = r * U.wide;
    for (let i = count(U.crumbs * em, 3); i > 0; i--) {
      const px = x + rand(-1, 1) * wide, py = y + rand(-1, 1) * wide, s = pick(U.size);
      droplet(px, roofUnder(px, py) - 20, py, rand(-8, 8), rand(-60, 0), rand(-8, 8), Math.random() < 0.25 ? dark : crumb, s, s, rand(1.4, 1.9), 0, 0.05, rand(0, 0.5), ground(px, py), 0, U.fall, 1, 0.6);
    }
    for (let i = count(U.veils * em, 1); i > 0; i--) {
      const px = x + rand(-1, 1) * wide, py = y + rand(-1, 1) * wide;
      smokePuff(px, roofUnder(px, py) - 30, py, rand(-6, 6), -90, rand(-6, 6), crumb, 18, rand(60, 125), pick(U.life), -75, 0.9, rand(0, 0.3), ground(px, py), 0, null, U.opacity, 1.6);
    }
  }

  /** Before it lets go it cracks: crumbs and dust all over the ground under it, more and more of them, most around the player. */
  function creak(c, player, dt) {
    const { n: [few, many], near, r } = P.crack, n = few + (many - few) * Math.min(1, c.t / R.fall.cracks), { from, to, x0, x1 } = roofPanels[c.panel];
    for (let i = emits(n * em * dt); i > 0; i--) {
      const close = Math.random() < near, x = close ? player.x + rand(-1, 1) * r : rand(Math.max(0, x0), Math.min(W, x1)), y = close ? player.y + rand(-1, 1) * r : rand(Math.max(0, to), from);
      if (panelAt(x, y) === c.panel) shake(x, y, r / 4);
    }
    return (c.t += dt) < R.fall.cracks + R.fall.lands;
  }

  /** The front that runs over a panel as it lets go, from the gate or whoever broke it on; its pieces land a little later (F.gravity). */
  function crumble(f, dt) {
    const before = f.t;
    f.t += dt;
    const { from, to, x0, x1 } = roofPanels[f.panel], far = Math.hypot(Math.max(f.x - Math.max(0, x0), Math.min(W, x1) - f.x), Math.max(from - f.y, f.y - to)), last = far / R.fall.speed + P.settle;
    for (let i = emits((P.pieces * em * dt * R.fall.speed) / far); i > 0; i--) {
      const d = Math.max(0, f.t - F.after) * R.fall.speed + rand(-200, 60);
      let x = 0, y = 0, inside = false;
      for (let tries = 0; tries < 8 && !inside && d >= 0; tries++) {
        const a = Math.random() * TAU;
        x = f.x + Math.cos(a) * d;
        y = f.y + Math.sin(a) * d;
        inside = x > -100 && x < W + 100 && y > to && panelAt(x, y) === f.panel;
      }
      if (!inside) continue;
      f.due.push([f.t + Math.sqrt((2 * roofLift(R, W, x)) / F.gravity) * rand(0.95, 1.2), x, y, pick(P.size)]);
      const top = roofUnder(x, y);
      smokePuff(x, top, y, 0, -30, 0, dust, 30, rand(70, 130), rand(1.4, 2.4), -20, 0.8, 0, ground(x, y), 0, null, 0.55); // where it broke off
      if (Math.random() < 0.4) flash(x, top - 20, y, rand(30, 70), ember, 0.9, 0.25);
    }
    f.due = f.due.filter(([t, x, y, r]) => {
      if (t > f.t) {
        const left = t - f.t, high = ground(x, y) + roofLift(R, W, x) - (F.gravity / 2) * Math.max(0, Math.sqrt((2 * roofLift(R, W, x)) / F.gravity) - left) ** 2;
        if (Math.random() < P.trail * em * dt) smokePuff(x + rand(-r, r) * 0.5, high, y + rand(-r, r) * 0.5, rand(-20, 20), -60, rand(-20, 20), Math.random() < 0.4 ? lit : dust, r * 0.25, r * rand(0.5, 0.9), rand(1.4, 2.6), 8, 0.6, 0, ground(x, y), 0, null, 0.6); // it streams off what falls
        return true;
      }
      land(x, y, r);
      return false;
    });
    if (before < F.after && f.t >= F.after) transient('shock', f.x, f.y, ground(f.x, f.y), 700, 1.2, ember, 0.3);
    return f.t < last;
  }

  /** The cry runs over the ground: dust leaps up along a ring that widens and thins out. */
  function shudder(dt) {
    const S = P.wave, r = wave.t * S.speed, left = clamp(1 - r / S.reach, 0, 1);
    for (let i = emits(S.rate * em * dt * (0.3 + 0.7 * left)); i > 0; i--) {
      const a = Math.random() * TAU, d = r + rand(-1, 1) * S.wide, x = wave.x + Math.cos(a) * d, y = wave.y + Math.sin(a) * d;
      if (d < 0 || x < -300 || x > W + 300 || y < -500 || y > BREACH.arena[1]) continue;
      const y0 = ground(x, y), v = S.push * (0.4 + 0.6 * left);
      smokePuff(x, y0 + 8, y, Math.cos(a) * v, pick(S.up), Math.sin(a) * v, Math.random() < 0.4 ? lit : dust, 26, rand(70, 150) * (0.5 + 0.5 * left), pick(S.life), 10, 0.7, 0, y0, 0, null, S.opacity * (0.35 + 0.65 * left));
    }
    wave.t += dt;
    if (r > S.reach) wave = null;
  }

  /** Warm dust that drifts out of the open mouth, a few embers in it. */
  function breathe(dt, strength) {
    const B = P.breath, x0 = mouth.at, y = -mouth.deep * 0.35;
    for (let i = emits(B.rate * em * dt * strength); i > 0; i--) {
      const x = x0 + rand(-1, 1) * B.wide, y0 = ground(x, y);
      smokePuff(x, y0 + rand(20, B.high), y, rand(-14, 14), rand(2, 16), B.push * rand(0.5, 1) * strength, lit, 90, rand(180, 300), pick(B.life), 8, 0.12, 0, y0, 0, null, B.opacity);
      if (Math.random() < 0.6) spark(x, y0 + rand(10, B.high * 0.6), y + 60, rand(-20, 20), rand(10, 50), B.push * rand(0.6, 1.3), ember, 1.3, rand(3, 6), 1.6, 0.5, -8, 0.3, 0.04, y0);
    }
  }

  return {
    handlers: {
      roofHit: ({ x, y, r }) => {
        burst(x, y, r);
        shake(x, y, r);
      },
      roofCrack: ({ panel }) => cracks.push({ panel, t: 0 }),
      roofFall: ({ panel, x, y }) => falls.push({ panel, x, y, t: 0, due: [] }),
      scream: ({ x, y }) => { wave = { x, y, t: 0 }; },
    },
    draw({ breach, player }, dt) {
      if (!breach) return;
      for (let i = cracks.length - 1; i >= 0; i--) if (!creak(cracks[i], player, dt)) cracks.splice(i, 1);
      for (let i = falls.length - 1; i >= 0; i--) if (!crumble(falls[i], dt)) falls.splice(i, 1);
      if (wave) shudder(dt);
      const open = breach.doneT - P.breath.after;
      if (open > 0) breathe(dt, 1 + P.breath.cry * clamp(1 - Math.abs(breach.doneT - BREACH.scream.after - 3) / 4, 0, 1));
    },
  };
}
