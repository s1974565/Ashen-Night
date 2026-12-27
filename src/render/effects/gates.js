// How a wall ends, the defence's or the swarm's: when its gates give way (render/props/gates.js breaks the pylons and tears the curtain) the
// generators in both pylons go up one after the other, and shreds of light rain down along the opening. A gate of the swarm's goes in a wave of
// fire that runs along its own stretch of the wall. Sparks where the player leans on a curtain. Turrets left behind or run out blow
// their charges.
import { FX, PROPS } from '../../config/index.js';
import { lagOf } from '../screens.js';
import { rgb, rand, pick, count } from './util.js';

const G = FX.gate, P = PROPS.gate, NONE = [];

/** The falling gates on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createGateEffects(fx, combat) {
  const { spark, flash, dustRing, smokePuff, transient, lights, ground } = fx;
  const cool = rgb(G.shreds.color, G.shreds.gain), fire = rgb(G.hostile, G.shreds.gain), wave = rgb(G.line.color),
    lean = rgb(G.touch.color), smoke = rgb('#2c2826');
  const down = new WeakMap(); // gate -> s since it broke, less than 0 while it still holds on
  let met = false; // the first frame is over: from now on a gate that lies open was broken in front of the player

  function shreds(s) {
    const S = G.shreds, shred = s.hostile ? fire : cool;
    for (let i = count(S.count * fx.em); i > 0; i--) {
      const x = s.x + rand(-1, 1) * s.half, y = ground(x, s.y);
      spark(x, y + rand(0.1, 1) * P.curtain.height, s.y, rand(-1, 1) * S.speed, rand(-0.2, 1) * S.speed, rand(-1, 1) * S.speed, shred, 1,
        pick(S.life), S.width, S.width * 0.3, S.gravity, 0.6, 0.05, y + 0.5);
    }
    lights.pulse(s.x, ground(s.x, s.y) + P.light.height, s.y, s.hostile ? G.hostile : G.shreds.color, G.light, G.reach, G.lightLife);
  }

  /** The blast in pylon i, when its turn has come between two frames. */
  function blast(s, i, from, to) {
    const at = P.fall.masts[i], x = s.x + (i ? 1 : -1) * (s.half + P.pylon.outside);
    if (from <= at && to > at) combat.explosion(x, s.y, G.blast, true, 'structure', P.pylon.foot);
  }

  /** A gate of the swarm's gives way: a flash, and from there sparks, dust and embers run out along its stretch of the wall. */
  function breakGate({ x, y }) {
    const L = G.line, y0 = ground(x, y), h = P.curtain.height, along = () => rand(-1, 1) * L.reach;
    flash(x, y0 + h * 0.5, y, L.flash, wave, 1.5, 0.35);
    transient('shock', x, y, y0, L.wave, L.waveLife, wave, 0.4);
    dustRing(x, y, y0, L.dust, L.puffs);
    lights.pulse(x, y0 + h, y, L.color, L.light, L.lightReach, 1.2);
    for (let i = count(L.sparks * fx.em, 12); i > 0; i--) {
      const dx = along(), z = y + rand(-20, 20), floor = ground(x + dx, z);
      spark(x + dx, floor + rand(0.2, 1.3) * h, z, rand(-120, 120), rand(20, 260), rand(-160, 160), wave, 2, rand(0.5, 1.3), 1.8, 0.4, 300,
        0.7, 0.05, floor + 0.5, Math.abs(dx) / L.speed);
    }
    for (let i = count(L.embers * fx.em, 12); i > 0; i--) { // they drift over the open wall for seconds
      const dx = along(), z = y + rand(-60, 60), floor = ground(x + dx, z);
      spark(x + dx, floor + pick(L.height), z, rand(-30, 30), pick(L.up), rand(-30, 30), fire, 1.4, pick(L.life), L.width, L.width * 0.3,
        -8, 0.7, 0.05, floor, Math.abs(dx) / L.speed);
    }
    for (let i = count(L.puffs * fx.em, 4); i > 0; i--) {
      const dx = along(), floor = ground(x + dx, y);
      smokePuff(x + dx, floor + rand(10, h), y, rand(-20, 20), rand(20, 60), rand(-20, 20), smoke, 30, rand(90, 150), rand(1.6, 3),
        20, 0.8, Math.abs(dx) / L.speed, floor, 0.5);
    }
  }

  /** Where the player leans on a curtain it spits at them. */
  function touch({ x, y }) {
    const T = G.touch, z = y - T.back, y0 = ground(x, y);
    for (let i = count(T.sparks * fx.em, 3); i > 0; i--) {
      spark(x + rand(-1, 1) * T.side, y0 + pick(T.height), z, rand(-1, 1) * T.speed, rand(-0.2, 0.8) * T.speed, rand(0.1, 0.8) * T.speed, lean, 1.6,
        pick(T.life), T.width, T.width * 0.3, 260, 0.6, 0.04, y0 + 0.5);
    }
    flash(x + rand(-1, 1) * T.side, y0 + pick(T.height), z, T.flash, lean, 0.7, 0.14);
  }

  function drawFall(s, dt) {
    const from = down.get(s) ?? (met ? -lagOf(s) : P.fall.dur), to = from + dt;
    if (from <= 0 && to > 0) shreds(s);
    blast(s, 0, from, to);
    blast(s, 1, from, to);
    down.set(s, to);
  }

  return {
    handlers: {
      lineBreak: breakGate,
      gateOpen: breakGate,
      barrierTouch: touch,
      sentryEnd(ev) {
        combat.explosion(ev.x, ev.y, G.turret, false, 'rocket', G.turretLift);
      },
    },
    draw(w, dt) {
      for (const s of w.structures) if (s.half && s.hp <= 0) drawFall(s, dt);
      for (const s of w.barriers ?? NONE) if (s.dead) drawFall(s, dt);
      met = true;
    },
  };
}
