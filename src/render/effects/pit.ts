// What becomes of the swarm's roof over the pit of the breakthrough: earth and fire on its back where a strike bursts on it, and crumbs that it shakes from the ceiling; dust where the pieces of the swarm's roof come down (render/roof.ts drops them), the wave of
// dust that runs out over the ground as something cries out below, and the breath of the mine once its mouth lies open.
import type { World, Player } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Ev } from '../types.ts';
import { BREACH, BREACH_RECIPE, FX, RENDER } from '../../config/index.ts';
import { TAU, clamp } from '../../core/math.ts';
import { panelAt, roofLift, roofOver, roofPanels, roofUnder } from '../../core/world/roof.ts';
import { budget, count, emits, pick, rand, rgb } from './util.ts';

interface Crack { panel: number; t: number }
interface Fall extends Crack { x: number; y: number; due: number[][] }
interface Wave { x: number; y: number; t: number }

const pitLook = FX.pit, fallLook = RENDER.roof.fall, roofLook = BREACH.roof;

/** Its effects on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createPitEffects(fx: Toolkit) {
  const { smokePuff, droplet, fireball, spark, dustRing, transient, flash, ground, em } = fx, arena = BREACH.arena[0];
  const dust = rgb(pitLook.dust), lit = rgb(pitLook.lit), ember = rgb(pitLook.ember), falls: Fall[] = [], cracks: Crack[] = [];
  const { top: topImpact, under } = pitLook.hit, dark = rgb(topImpact.dark), crumb = rgb(under.dust), room = budget([under.most, under.most / 2]);
  const mouth = BREACH_RECIPE.special.pit.bays.find((bay) => bay.kind === 'mouth')!;
  let wave: Wave | null = null; // {x, y, t}

  /** A piece as wide as `r` comes down at (x, y): dust thrown out, more that stands over it. */
  function land(posX: number, posY: number, radius: number) {
    const y0 = ground(posX, posY);
    dustRing(posX, posY, y0, radius, count(pitLook.ring * em, 3), { ...pitLook.land, c: dust });
    for (let index = count(pitLook.puffs * em, 1); index > 0; index--) {
      smokePuff(
        posX + rand(-radius, radius) * 0.6, y0 + rand(10, 60), posY + rand(-radius, radius) * 0.6, rand(-30, 30),
        pick(pitLook.rise), rand(-30, 30), Math.random() < 0.3 ? lit : dust, radius * 0.4, radius * rand(1, 1.7),
        pick(pitLook.life), 12, 0.8, 0, y0, 0, null, pitLook.opacity
      );
    }
  }

  /** A strike of radius r bursts on the back of the roof: its crust flies up in clods with the fire. */
  function burst(posX: number, posY: number, radius: number) {
    const y0 = roofOver(posX, posY), amount = count(topImpact.clods * em, 4);
    for (let index = 0; index < amount; index++) {
      const angle = Math.random() * TAU, speed = pick(topImpact.up), out = rand(0.2, 1) * topImpact.out, scale = pick(topImpact.size);
      droplet(
        posX + Math.cos(angle) * radius * 0.12, y0 + 4, posY + Math.sin(angle) * radius * 0.12,
        Math.cos(angle) * out, speed, Math.sin(angle) * out, Math.random() < 0.6 ? dark : dust, scale,
        scale * 1.5, pick(topImpact.life), 0, 0.25, 0, y0 - 40, Math.random() < 0.4 ? 0.5 : 0, topImpact.gravity,
        1, 0.5
      );
    }
    for (let index = 0; index < topImpact.fire[0]; index++) fireball(
      posX + rand(-radius, radius) * 0.25, y0 + 12, posY + rand(-radius, radius) * 0.25, 0, radius * 0.8, 0,
      ember, 1, radius * 0.2, radius * topImpact.fire[1], rand(0.4, 0.8), radius * 0.5, 2, 0, y0
    );
    for (let index = count(topImpact.smoke * em, 1); index > 0; index--) smokePuff(
      posX + rand(-radius, radius) * 0.4, y0 + 14, posY + rand(-radius, radius) * 0.4, rand(-20, 20),
      rand(40, 120), rand(-20, 20), Math.random() < 0.5 ? dark : dust, radius * 0.3, radius * rand(0.8, 1.3),
      rand(2.2, 4), 14, 0.7, 0, y0, 0.2, null, 0.7
    );
    dustRing(posX, posY, y0, radius * 0.8, count(5 * em, 3), { ...pitLook.land, c: dust });
  }

  /** And what it shakes from the ceiling under it: crumbs of stone and veils of dust that sink through the dark. */
  function shake(posX: number, posY: number, radius: number) {
    if (!room(fx.now)) return;
    const wide = radius * under.wide;
    for (let index = count(under.crumbs * em, 3); index > 0; index--) {
      const px = posX + rand(-1, 1) * wide, py = posY + rand(-1, 1) * wide, scale = pick(under.size);
      droplet(
        px, roofUnder(px, py) - 20, py, rand(-8, 8), rand(-60, 0), rand(-8, 8),
        Math.random() < 0.25 ? dark : crumb, scale, scale, rand(1.4, 1.9), 0, 0.05, rand(0, 0.5), ground(px, py),
        0, under.fall, 1, 0.6
      );
    }
    for (let index = count(under.veils * em, 1); index > 0; index--) {
      const px = posX + rand(-1, 1) * wide, py = posY + rand(-1, 1) * wide;
      smokePuff(
        px, roofUnder(px, py) - 30, py, rand(-6, 6), -90, rand(-6, 6), crumb, 18, rand(60, 125),
        pick(under.life), -75, 0.9, rand(0, 0.3), ground(px, py), 0, null, under.opacity, 1.6
      );
    }
  }

  /** Before it lets go it cracks: crumbs and dust all over the ground under it, more and more of them, most around the player. */
  function creak(crack: Crack, player: Player, dt: number) {
    const { n: [few, many], near, r: radius } = pitLook.crack, amount = few + (many - few) * Math.min(1, crack.t / roofLook.fall.cracks), { from, to, x0, x1 } = roofPanels[crack.panel];
    for (let index = emits(amount * em * dt); index > 0; index--) {
      const close = Math.random() < near, posX = close ? player.x + rand(-1, 1) * radius : rand(Math.max(0, x0), Math.min(arena, x1)), posY = close ? player.y + rand(-1, 1) * radius : rand(Math.max(0, to), from);
      if (panelAt(posX, posY) === crack.panel) shake(posX, posY, radius / 4);
    }
    return (crack.t += dt) < roofLook.fall.cracks + roofLook.fall.lands;
  }

  /** The front that runs over a panel as it lets go, from the gate or whoever broke it on; its pieces land a little later (F.gravity). */
  function crumble(fall: Fall, dt: number) {
    const before = fall.t;
    fall.t += dt;
    const { from, to, x0, x1 } = roofPanels[fall.panel], far = Math.hypot(
      Math.max(fall.x - Math.max(0, x0), Math.min(arena, x1) - fall.x), Math.max(from - fall.y, fall.y - to)
    ), last = far / roofLook.fall.speed + pitLook.settle;
    for (let index = emits((pitLook.pieces * em * dt * roofLook.fall.speed) / far); index > 0; index--) {
      const distance = Math.max(0, fall.t - fallLook.after) * roofLook.fall.speed + rand(-200, 60);
      let posX = 0, posY = 0, inside = false;
      for (let tries = 0; tries < 8 && !inside && distance >= 0; tries++) {
        const angle = Math.random() * TAU;
        posX = fall.x + Math.cos(angle) * distance;
        posY = fall.y + Math.sin(angle) * distance;
        inside = posX > -100 && posX < arena + 100 && posY > to && panelAt(posX, posY) === fall.panel;
      }
      if (!inside) continue;
      fall.due.push([fall.t + Math.sqrt((2 * roofLift(roofLook, arena, posX)) / fallLook.gravity) * rand(0.95, 1.2), posX, posY, pick(pitLook.size)]);
      const top = roofUnder(posX, posY);
      smokePuff(posX, top, posY, 0, -30, 0, dust, 30, rand(70, 130), rand(1.4, 2.4), -20, 0.8, 0, ground(posX, posY), 0, null, 0.55); // where it broke off
      if (Math.random() < 0.4) flash(posX, top - 20, posY, rand(30, 70), ember, 0.9, 0.25);
    }
    fall.due = fall.due.filter(([time, posX, posY, radius]) => {
      if (time > fall.t) {
        const left = time - fall.t, high = ground(posX, posY) + roofLift(roofLook, arena, posX) - (fallLook.gravity / 2) * Math.max(
          0, Math.sqrt((2 * roofLift(roofLook, arena, posX)) / fallLook.gravity) - left
        ) ** 2;
        if (Math.random() < pitLook.trail * em * dt) smokePuff(
          posX + rand(-radius, radius) * 0.5, high, posY + rand(-radius, radius) * 0.5, rand(-20, 20), -60,
          rand(-20, 20), Math.random() < 0.4 ? lit : dust, radius * 0.25, radius * rand(0.5, 0.9),
          rand(1.4, 2.6), 8, 0.6, 0, ground(posX, posY), 0, null, 0.6
        ); // it streams off what falls
        return true;
      }
      land(posX, posY, radius);
      return false;
    });
    if (before < fallLook.after && fall.t >= fallLook.after) transient('shock', fall.x, fall.y, ground(fall.x, fall.y), 700, 1.2, ember, 0.3);
    return fall.t < last;
  }

  /** The cry runs over the ground: dust leaps up along a ring that widens and thins out. */
  function shudder(current: Wave, dt: number) {
    const waveLook = pitLook.wave, radius = current.t * waveLook.speed, left = clamp(1 - radius / waveLook.reach, 0, 1);
    for (let index = emits(waveLook.rate * em * dt * (0.3 + 0.7 * left)); index > 0; index--) {
      const angle = Math.random() * TAU, distance = radius + rand(-1, 1) * waveLook.wide, posX = current.x + Math.cos(angle) * distance, posY = current.y + Math.sin(angle) * distance;
      if (distance < 0 || posX < -300 || posX > arena + 300 || posY < -500 || posY > BREACH.arena[1]) continue;
      const y0 = ground(posX, posY), speed = waveLook.push * (0.4 + 0.6 * left);
      smokePuff(
        posX, y0 + 8, posY, Math.cos(angle) * speed, pick(waveLook.up), Math.sin(angle) * speed,
        Math.random() < 0.4 ? lit : dust, 26, rand(70, 150) * (0.5 + 0.5 * left), pick(waveLook.life), 10, 0.7,
        0, y0, 0, null, waveLook.opacity * (0.35 + 0.65 * left)
      );
    }
    current.t += dt;
    if (radius > waveLook.reach) wave = null;
  }

  /** Warm dust that drifts out of the open mouth, a few embers in it. */
  function breathe(dt: number, strength: number) {
    const breathLook = pitLook.breath, x0 = mouth.at, posY = -mouth.deep * 0.35;
    for (let index = emits(breathLook.rate * em * dt * strength); index > 0; index--) {
      const posX = x0 + rand(-1, 1) * breathLook.wide, y0 = ground(posX, posY);
      smokePuff(
        posX, y0 + rand(20, breathLook.high), posY, rand(-14, 14), rand(2, 16),
        breathLook.push * rand(0.5, 1) * strength, lit, 90, rand(180, 300), pick(breathLook.life), 8, 0.12, 0,
        y0, 0, null, breathLook.opacity
      );
      if (Math.random() < 0.6) spark(
        posX, y0 + rand(10, breathLook.high * 0.6), posY + 60, rand(-20, 20), rand(10, 50),
        breathLook.push * rand(0.6, 1.3), ember, 1.3, rand(3, 6), 1.6, 0.5, -8, 0.3, 0.04, y0
      );
    }
  }

  return {
    handlers: {
      roofHit: ({ x: posX, y: posY, r: radius }: Ev<'roofHit'>) => {
        burst(posX, posY, radius);
        shake(posX, posY, radius);
      },
      roofCrack: ({ panel }: Ev<'roofCrack'>) => cracks.push({ panel, t: 0 }),
      roofFall: ({ panel, x: posX, y: posY }: Ev<'roofFall'>) => falls.push({ panel, x: posX, y: posY, t: 0, due: [] }),
      scream: ({ x: posX, y: posY }: Ev<'scream'>) => { wave = { x: posX, y: posY, t: 0 }; },
    },
    draw({ breach, player }: World, dt: number) {
      if (!breach) return;
      for (let index = cracks.length - 1; index >= 0; index--) if (!creak(cracks[index], player, dt)) cracks.splice(index, 1);
      for (let index = falls.length - 1; index >= 0; index--) if (!crumble(falls[index], dt)) falls.splice(index, 1);
      if (wave) shudder(wave, dt);
      const open = breach.doneT - pitLook.breath.after;
      if (open > 0) breathe(dt, 1 + pitLook.breath.cry * clamp(1 - Math.abs(breach.doneT - BREACH.scream.after - 3) / 4, 0, 1));
    },
  };
}
