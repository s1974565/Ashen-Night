// The one look of an energy dome that both sides share, the player's over a station and the swarm's over its gates: cells of light that flare where they are hit;
// as its strength goes, the light grows weak and falls out from the top, near its end it turns to the colour of a warning and flickers, and then it bursts.
import type { Point } from '../../core/math.ts';
import type { Toolkit } from './toolkit.ts';
import type { World, DomeHull } from '../../sim/types.ts';
import type { Disc, Ev } from '../types.ts';
import type * as Three from 'three';
import { FX, VISUALS } from '../../config/index.ts';
import { clamp, lerp } from '../../core/math.ts';
import { valueNoise } from '../../core/noise.ts';
import { DOME } from './domes.ts';
import { count, rgb } from './util.ts';

const energyDomeLook = FX.energyDome;

/** In the colour `tint`, `warn` near its end: {hit(ev, id), burst(ev), draw(dome, id, up (0..1 as it goes up), gain), fade(dt)}. id tells the domes apart. */
export function createEnergyDome(fx: Toolkit, tint: Three.ColorRepresentation, warn: Three.ColorRepresentation) {
  const { domes, sparkBurst, flash, transient, lights } = fx;
  const whole = rgb(tint), last = rgb(warn), color = [0, 0, 0], flares = new Map<string | number, number>(); // id -> light of its last hits

  /** Its colour at this share of its strength. */
  function colorAt(left: number) {
    const gain = clamp((energyDomeLook.warnFrom - left) / energyDomeLook.warnFrom, 0, 1);
    for (let index = 0; index < 3; index++) color[index] = lerp(whole[index], last[index], gain);
    return color;
  }

  return {
    hit({ x: posX, y: posY, z: posZ, amount, left }: Point & { z: number; amount: number; left: number }, id: string | number) {
      const force = clamp(Math.sqrt(amount / energyDomeLook.force), 0.3, 2), shade = colorAt(left);
      flares.set(id, Math.min(energyDomeLook.flare.most, (flares.get(id) ?? 0) + energyDomeLook.flare.each * force));
      sparkBurst(posX, posZ, posY, count(energyDomeLook.sparks * force * fx.em, 1), 220, shade, 0.4, 1, 300, 0.05);
      flash(posX, posZ, posY, energyDomeLook.flash * force, shade, 1.2, 0.12);
    },
    burst({ x: posX, y: posY, r: radius, h: height }: Disc & { h: number }) {
      const groundY = fx.ground(posX, posY), shade = colorAt(0), burstLook = energyDomeLook.burst;
      transient('shock', posX, posY, groundY, radius * burstLook.wave, 1, shade, 0.7);
      transient('shockDome', posX, posY, groundY, radius * 1.15, 0.7, shade);
      flash(posX, groundY + height, posY, radius * 0.5, shade, 1.4, 0.3);
      for (let index = 0; index < burstLook.places; index++) {
        const angle = (index / burstLook.places) * Math.PI * 2, up = (index % 3) / 3, out = radius * Math.sqrt(1 - up * up);
        sparkBurst(posX + Math.cos(angle) * out, groundY + up * height, posY + Math.sin(angle) * out, count(burstLook.sparks * fx.em, 3), 260, shade, 0.9, 1.4, 420, 0.05, groundY + 0.5);
      }
      lights.pulse(posX, groundY + height, posY, warn, burstLook.light, radius * 3, 0.8);
    },
    draw(dome: DomeHull, id: string | number, up = 1, gain = 1) {
      const left = dome.hp / dome.maxHp, torn = clamp((energyDomeLook.whole - left) / energyDomeLook.whole, 0, 1) * energyDomeLook.torn;
      const dip = clamp((energyDomeLook.falter.from - left) / energyDomeLook.falter.from, 0, 1) * valueNoise(fx.now * energyDomeLook.falter.rate, dome.x) * energyDomeLook.falter.depth;
      const strength = (energyDomeLook.alpha * lerp(energyDomeLook.weak, 1, left) + (flares.get(id) ?? 0)) * (1 - dip) * (0.5 + 0.5 * up) * gain;
      domes.add(
        dome.x, dome.ground, dome.y, dome.r, dome.h * (0.2 + 0.8 * up), colorAt(left),
        strength * fx.through(dome.x, dome.ground + dome.h, dome.y, energyDomeLook.floor), DOME.SHIELD, dome.x,
        torn
      );
    },
    fade(dt: number) {
      for (const [id, gain] of flares) if (gain > dt * energyDomeLook.flare.fade) flares.set(id, gain - dt * energyDomeLook.flare.fade); else flares.delete(id);
    },
  };
}

// The dome over a supply station from orbit (sim/domes.ts): it goes up over its circle and out with the station, or bursts before that.
export function createStationDome(fx: Toolkit) {
  const domeLook = FX.station.dome, ALL = 'stations';
  const look = createEnergyDome(fx, VISUALS.station.tint, domeLook.warnColor);
  return {
    handlers: {
      domeUp: ({ x: posX, y: posY, r: radius }: Ev<'domeUp'>) => fx.transient('shock', posX, posY, fx.ground(posX, posY), radius, 0.6, rgb(VISUALS.station.tint)),
      domeHit: (ev: Ev<'domeHit'>) => look.hit(ev, ALL),
      domeDown: (ev: Ev<'domeDown'>) => look.burst(ev),
    },
    draw(world: World, dt: number) {
      look.fade(dt);
      for (const { dome, life, maxLife } of world.pickups) if (dome && world.domes.includes(dome)) look.draw(dome, ALL, clamp(Math.min((maxLife! - life) / domeLook.rise, life / domeLook.rise), 0, 1));
    },
  };
}

// The shields over the gates of the swarm's walls (world.barriers, sim/shields.ts): the same dome as the player's, in the colour of embers; dim and steady while its wall's turn has not come.
export function createGateDomes(fx: Toolkit) {
  const domeLook = FX.gate.dome;
  const look = createEnergyDome(fx, domeLook.color, domeLook.warnColor), isGate = (id: number) => fx.world?.barriers.some((gate) => gate.id === id);
  return {
    handlers: {
      shieldWear: (ev: Ev<'shieldWear'>) => { if (isGate(ev.id)) look.hit(ev, ev.id); },
      shieldTouch: (ev: Ev<'shieldTouch'>) => { if (isGate(ev.id)) look.hit({ ...ev, amount: domeLook.touch, left: 1 }, ev.id); },
      shieldDown: (ev: Ev<'shieldDown'>) => { if (isGate(ev.id)) look.burst(ev); },
    },
    draw(world: World, dt: number) {
      look.fade(dt);
      for (const { id, shield } of world.barriers ?? []) if (shield) look.draw(shield, id, 1, shield.locked ? domeLook.locked : domeLook.gain);
    },
  };
}
