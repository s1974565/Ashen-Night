// The building sites of the power complex at work (world.works): sparks and blue flashes where somebody welds, chips under a hammer, earth thrown up by a bulldozer's blade, and the light of a siren.
import type { World, Person as Work } from '../../sim/types.ts';
import type { Point } from '../../core/math.ts';
import type { Toolkit } from './toolkit.ts';
import type { Ev } from '../types.ts';
import type { Dozer as Blade } from '../../sim/director.ts';
import { FX } from '../../config/index.ts';
import { TAU, dist2 } from '../../core/math.ts';
import { emits, pick, rand, rgb } from './util.ts';

const worksLook = FX.works;

export function createWorksEffects(fx: Toolkit) {
  const { spark, lights, streaks, smokePuff, droplet, ground, camPos, em } = fx, arc = rgb(worksLook.weld.color), hot = rgb(worksLook.weld.sparks), dust = fx.surfaceDust('dirt'), red = rgb(worksLook.siren.color);
  const near = (point: Point, reach: number) => dist2(point.x, point.y, camPos.x, camPos.z) < reach * reach;

  /** The point of an arc: it burns in bursts, and each of them lights up whoever holds it. */
  function weld(worker: Work, index: number, dt: number) {
    const time = fx.now * 0.45 + index * 0.37, on = time % 1 < 0.72 && Math.sin(fx.now * 47 + index) > -0.7;
    if (!on) return;
    const posX = worker.x + Math.cos(worker.face) * 9, posZ = worker.y + Math.sin(worker.face) * 9, groundY = ground(posX, posZ) + 7;
    streaks.glow(posX, groundY, posZ, worksLook.weld.size * rand(0.7, 1.2), arc, 1);
    streaks.glow(posX, groundY, posZ, worksLook.weld.size * 5, arc, 0.22);
    if (near(worker, worksLook.weld.lit)) lights.pulse(posX, groundY + 6, posZ, worksLook.weld.color, worksLook.weld.light * rand(0.5, 1.1), worksLook.weld.reach, 0.08, worker);
    for (let count = emits(worksLook.weld.rate * em * dt); count > 0; count--) {
      const angle = worker.face + Math.PI + rand(-1.3, 1.3), speed = rand(16, 60);
      spark(posX, groundY, posZ, Math.cos(angle) * speed, rand(10, 60), Math.sin(angle) * speed, hot, rand(1, 2), rand(0.3, 0.7), 0.4, 0.12, 190, 0.6, 0.03, ground(posX, posZ), 0, 0);
    }
  }

  function blade(dozer: Blade, dt: number) {
    if (dozer.v < 2 || !dozer.blade || !near(dozer, worksLook.dozer.range)) return;
    const cosine = Math.cos(dozer.aim), sine = Math.sin(dozer.aim);
    for (let count = emits(worksLook.dozer.rate * em * dt); count > 0; count--) {
      const side = rand(-22, 22), posX = dozer.x + cosine * 40 - sine * side, posZ = dozer.y + sine * 40 + cosine * side, groundY = ground(posX, posZ);
      droplet(posX, groundY + 3, posZ, cosine * rand(4, 20), rand(6, 26), sine * rand(4, 20), dust, 4, rand(12, 20), rand(0.9, 1.7), 6, 1.6, 0, groundY, 0, null, 0.5);
    }
  }

  let siren = 0, at: Ev<'siren'> | null = null;
  return {
    handlers: {
      siren: (ev: Ev<'siren'>) => { siren = fx.now + ev.t; at = ev; },
      personDown: (ev: Ev<'personDown'>) => { const groundY = ground(ev.x, ev.y); for (let index = 0; index < 4; index++) smokePuff(
        ev.x, groundY + 3, ev.y, rand(-14, 14), rand(2, 8), rand(-14, 14), dust, 4, 12, pick([0.5, 0.9]), 3, 1.6,
        0, groundY, 0, null, 0.5
      ); },
    },
    draw(world: World, dt: number) {
      if (!world.works) return;
      if (world.people) world.people.list.forEach((person, index) => { if (person.pose === 4 && person.state === 'work' && !person.v && near(person, worksLook.weld.range)) weld(person, index, dt); });
      for (const dozer of world.works.dozers) blade(dozer, dt);
      if (at && fx.now < siren) for (const structure of world.structures) { // it turns on the roof of whatever of the core still stands
        if (structure.hp <= 0) continue;
        const angle = fx.now * TAU * worksLook.siren.turns, groundY = ground(structure.x, structure.y) + worksLook.siren.up;
        lights.pulse(structure.x + Math.cos(angle) * 60, groundY, structure.y + Math.sin(angle) * 60, worksLook.siren.color, worksLook.siren.light, worksLook.siren.reach, 0.1, structure);
        streaks.glow(structure.x, groundY, structure.y, 26 * (1 + Math.max(0, Math.cos(angle - Math.atan2(camPos.z - structure.y, camPos.x - structure.x))) * 2), red, 0.9);
      }
    },
  };
}
