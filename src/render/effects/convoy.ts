// What the convoy's carriers (sim/director/convoy.ts) throw up as they drive: the wheels' dust, or spray off a wet road. Their exhaust and fire
// are plumes of the props (render/props/convoy.ts).
import type { World } from '../../sim/types.ts';
import type { Truck } from '../../sim/director.ts';
import type { Toolkit } from './toolkit.ts';
import { CONVOY, FX, PROPS } from '../../config/index.ts';
import { dist2 } from '../../core/math.ts';
import { WET, emits, pick, rand } from './util.ts';

const convoyWheelsLook = FX.convoyWheels, { L: carrierModel, W: HALF } = PROPS.carrier;

export function createConvoyEffects(fx: Toolkit) {
  const { droplet, ground, surface, surfaceDust, camPos } = fx, spray = surfaceDust('shallow');

  function wheels(truck: Truck, gain: number, wet: boolean, dt: number) {
    const cosine = Math.cos(truck.heading), sine = Math.sin(truck.heading), size = wet ? convoyWheelsLook.spray : convoyWheelsLook.dust;
    for (let count = emits(convoyWheelsLook.rate * gain * fx.em * dt); count > 0; count--) {
      const back = -carrierModel * rand(0.2, 0.5), side = (Math.random() < 0.5 ? -1 : 1) * HALF * rand(0.8, 1.15), posX = truck.x + cosine * back - sine * side, posZ = truck.y + sine * back + cosine * side, groundY = ground(posX, posZ);
      const out = rand(0.1, 0.4) * Math.sign(side), speed = truck.v * convoyWheelsLook.drag;
      droplet(posX, groundY + 2, posZ, cosine * speed - sine * out * truck.v, pick(size.up) * gain, sine * speed + cosine * out * truck.v, wet ? spray : surfaceDust(surface(posX, posZ)), size.size[0], size.size[1] * rand(0.8, 1.2),
        pick(size.life), size.rise, 1.6, 0, groundY, 0, size.fall, size.alpha);
    }
  }
  return {
    handlers: {},
    draw(world: World, dt: number) {
      if (!world.convoy) return;
      const rain = ['rain', 'storm'].includes(fx.map?.weather?.kind);
      for (const truck of world.trucks) {
        if (truck.state === 'lost' || truck.v < convoyWheelsLook.from || dist2(truck.x, truck.y, camPos.x, camPos.z) > convoyWheelsLook.range ** 2) continue;
        wheels(truck, truck.v / CONVOY.drive.speed, rain || WET.has(surface(truck.x, truck.y)), dt);
      }
    },
  };
}
