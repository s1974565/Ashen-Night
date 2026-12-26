// A tank or a car going up: a fireball under a mushroom of smoke, a shock along the ground, burning debris and the fire it leaves.
import { FX } from '../../../config/index.js';
import { TAU } from '../../../core/math.js';
import { rgb, rand, pick, count } from '../util.js';
import { DECAL } from '../decals.js';
import { SHAPE } from './materials.js';

const CB = FX.chainBlast;
const FIRE = rgb(FX.explosion.fireColor, FX.explosion.fire.gain);
const STEM = rgb(CB.stem.color), CAP = rgb(CB.cap.color), HULL = rgb(CB.car.color);

/** burner: that of burners.js; endNear: that of tankwarnings.js. Returns chainBlast(ev). */
export function createChainBlast(fx, { burner, endNear }) {
  const { em, ground, discGround, fireball, smokePuff, dustRing, transient, decals, debris, lights, varied } = fx;

  function mushroom(x, z, g, R) {
    const FB = CB.fireball;
    for (let i = 0, n = count(FB.count * em, 3); i < n; i++) {
      const a = Math.random() * TAU, d = rand(0, 0.3) * R;
      fireball(x + Math.cos(a) * d, g + R * rand(0.15, 0.4), z + Math.sin(a) * d, Math.cos(a) * R * 0.4, R * 0.4, Math.sin(a) * R * 0.4,
        FIRE, rand(0.9, 1.25), R * FB.size[0], R * FB.size[1], pick(FB.life), R * FB.rise, 1.4, rand(0, 0.12), g);
    }
    const ST = CB.stem;
    for (let i = 0, n = count(ST.count * em, 3); i < n; i++) {
      const q = i / Math.max(1, n - 1);
      smokePuff(x + rand(-0.1, 0.1) * R, g + R * 0.3, z + rand(-0.1, 0.1) * R, rand(-0.05, 0.05) * R, R * ST.rise * (0.6 + 0.4 * q), rand(-0.05, 0.05) * R,
        STEM, R * ST.size[0], R * ST.size[1], pick(ST.life), R * ST.rise * (0.5 + 0.5 * q), 0.8, q * 0.35, g, ST.heat);
    }
    const CP = CB.cap;
    for (let i = 0, n = count(CP.count * em, 4); i < n; i++) {
      const a = (i / n) * TAU + rand(-0.2, 0.2);
      smokePuff(x + Math.cos(a) * R * 0.25, g + R * CP.height * rand(0.9, 1.1), z + Math.sin(a) * R * 0.25,
        Math.cos(a) * R * CP.spread, R * 0.12, Math.sin(a) * R * CP.spread,
        CAP, R * CP.size[0], R * CP.size[1], pick(CP.life), R * 0.1, 0.7, pick(CP.delay), g, CP.heat);
    }
  }

  function burningDebris(ev, x, z, g, R) {
    const BU = CB.burning;
    for (let i = 0, n = count(BU.count * em, 2); i < n; i++) {
      const a = Math.random() * TAU, sp = pick(BU.speed);
      debris.launch(x, g + R * 0.2, z, g, Math.cos(a) * sp * rand(0.2, 0.55), sp * rand(0.6, 1), Math.sin(a) * sp * rand(0.2, 0.55),
        pick(BU.size), varied(fx.C.rock, 0.7), 2, SHAPE.chunk, rand(5, 8), 0.3);
    }
    if (CB.car.kinds.includes(ev.kind)) {
      const a = Math.random() * TAU, sp = pick(CB.car.speed);
      debris.launch(x, g + 10, z, g, Math.cos(a) * sp * 0.25, sp, Math.sin(a) * sp * 0.25, Math.min(FX.debris.maxSize * 3, R * CB.car.size * 0.2),
        HULL, 2, SHAPE.slab, rand(9, 13), 0.25);
    }
  }

  return function chainBlast(ev) {
    if (!Number.isFinite(ev.x + ev.y)) return;
    const R = ev.radius > 0 ? ev.radius : 150;
    const x = ev.x, z = ev.y, g = ground(x, z);
    endNear(ev);
    mushroom(x, z, g, R);
    const SH = CB.shock;
    transient('shock', x, z, g, R * SH.grow, SH.life, fx.C.ring, SH.gain);
    transient('shockDome', x, z, g, R * SH.grow * 0.5, SH.life * 0.7, fx.C.ring);
    dustRing(x, z, g, R * 0.7, count(SH.dust * em, 4), { ...fx.blastDust(fx.surface(x, z)), speed: SH.dustSpeed });
    burningDebris(ev, x, z, g, R);
    burner(x, z, R * CB.fire.radius, pick(CB.fire.life));
    const L = CB.light;
    lights.pulse(x, g + R * 0.6, z, L.color, L.level, R * L.reach, L.life);
    decals.add(x, discGround(x, z, R * 0.5) + FX.decal.lift, z, R * 0.7, DECAL.EMBER, fx.now);
  };
}
