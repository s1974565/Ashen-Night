// What is still burning once a battle is over: where the largest blasts were, where large machines fell and buildings came down there are small fires, and smoke stands over
// the field for as long as the player stays.
import type { World } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Ev } from '../types.ts';
import { ENEMIES, FX } from '../../config/index.ts';
import { dist2 } from '../../core/math.ts';
import { hash, pick, rand, rgb, emits } from './util.ts';

interface Burn { x: number; z: number; r: number; near2: number; up: number }

const aftermathLook = FX.aftermath;

export function createAftermath(fx: Toolkit) {
  const { flameField, smokePuff, streaks, ground, camPos } = fx;
  const colors = { flame: rgb(FX.burn.color), glow: rgb(FX.burn.glowColor), smoke: rgb(aftermathLook.smoke.color) };
  const sites: Burn[] = []; // {x, z, r, near2 (to the eye), up (0..1, how far it has come up)}
  let sorted = 0;

  /** Something burnt out here during the fight; places near each other are one. */
  function note(posX: number, posZ: number, radius: number) {
    const near = sites.find((candidate) => dist2(candidate.x, candidate.z, posX, posZ) < aftermathLook.apart ** 2);
    if (near) { near.r = Math.max(near.r, radius); return; }
    const site = { x: posX, z: posZ, r: radius, near2: 0, up: 0 };
    if (sites.length < aftermathLook.most) sites.push(site);
    else if (Math.random() < 0.35) sites[Math.floor(Math.random() * sites.length)] = site;
  }

  function burn(site: Burn, index: number, dt: number) {
    const groundY = ground(site.x, site.z), gain = site.up, sway = 0.75 + 0.25 * Math.sin(fx.now * 0.7 + site.x), smokeLook = aftermathLook.smoke, [wx, wz] = fx.wind();
    if (index < aftermathLook.flames && site.near2 < aftermathLook.near ** 2) flameField(
      site.x, site.z, groundY, site.r, gain * sway, dt, FX.burn, colors.flame, colors.glow, site,
      aftermathLook.share, index < 2
    );
    else streaks.glow(site.x, groundY + 8, site.z, aftermathLook.glow * (0.8 + 0.4 * hash(Math.floor(fx.now * 9) + site.x)), colors.glow, 0.8 * gain);
    for (let count = emits(smokeLook.rate * gain * fx.em * dt); count > 0; count--) {
      smokePuff(site.x + rand(-1, 1) * site.r * 0.5, groundY + 10, site.z + rand(-1, 1) * site.r * 0.5, wx * smokeLook.wind, pick(smokeLook.rise), wz * smokeLook.wind, colors.smoke,
        smokeLook.size[0], smokeLook.size[1] * rand(0.7, 1.3), pick(smokeLook.life), smokeLook.rise[1], 0.25, 0, groundY, Math.random() < 0.3 ? 0.3 : 0, null, smokeLook.alpha);
    }
  }

  return {
    handlers: {
      explosion: ({ x: posX, y: posY, radius = 0, source }: Ev<'explosion'>) => { if (radius >= aftermathLook.blast && source !== 'ark' && !fx.world?.dawn) note(posX, posY, Math.min(aftermathLook.r[1], radius * 0.2)); },
      kill: ({ x: posX, y: posY, enemy }: Ev<'kill'>) => { if (ENEMIES[enemy]?.radius >= aftermathLook.machine) note(posX, posY, aftermathLook.r[0]); },
      collapse: ({ x: posX, y: posY, by }: Ev<'collapse'>) => { if (by !== 'carrier') note(posX, posY, aftermathLook.r[1]); }, // what one threw over as it landed does not burn
      structureDown: ({ x: posX, y: posY }: Ev<'structureDown'>) => note(posX, posY, aftermathLook.r[1]),
    },
    draw(world: World, dt: number) {
      if (!world.dawn || dt <= 0) return;
      if (fx.now > sorted || fx.now < sorted - 2) { // those near the eye come first
        sorted = fx.now + 0.5;
        for (const site of sites) site.near2 = dist2(site.x, site.z, camPos.x, camPos.z);
        sites.sort((first, second) => first.near2 - second.near2);
      }
      for (let index = 0; index < Math.min(sites.length, aftermathLook.shown); index++) {
        const site = sites[index];
        site.up = Math.min(1, site.up + dt / aftermathLook.rise);
        burn(site, index, dt);
      }
    },
  };
}
