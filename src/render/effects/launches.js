// The planes leave the ark (event `launch`): out of the lit rows of its hangars in lines, light after light, that fall away behind the field, from where the wing comes in (fleetplanes.js).
// From then on one goes and one comes home every now and then. They are lights and nothing else, a function of the time since then.
import { ARK, ARMADA } from '../../config/index.js';
import { aboardArk, arkAt, BAYS } from '../../core/ark.js';
import { hermite } from '../../core/curve.js';
import { smoothstep, TAU } from '../../core/math.js';
import { hash, rgb } from './util.js';

const S = ARK.stream;

export function createLaunches(fx, tracers) {
  const drive = rgb(S.color), warm = rgb(S.warm), ship = {}, from = {}, out = {}, p = {}, way = { T: S.time };

  /** Light j out of bay b, `since` s after it left; home: the other way, back into it. */
  function draw(b, j, since, w, home = false) {
    const t = home ? S.time - since : since, tail = home ? -S.tail : S.tail, bay = BAYS[b], id = b * 7.3 + j * 1.9, a = hash(id) * TAU, far = Math.sqrt(hash(id + 0.4)) * S.spread;
    aboardArk(ship, bay.at, from); aboardArk(ship, [bay.at[0] + 0.5, bay.at[1] - 0.45, bay.at[2] + bay.out], out);
    const k = S.out / ARK.scale, dx = (out.x - from.x) * k, dy = (out.y - from.y) * k, dz = (out.z - from.z) * k;
    Object.assign(way, { x0: from.x, y0: from.y, z0: from.z, vx0: dx, vy0: dy, vz0: dz, x1: w.arena.w / 2 + Math.cos(a) * far, y1: S.height * (0.7 + 0.6 * hash(id + 0.8)), z1: w.arena.h / 2 + S.south + Math.sin(a) * far, vx1: 0, vy1: 0, vz1: -S.speed });
    hermite(way, t / S.time, p);
    const gain = smoothstep(0, 0.12, t) * (1 - smoothstep(S.time * 0.72, S.time, t)), d = Math.hypot(p.x - fx.camPos.x, p.y - fx.camPos.y, p.z - fx.camPos.z), wide = d * S.least;
    tracers.add(p.x - p.dx * tail, p.y - p.dy * tail, p.z - p.dz * tail, p.x, p.y, p.z, wide * 0.7, drive, S.gain * gain, 0);
    tracers.glow(p.x, p.y, p.z, wide * 1.7, t < 0.8 ? warm : drive, S.gain * gain);
  }

  return {
    draw(w) {
      const { fleet } = w, since = fleet ? w.time - fleet.t0 - ARMADA.wing.leaves : -1;
      if (since < 0) return;
      arkAt(w.arena, w.time - fleet.t0, ship);
      if (since < S.time + S.over) for (let b = 0; b < BAYS.length; b++) for (let j = 0; j < S.each; j++) {
        const left = since - (j + 0.6 * hash(b * 3.1)) * (S.over / S.each);
        if (left > 0 && left < S.time) draw(b, j, left, w);
      }
      const late = since - S.over;
      for (let k = Math.max(0, Math.ceil((late - S.time) / S.next)); k * S.next < late; k++) for (const home of [false, true]) draw(Math.floor(hash(k * 5.7 + (home ? 0.5 : 0)) * BAYS.length), k, late - k * S.next, w, home);
    },
  };
}
