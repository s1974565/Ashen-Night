// A tank or a car going up: a fireball under a mushroom of smoke, a shock along the ground, burning debris and the fire it leaves.
import type { Toolkit } from '../toolkit.ts';
import type { Ev } from '../../types.ts';
import { FX } from '../../../config/index.ts';
import { TAU } from '../../../core/math.ts';
import { rgb, rand, pick, count } from '../util.ts';
import { DECAL } from '../decals.ts';
import { SHAPE } from './materials.ts';

interface ChainHandlers {
  burner: ReturnType<typeof import('./burners.ts').createBurners>['burner'];
  endNear: ReturnType<typeof import('./tankwarnings.ts').createTankWarnings>['endNear'];
}

const CB = FX.chainBlast;
const FIRE = rgb(FX.explosion.fireColor, FX.explosion.fire.gain);
const STEM = rgb(CB.stem.color), CAP = rgb(CB.cap.color), HULL = rgb(CB.car.color);

/** burner: that of burners.ts; endNear: that of tankwarnings.ts. Returns chainBlast(ev). */
export function createChainBlast(fx: Toolkit, { burner, endNear }: ChainHandlers) {
  const { em, ground, fireball, smokePuff, dustRing, transient, decals, debris, lights, varied } = fx;

  function mushroom(posX: number, posZ: number, floor: number, radius: number) {
    const FB = CB.fireball;
    for (let index = 0, amount = count(FB.count * em, 3); index < amount; index++) {
      const angle = Math.random() * TAU, distance = rand(0, 0.3) * radius;
      fireball(posX + Math.cos(angle) * distance, floor + radius * rand(0.15, 0.4), posZ + Math.sin(angle) * distance, Math.cos(angle) * radius * 0.4, radius * 0.4, Math.sin(angle) * radius * 0.4,
        FIRE, rand(0.9, 1.25), radius * FB.size[0], radius * FB.size[1], pick(FB.life), radius * FB.rise, 1.4, rand(0, 0.12), floor);
    }
    const ST = CB.stem;
    for (let index = 0, amount = count(ST.count * em, 3); index < amount; index++) {
      const share = index / Math.max(1, amount - 1);
      smokePuff(posX + rand(-0.1, 0.1) * radius, floor + radius * 0.3, posZ + rand(-0.1, 0.1) * radius, rand(-0.05, 0.05) * radius, radius * ST.rise * (0.6 + 0.4 * share), rand(-0.05, 0.05) * radius,
        STEM, radius * ST.size[0], radius * ST.size[1], pick(ST.life), radius * ST.rise * (0.5 + 0.5 * share), 0.8, share * 0.35, floor, ST.heat);
    }
    const CP = CB.cap;
    for (let index = 0, amount = count(CP.count * em, 4); index < amount; index++) {
      const angle = (index / amount) * TAU + rand(-0.2, 0.2);
      smokePuff(posX + Math.cos(angle) * radius * 0.25, floor + radius * CP.height * rand(0.9, 1.1), posZ + Math.sin(angle) * radius * 0.25,
        Math.cos(angle) * radius * CP.spread, radius * 0.12, Math.sin(angle) * radius * CP.spread,
        CAP, radius * CP.size[0], radius * CP.size[1], pick(CP.life), radius * 0.1, 0.7, pick(CP.delay), floor, CP.heat);
    }
  }

  function burningDebris(ev: Ev<'chainBlast'>, posX: number, posZ: number, floor: number, radius: number) {
    const BU = CB.burning;
    for (let index = 0, amount = count(BU.count * em, 2); index < amount; index++) {
      const angle = Math.random() * TAU, sp = pick(BU.speed);
      debris.launch(posX, floor + radius * 0.2, posZ, floor, Math.cos(angle) * sp * rand(0.2, 0.55), sp * rand(0.6, 1), Math.sin(angle) * sp * rand(0.2, 0.55),
        pick(BU.size), varied(fx.C.rock, 0.7), 2, SHAPE.chunk, rand(5, 8), 0.3);
    }
    if (CB.car.kinds.includes(ev.kind)) {
      const angle = Math.random() * TAU, sp = pick(CB.car.speed);
      debris.launch(posX, floor + 10, posZ, floor, Math.cos(angle) * sp * 0.25, sp, Math.sin(angle) * sp * 0.25, Math.min(FX.debris.maxSize * 3, radius * CB.car.size * 0.2),
        HULL, 2, SHAPE.slab, rand(9, 13), 0.25);
    }
  }

  return function chainBlast(ev: Ev<'chainBlast'>) {
    if (!Number.isFinite(ev.x + ev.y)) return;
    const radius = ev.radius > 0 ? ev.radius : 150;
    const posX = ev.x, posZ = ev.y, groundY = ground(posX, posZ);
    endNear(ev);
    mushroom(posX, posZ, groundY, radius);
    const SH = CB.shock;
    transient('shock', posX, posZ, groundY, radius * SH.grow, SH.life, fx.C.ring, SH.gain);
    transient('shockDome', posX, posZ, groundY, radius * SH.grow * 0.5, SH.life * 0.7, fx.C.ring);
    dustRing(posX, posZ, groundY, radius * 0.7, count(SH.dust * em, 4), { ...fx.blastDust(fx.surface(posX, posZ)), speed: SH.dustSpeed });
    burningDebris(ev, posX, posZ, groundY, radius);
    burner(posX, posZ, radius * CB.fire.radius, pick(CB.fire.life));
    const lightLook = CB.light;
    lights.pulse(posX, groundY + radius * 0.6, posZ, lightLook.color, lightLook.level, radius * lightLook.reach, lightLook.life);
    decals.add(posX, posZ, radius * 0.7, DECAL.EMBER, fx.now);
  };
}
