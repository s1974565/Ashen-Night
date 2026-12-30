// How a wall ends, the defence's or the swarm's: when its gates give way (render/props/gates.js breaks them) what stands at both ends of the opening goes up one after the other, and
// sparks rain down along it; the great leaf of a flood door comes down flat before it. A gate of the swarm's goes in a wave of
// fire that runs along its own stretch of the wall. Where a giant strikes a door the steel glows. Sparks where the player leans on a wall that nobody gets over.
import { FX, PROPS } from '../../config/index.js';
import { besideGate } from '../../core/gate.js';
import { clamp } from '../../core/math.js';
import { lagOf } from '../screens.js';
import { rgb, rand, pick, count } from './util.js';

const G = FX.gate, P = PROPS.gate, NONE = [];

/** The falling gates on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createGateEffects(fx, combat) {
  const { spark, flash, dustRing, smokePuff, transient, lights, ground } = fx;
  const cool = rgb(G.shreds.color, G.shreds.gain), fire = rgb(G.hostile, G.shreds.gain), wave = rgb(G.line.color),
    lean = rgb(G.touch.color), smoke = rgb('#2c2826'), snow = rgb('#8f9aa8'), steel = rgb('#6d7780'), glow = rgb(G.struck.color), hot = rgb(G.struck.hot);
  const down = new WeakMap(); // gate -> s since it broke, less than 0 while it still holds on
  const struck = []; // {x, y, z, t}: where giants' blows still glow
  let met = false; // the first frame is over: from now on a gate that lies open was broken in front of the player

  function shreds(s) {
    const S = G.shreds, shred = s.hostile ? fire : cool;
    for (let i = count(S.count * fx.em); i > 0; i--) {
      const [x, z] = besideGate(s, rand(-1, 1) * s.half), y = ground(x, z);
      spark(x, y + rand(0.1, 1) * (s.hostile ? P.pylon.height : P.door.leaf.top), z, rand(-1, 1) * S.speed, rand(-0.2, 1) * S.speed, rand(-1, 1) * S.speed, shred, 1,
        pick(S.life), S.width, S.width * 0.3, S.gravity, 0.6, 0.05, y + 0.5);
    }
    lights.pulse(s.x, ground(s.x, s.y) + P.light.height, s.y, s.hostile ? G.hostile : G.shreds.color, G.light, G.reach, G.lightLife);
  }

  /** The blast in pylon i, when its turn has come between two frames. */
  function blast(s, i, from, to) {
    const at = (s.hostile ? P.fall.masts : P.door.fall.leaves)[i], side = i ? 1 : -1;
    if (from <= at && to > at) combat.explosion(...besideGate(s, side * (s.half + P.pylon.outside)), s.hostile ? G.blast : G.door.blast, true, 'structure', P.pylon.foot);
  }

  /** The great leaf of a door comes down flat on the ground in front of it: the snow is thrown up all along it. */
  function slam(s, from, to) {
    const { leaf, dur } = P.door.fall, at = leaf + dur, S = G.door.slam;
    if (s.hostile || from > at || to <= at) return;
    const [x, y] = besideGate(s, 0, -S.out), y0 = ground(x, y);
    transient('shock', x, y, y0, S.wave, S.life, cool, 0.35);
    dustRing(x, y, y0, S.dust, S.ring);
    for (let i = count(S.puffs * fx.em, 6); i > 0; i--) {
      const [px, py] = besideGate(s, rand(-1, 1) * s.half, -rand(0.2, 2.4) * S.out), floor = ground(px, py);
      smokePuff(px, floor + rand(4, 30), py, rand(-90, 90), rand(40, 130), rand(-90, 90), snow, 36, rand(110, 200), rand(1.8, 3.4), 24, 0.8, 0, floor, 0.6);
    }
  }

  /** A gate of the swarm's gives way: a flash, and from there sparks, dust and embers run out along its stretch of the wall. */
  function breakGate({ x, y }) {
    const L = G.line, y0 = ground(x, y), h = P.pylon.height, along = () => rand(-1, 1) * L.reach;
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

  /** Where the player leans on such a wall it spits at them. */
  function touch({ x, y }) {
    const T = G.touch, z = y - T.back, y0 = ground(x, y);
    for (let i = count(T.sparks * fx.em, 3); i > 0; i--) {
      spark(x + rand(-1, 1) * T.side, y0 + pick(T.height), z, rand(-1, 1) * T.speed, rand(-0.2, 0.8) * T.speed, rand(0.1, 0.8) * T.speed, lean, 1.6,
        pick(T.life), T.width, T.width * 0.3, 260, 0.6, 0.04, y0 + 0.5);
    }
    flash(x + rand(-1, 1) * T.side, y0 + pick(T.height), z, T.flash, lean, 0.7, 0.14);
  }

  /** A giant's blow on a door: it rings, the steel glows where it was hit, ice and plates fly off. */
  function strike({ name, x, y, share }) {
    const S = G.struck, s = fx.world.structures.find((o) => o.name === name && o.half), k = clamp(share * 4, 0.35, 1);
    if (!s) return;
    const [px, py] = besideGate(s, rand(-0.6, 0.6) * s.half, -S.out), y0 = ground(...besideGate(s, 0, 40)), h = P.door.leaf.top * S.high;
    struck.push({ x: px, y: y0 + h, z: py, t: 0, k });
    if (struck.length > S.most) struck.shift();
    flash(px, y0 + h, py, S.flash * k, hot, 1.2, 0.2);
    transient('shock', x, y, y0, S.wave * k, 0.7, hot, 0.3);
    for (let i = count(S.sparks * k * fx.em, 8); i > 0; i--) {
      spark(px + rand(-30, 30), y0 + h + rand(-20, 30), py, rand(-1, 1) * S.speed, rand(-0.1, 1) * S.speed, rand(-1, 0.6) * S.speed, hot, 2, rand(0.5, 1.3), 1.8, 0.4, 420, 0.6, 0.05, y0);
    }
    for (let i = count(S.chunks * k * fx.em, 3); i > 0; i--) {
      const [cx, cy] = besideGate(s, rand(-1, 1) * s.half, rand(-30, 60));
      fx.debris.spawn(cx, y0 + rand(20, 120), cy, y0, rand(60, 200), rand(2, 7), steel);
    }
    dustRing(x, y, y0, S.dust * k, S.puffs);
  }
  function drawStruck(dt) {
    const S = G.struck;
    for (let i = struck.length - 1; i >= 0; i--) {
      const g = struck[i];
      if ((g.t += dt) > S.life) { struck.splice(i, 1); continue; }
      const left = (1 - g.t / S.life) ** 2 * g.k;
      fx.streaks.glow(g.x, g.y, g.z, S.size, glow, S.gain * left);
      fx.streaks.glow(g.x, g.y, g.z, S.size * 0.35, hot, S.gain * left * left);
    }
  }

  function drawFall(s, dt) {
    const from = down.get(s) ?? (met ? -lagOf(s) : P.fall.dur), to = from + dt;
    if (from <= 0 && to > 0) shreds(s);
    blast(s, 0, from, to);
    blast(s, 1, from, to);
    slam(s, from, to);
    down.set(s, to);
  }

  return {
    handlers: {
      lineBreak: breakGate,
      gateOpen: breakGate,
      gateStruck: strike,
      barrierTouch: touch,
    },
    draw(w, dt) {
      for (const s of w.structures) if (s.half && s.hp <= 0) drawFall(s, dt);
      for (const s of w.barriers ?? NONE) if (s.dead) drawFall(s, dt);
      drawStruck(dt);
      met = true;
    },
  };
}
