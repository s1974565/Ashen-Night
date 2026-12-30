// What the convoy's carriers (sim/director/convoy.js) throw up as they drive: the wheels' dust, or spray off a wet road. Their exhaust and fire
// are plumes of the props (render/props/convoy.js).
import { CONVOY, FX, PROPS } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { WET, emits, pick, rand } from './util.js';

const W = FX.convoyWheels, { L, W: HALF } = PROPS.carrier;

export function createConvoyEffects(fx) {
  const { droplet, ground, surface, surfaceDust, camPos } = fx, spray = surfaceDust('shallow');

  function wheels(t, k, wet, dt) {
    const c = Math.cos(t.heading), s = Math.sin(t.heading), size = wet ? W.spray : W.dust;
    for (let n = emits(W.rate * k * fx.em * dt); n > 0; n--) {
      const back = -L * rand(0.2, 0.5), side = (Math.random() < 0.5 ? -1 : 1) * HALF * rand(0.8, 1.15), x = t.x + c * back - s * side, z = t.y + s * back + c * side, g = ground(x, z);
      const out = rand(0.1, 0.4) * Math.sign(side), v = t.v * W.drag;
      droplet(x, g + 2, z, c * v - s * out * t.v, pick(size.up) * k, s * v + c * out * t.v, wet ? spray : surfaceDust(surface(x, z)), size.size[0], size.size[1] * rand(0.8, 1.2),
        pick(size.life), size.rise, 1.6, 0, g, 0, size.fall, size.alpha);
    }
  }
  return {
    handlers: {},
    draw(w, dt) {
      if (!w.convoy) return;
      const rain = ['rain', 'storm'].includes(fx.map?.weather?.kind);
      for (const t of w.trucks) {
        if (t.state === 'lost' || t.v < W.from || dist2(t.x, t.y, camPos.x, camPos.z) > W.range ** 2) continue;
        wheels(t, t.v / CONVOY.drive.speed, rain || WET.has(surface(t.x, t.y)), dt);
      }
    },
  };
}
