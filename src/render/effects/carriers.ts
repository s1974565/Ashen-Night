// The carriers' engines (sim/carriers.ts): flames and glow under each, blinking lamps, the light they throw down, and what they do to the ground: dust driven out in a
// ring, and grass and loose things torn along with it. One with a hold lights what is behind its ramp while that is open.
import type { CarrierPose } from '../../core/flight/carrier.ts';
import type { World, Carrier } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import { FX, VISUALS } from '../../config/index.ts';
import { carrierAt } from '../../core/flight/carrier.ts';
import { TAU, lerp } from '../../core/math.ts';
import { emits, pick, rand, rgb } from './util.ts';

const carrierLook = FX.carrier, model = VISUALS.carrier, SIDES = [-1, 1];
const at: CarrierPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, push: 0 };

export function createCarrierEffects(fx: Toolkit) {
  const { streaks, smokePuff, droplet, lights, ground } = fx;
  const colors = { engine: rgb(carrierLook.color), core: rgb(carrierLook.core), nav: rgb(carrierLook.nav), blade: rgb(carrierLook.wash.blade) };

  /** A point of it (metres: ahead, up, out) as it stands now. */
  function on(ahead: number, up: number, out: number): [number, number, number] {
    const cos = Math.cos(at.yaw), sin = Math.sin(at.yaw), forward = ahead * model.scale, lateral = out * model.scale;
    return [at.x + cos * forward - sin * lateral, at.y + up * model.scale + Math.sin(at.pitch) * forward - Math.sin(at.roll) * lateral, at.z + sin * forward + cos * lateral];
  }

  function draw(carrier: Carrier, ship: World['ship'], dt: number) {
    carrierAt(carrier, ship, at);
    const [ahead, up, out] = model.nozzle;
    for (const index of SIDES) for (const offset of SIDES) {
      const [posX, posY, posZ] = on(ahead * index, up, out * offset), length = Math.min(posY - ground(posX, posZ), carrierLook.plume * at.push * rand(0.85, 1.12));
      streaks.add(posX, posY - length, posZ, posX, posY, posZ, carrierLook.width, colors.engine, carrierLook.gain * at.push, 0);
      streaks.add(posX, posY - length * 0.5, posZ, posX, posY, posZ, carrierLook.width * 0.5, colors.core, carrierLook.gain * 0.7 * at.push, 0);
      streaks.glow(posX, posY, posZ, carrierLook.glow * rand(0.88, 1.08), colors.engine, carrierLook.gain * 0.5 * at.push);
    }
    if (carrier.ramp && carrier.ramp > 0) lights.pulse(...on(...carrierLook.hold.at), carrierLook.hold.color, carrierLook.hold.light * carrier.ramp, carrierLook.hold.reach, 0.15, carrier);
    else lights.pulse(at.x, at.y + carrierLook.lightUp, at.z, carrierLook.color, carrierLook.light * at.push, carrierLook.reach, 0.15, carrier); // one for all four: there are only a few
    if (Math.sin(fx.now * TAU * carrierLook.blink) > 0.5) {
      for (const offset of SIDES) streaks.glow(...on(ahead, 12.4, (out + 3.8) * offset), carrierLook.lamp, colors.nav, 2);
      streaks.glow(...on(-22.4, 21.8, 0), carrierLook.lamp, colors.nav, 2);
    }
    const groundY = ground(at.x, at.z), near = 1 - (at.y - groundY) / carrierLook.wash.from;
    if (near <= 0) return;
    const share = (carrier.job === 'bring' ? 1 : carrierLook.wash.waits) * lerp(1, carrierLook.wash.rests, carrier.rest);
    blow(near * at.push, dt, share);
    fx.stir.raise(at.x, at.z, at.y - groundY, at.push, FX.stir.others * share);
  }

  /** Air driven out along the ground from under it. */
  function blow(fraction: number, dt: number, share: number) {
    const washLook = carrierLook.wash;
    for (let index = emits(washLook.rate * fraction * share * fx.em * dt); index > 0; index--) {
      const angle = Math.random() * TAU, distance = pick(washLook.ring), speed = pick(washLook.speed) * fraction, posX = at.x + Math.cos(angle) * distance, posZ = at.z + Math.sin(angle) * distance, groundY = ground(posX, posZ);
      const dust = fx.stir.dust(posX, posZ);
      smokePuff(
        posX, groundY + 5, posZ, Math.cos(angle) * speed, rand(4, 26), Math.sin(angle) * speed, dust.c,
        washLook.size[0], washLook.size[1] * rand(0.6, 1.2), pick(washLook.life), 4, 1.5, 0, groundY, 0, null,
        washLook.alpha
      );
    }
    for (let index = emits(washLook.blades * fraction * share * fx.em * dt); index > 0; index--) { // blades of grass, leaves, splinters
      const angle = Math.random() * TAU, distance = pick(washLook.ring), speed = pick(washLook.speed) * fraction * 1.2, posX = at.x + Math.cos(angle) * distance, posZ = at.z + Math.sin(angle) * distance, groundY = ground(posX, posZ);
      droplet(posX, groundY + 4, posZ, Math.cos(angle) * speed, rand(30, 150), Math.sin(angle) * speed, colors.blade, 0.8, 0.8, rand(0.6, 1.3), 0, 0.7, 0, groundY, 0, 220, 0.9, 1.6);
    }
  }

  return { handlers: {}, draw(world: World, dt: number) { for (const carrier of world.carriers) draw(carrier, world.ship, dt); } };
}
