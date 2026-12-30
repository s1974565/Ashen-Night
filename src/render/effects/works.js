// The building sites of the power complex at work (world.works): sparks and blue flashes where somebody welds, chips under a hammer, earth thrown up by a bulldozer's blade, and the light of a siren.
import { FX } from '../../config/index.js';
import { TAU, dist2 } from '../../core/math.js';
import { emits, pick, rand, rgb } from './util.js';

const W = FX.works;

export function createWorksEffects(fx) {
  const { spark, lights, streaks, smokePuff, droplet, ground, camPos, em } = fx, arc = rgb(W.weld.color), hot = rgb(W.weld.sparks), dust = fx.surfaceDust('dirt'), red = rgb(W.siren.color);
  const near = (p, reach) => dist2(p.x, p.y, camPos.x, camPos.z) < reach * reach;

  /** The point of an arc: it burns in bursts, and each of them lights up whoever holds it. */
  function weld(p, i, dt) {
    const t = fx.now * 0.45 + i * 0.37, on = t % 1 < 0.72 && Math.sin(fx.now * 47 + i) > -0.7;
    if (!on) return;
    const x = p.x + Math.cos(p.face) * 9, z = p.y + Math.sin(p.face) * 9, y = ground(x, z) + 7;
    streaks.glow(x, y, z, W.weld.size * rand(0.7, 1.2), arc, 1);
    streaks.glow(x, y, z, W.weld.size * 5, arc, 0.22);
    if (near(p, W.weld.lit)) lights.pulse(x, y + 6, z, W.weld.color, W.weld.light * rand(0.5, 1.1), W.weld.reach, 0.08, p);
    for (let n = emits(W.weld.rate * em * dt); n > 0; n--) {
      const a = p.face + Math.PI + rand(-1.3, 1.3), v = rand(16, 60);
      spark(x, y, z, Math.cos(a) * v, rand(10, 60), Math.sin(a) * v, hot, rand(1, 2), rand(0.3, 0.7), 0.4, 0.12, 190, 0.6, 0.03, ground(x, z), 0, 0);
    }
  }

  function blade(d, dt) {
    if (d.v < 2 || !d.blade || !near(d, W.dozer.range)) return;
    const c = Math.cos(d.aim), s = Math.sin(d.aim);
    for (let n = emits(W.dozer.rate * em * dt); n > 0; n--) {
      const side = rand(-22, 22), x = d.x + c * 40 - s * side, z = d.y + s * 40 + c * side, g = ground(x, z);
      droplet(x, g + 3, z, c * rand(4, 20), rand(6, 26), s * rand(4, 20), dust, 4, rand(12, 20), rand(0.9, 1.7), 6, 1.6, 0, g, 0, null, 0.5);
    }
  }

  let siren = 0, at = null;
  return {
    handlers: {
      siren: (ev) => { siren = fx.now + ev.t; at = ev; },
      personDown: (ev) => { const g = ground(ev.x, ev.y); for (let i = 0; i < 4; i++) smokePuff(ev.x, g + 3, ev.y, rand(-14, 14), rand(2, 8), rand(-14, 14), dust, 4, 12, pick([0.5, 0.9]), 3, 1.6, 0, g, 0, null, 0.5); },
    },
    draw(w, dt) {
      if (!w.works) return;
      if (w.people) w.people.list.forEach((p, i) => { if (p.pose === 4 && p.state === 'work' && !p.v && near(p, W.weld.range)) weld(p, i, dt); });
      for (const d of w.works.dozers) blade(d, dt);
      if (at && fx.now < siren) for (const s of w.structures) { // it turns on the roof of whatever of the core still stands
        if (s.hp <= 0) continue;
        const a = fx.now * TAU * W.siren.turns, y = ground(s.x, s.y) + W.siren.up;
        lights.pulse(s.x + Math.cos(a) * 60, y, s.y + Math.sin(a) * 60, W.siren.color, W.siren.light, W.siren.reach, 0.1, s);
        streaks.glow(s.x, y, s.y, 26 * (1 + Math.max(0, Math.cos(a - Math.atan2(camPos.z - s.y, camPos.x - s.x))) * 2), red, 0.9);
      }
    },
  };
}
