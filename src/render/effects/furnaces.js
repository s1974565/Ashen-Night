// The swarm's furnaces (models/swarm/planted.js `furnace`), those of its bases and those behind its gates: the glow of their mouths and chimneys, smoke
// and embers, the line of light that feeds a screen or a shield, and how one goes up. All of it only while they burn. Those outside the shield of the last base pour a broad stream of light into it, which
// tears off as one goes out.
import { BASES, ENEMIES, FX } from '../../config/index.js';
import { sideAt } from '../../core/dome.js';
import { TAU, lerp } from '../../core/math.js';
import { drawBeads, drawDuct, straight } from './duct.js';
import { count, emits, memo, pick, rand, rgb } from './util.js';
import { DECAL } from './decals.js';
import { MARK } from './marks.js';

const F = FX.furnace, NONE = [], topOf = ({ type }) => ENEMIES[type].height;
// where a feed meets the dome over a core
const DOME = { out: ENEMIES.nest.radius * FX.base.screen.r * 0.75, up: ENEMIES.nest.height * FX.base.screen.h * 0.66 };

/** The furnaces' effects on the shared toolkit; combat: the combat effects (for blasts). Returns {handlers, draw(world, dt)}. */
export function createFurnaceEffects(fx, combat) {
  const { smokePuff, spark, sparkBurst, flash, transient, streaks, marks, decals, lights, em, ground, camPos } = fx;
  const color = memo((css) => rgb(css)), warm = color(F.color), hot = color(F.hot);

  /** Glow, smoke and embers of one that burns, k: how brightly. */
  function burn(f, k, dt) {
    const { id, x, y } = f, y0 = ground(x, y), TOP = topOf(f), size = TOP / ENEMIES.furnace.height, breath = k * (1 + 0.12 * Math.sin(fx.now * 3.3 + id)), lift = fx.through(x, y0 + TOP, y, F.floor) * breath, [wx, wz] = fx.wind();
    streaks.glow(x, y0 + TOP, y, F.chimney.size * size, hot, F.chimney.gain * lift);
    streaks.glow(x, y0 + TOP * F.belly.at, y, F.belly.size * size, warm, F.belly.gain * lift);
    marks.add(MARK.GLOW, x, y0 + FX.telegraph.lift, y, 0, F.ground.size * size, F.ground.size * size, 0, warm, F.ground.gain * breath, 0, 0);
    const S = F.smoke, E = F.embers;
    for (let i = emits(S.rate * k * em * dt); i > 0; i--) {
      smokePuff(x + rand(-5, 5), y0 + TOP + 8, y + rand(-5, 5), wx, pick(S.up), wz, color(S.color), S.size[0], S.size[1] * rand(0.7, 1.2),
        pick(S.life), S.rise, 0.5, 0, y0, S.heat, null, S.opacity);
    }
    for (let i = emits(E.rate * k * em * dt); i > 0; i--) {
      spark(x + rand(-7, 7), y0 + TOP + 4, y + rand(-7, 7), wx + rand(-18, 18), pick(E.up), wz + rand(-18, 18), warm, E.gain, pick(E.life),
        E.width, E.width * 0.3, -14, 0.5, 0.05, y0);
    }
  }

  /** The line of light from the chimney of f to its screen at three (x, y, z), with a bead that runs along it. */
  function feed(f, x, y, z, k) {
    const L = F.feed, y0 = ground(f.x, f.y) + topOf(f), u = (fx.now * L.beads + f.id * 0.37) % 1;
    streaks.add(f.x, y0, f.y, x, y, z, L.width, warm, L.gain * k, 0.6);
    streaks.glow(lerp(f.x, x, u), lerp(y0, y, u), lerp(f.y, z, u), L.bead, hot, L.beadGain * k);
  }

  const streams = new Map(); // id of a furnace -> {at (duct.js), t: s since it tore, null while it runs}

  /** What a furnace pours into the shield it lives outside of, or once it is out what is left of that: it is gone from the furnace on. */
  function stream(f, shield, dt) {
    const S = F.stream;
    if (!streams.has(f.id)) {
      const [ex, ey, ez] = sideAt(shield, f.x, f.y, BASES.shield.fed);
      streams.set(f.id, { at: straight([f.x, ground(f.x, f.y) + topOf(f), f.y], [ex, ez, ey]), t: null });
    }
    const s = streams.get(f.id), seen = fx.through(...s.at(1), S.floor);
    if (f.dead && s.t === null) {
      s.t = 0;
      for (let i = count(S.sparks * em, 12); i > 0; i--) spark(...s.at(Math.random()), rand(-90, 90), rand(-40, 120), rand(-90, 90), hot, 2, rand(0.6, 1.8), 2, 0.5, 260, 0.6, 0.05, ground(f.x, f.y));
    }
    if (s.t !== null) s.t += dt;
    const torn = s.t === null ? 0 : s.t / S.tears, k = seen * (torn ? (1 - torn) * rand(0.6, 1.7) : 1 + 0.12 * Math.sin(fx.now * 5 + f.id));
    if (torn >= 1) return;
    drawDuct(streaks, s.at, S.glow, warm, k, torn);
    drawDuct(streaks, s.at, S.core, hot, k, torn);
    streaks.glow(...s.at(1), S.crown.size, warm, S.crown.gain * k);
    if (!torn) drawBeads(streaks, s.at, S.run, hot, seen, fx.now + f.id * 0.37);
  }

  const near = (x, y) => (x - camPos.x) ** 2 + (y - camPos.z) ** 2 < F.range * F.range;

  function ofBase({ x, y, state, shield, def, furnaces = NONE }, dt) {
    if (state === 'done' || !furnaces.length || !near(x, y)) return;
    const y0 = ground(x, y), fed = shield && def?.takes;
    for (const f of furnaces) {
      if (fed) stream(f, shield, dt);
      if (f.dead) continue;
      const dx = f.x - x, dy = f.y - y, k = DOME.out / Math.max(1, Math.hypot(dx, dy));
      burn(f, 1, dt);
      if (!fed) feed(f, x + dx * k, y0 + DOME.up, y + dy * k, 1);
    }
  }

  function ofGate({ x, y, dead, sealed, furnaces, shield }, dt) {
    if (dead || !near(x, y)) return;
    const k = sealed ? F.asleep : 1;
    for (const f of furnaces) {
      if (f.dead) continue;
      burn(f, k, dt);
      if (shield) feed(f, shield.x, shield.ground + shield.h, shield.y, k);
    }
  }

  /** One is out: its fire leaves it all at once, through the mouths and the chimney. */
  function burst(ev) {
    const D = F.down, E = D.embers, { x, y } = ev, y0 = ground(x, y), TOP = ENEMIES.furnace.height;
    combat.explosion(x, y, D.blast, true, 'furnace', D.lift);
    sparkBurst(x, y0 + TOP * 0.8, y, count(D.fountain * em, 8), D.speed, hot, D.life, 2, 320, 0.05, y0 + 0.5, 0.2);
    flash(x, y0 + TOP * 0.5, y, D.flash, hot, 1.3, 0.3, 1.5);
    transient('shock', x, y, y0, D.shock, 0.7, warm, 0.35);
    lights.pulse(x, y0 + TOP * 0.7, y, F.color, D.light, D.reach, D.lightLife);
    decals.add(x, y, D.scorch, DECAL.SCORCH, fx.now);
    const [wx, wz] = fx.wind();
    for (let i = count(E.count * em, 6); i > 0; i--) { // they hang in the air long after
      const a = Math.random() * TAU, d = Math.random() * E.spread;
      spark(x + Math.cos(a) * d, y0 + rand(20, TOP), y + Math.sin(a) * d, wx + rand(-40, 40), pick(E.up), wz + rand(-40, 40), warm, 1.8, pick(E.life),
        E.width, E.width * 0.3, -10, 0.7, 0.05, y0, rand(0, 0.4));
    }
  }

  return {
    handlers: { furnaceDown: burst },
    draw(w, dt) {
      for (const base of w.bases ?? NONE) ofBase(base, dt);
      for (const gate of w.barriers ?? NONE) ofGate(gate, dt);
    },
  };
}
