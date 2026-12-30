// What a nest does as it is attacked (sim/director/hives.ts), wherever one stands, and the nests of the canyon (sim/director/nests.ts): what the glands pump up into the mother's shield, and a scute
// as it breaks off.
import type { World, Enemy } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Combat } from './combat.ts';
import type { Ev } from '../types.ts';
import type { Mother } from '../../sim/director.ts';
import { BASES, ENEMIES, FX, HIVES } from '../../config/index.ts';
import { sideAt } from '../../core/battle/dome.ts';
import { TAU } from '../../core/math.ts';
import { bow, drawBeads, drawDuct } from './duct.ts';
import { count, emits, memo, pick, rand, rgb } from './util.ts';
import { MARK } from './marks.ts';

type Nest = World['hives'][number];

const nestsLook = FX.nests, SAC = ENEMIES.gland.height;

/** The nests' effects on the shared toolkit; combat: the combat effects (for blasts). Returns {handlers, draw(world, dt)}. */
export function createNestEffects(fx: Toolkit, combat: Combat) {
  const { smokePuff, spark, sparkBurst, flash, transient, streaks, marks, em, ground, camPos } = fx;
  const color = memo((css: string) => rgb(css)), warm = color(nestsLook.color), hot = color(nestsLook.hot);

  /** What a gland pumps along its duct into the shield, in beats. */
  function pump(enemy: Enemy, { shield }: Mother, dt: number) {
    const feedLook = nestsLook.feed, top = ground(enemy.x, enemy.y) + SAC * 0.95, [ex, ey, ez] = sideAt(shield!, enemy.x, enemy.y, BASES.shield.fed), at = bow([enemy.x, top, enemy.y], [ex, ez, ey], feedLook.arch), seen = fx.through(enemy.x, top, enemy.y, feedLook.floor);
    drawDuct(streaks, at, feedLook, warm, seen);
    drawBeads(streaks, at, feedLook, hot, seen, fx.now + enemy.id * 0.7);
    streaks.glow(enemy.x, ground(enemy.x, enemy.y) + SAC * 0.6, enemy.y, feedLook.sac, warm, feedLook.sacGain * seen * (0.75 + 0.25 * Math.sin(fx.now * 2.1 + enemy.id)));
    for (let index = emits(feedLook.spores * em * dt); index > 0; index--) spark(
      enemy.x + rand(-20, 20), top, enemy.y + rand(-20, 20), rand(-12, 12), pick([18, 50]), rand(-12, 12), warm,
      1.3, pick([1.4, 2.8]), 1.2, 0.4, -10, 0.5, 0.05
    );
  }

  function crack({ x: posX, y: posY, enemy }: Ev<'kill'>) {
    const crackLook = nestsLook.crack, { height } = ENEMIES[enemy], y0 = ground(posX, posY), elevation = height * 0.45;
    sparkBurst(posX, y0 + elevation, posY, count(crackLook.sparks * em, 8), crackLook.speed, warm, 1.4, 1.2, 240, 0.05, y0);
    for (let index = count(crackLook.dust * em, 4); index > 0; index--) {
      const angle = Math.random() * TAU, speed = pick([20, 70]);
      smokePuff(
        posX, y0 + rand(0.1, 1) * elevation, posY, Math.cos(angle) * speed, rand(4, 26), Math.sin(angle) * speed,
        color(crackLook.color), 24, rand(60, 110), pick([1.4, 2.6]), 3, 1, 0, y0, 0, null, 0.6
      );
    }
    flash(posX, y0 + elevation, posY, height * 0.35, hot, 0.8, 0.14);
    transient('shock', posX, posY, y0, height * 1.1, 0.6, warm, 0.3);
  }

  /** It swells and glows from within, brighter and brighter until it bursts open. */
  function swell({ nest: { x: posX, y: posY, type }, warn }: Nest, dt: number) {
    const stirLook = nestsLook.stir, { radius, height } = ENEMIES[type], y0 = ground(posX, posY), gain = (1 - warn / HIVES.warn) * (0.8 + 0.2 * Math.sin(fx.now * stirLook.beat)), seen = fx.through(posX, y0 + height * 0.6, posY, stirLook.floor) * gain;
    streaks.glow(posX, y0 + height * 0.6, posY, radius * stirLook.size, color(stirLook.color), stirLook.gain * seen);
    marks.add(MARK.GLOW, posX, y0 + FX.telegraph.lift, posY, 0, radius * stirLook.ground, radius * stirLook.ground, 0, color(stirLook.color), stirLook.groundGain * gain, 0, 0);
    for (let index = emits(stirLook.sparks * em * gain * dt); index > 0; index--) spark(
      posX + rand(-0.6, 0.6) * radius, y0 + height * rand(0.5, 1), posY + rand(-0.6, 0.6) * radius,
      rand(-60, 60), pick([60, 190]), rand(-60, 60), hot, 1.6, pick([0.6, 1.3]), 1.6, 0.5, 120, 0.05, 0.05
    );
  }

  const scream = ({ x: posX, y: posY, enemy }: Ev<'summon'>) => transient(
    'shock', posX, posY, ground(posX, posY), ENEMIES[enemy].radius * nestsLook.stir.shock, 0.5,
    color(nestsLook.stir.color), 0.35
  );

  function pour({ x: posX, y: posY, enemy }: Ev<'summon'>) {
    const pourLook = nestsLook.pour, { radius, height } = ENEMIES[enemy], y0 = ground(posX, posY);
    sparkBurst(posX, y0 + height * 0.7, posY, count(pourLook.sparks * em, 10), pourLook.speed, warm, 1.5, 1.2, 240, 0.05, y0);
    for (let index = count(pourLook.dust * em, 8); index > 0; index--) {
      const angle = Math.random() * TAU, distance = radius * pick(pourLook.spread), speed = pick(pourLook.push);
      smokePuff(
        posX + Math.cos(angle) * distance, y0 + 6, posY + Math.sin(angle) * distance, Math.cos(angle) * speed,
        rand(20, 60), Math.sin(angle) * speed, color(pourLook.color), pourLook.size, pick(pourLook.grow),
        pick(pourLook.life), 3, 1, 0, y0, 0, null, 0.6
      );
    }
    flash(posX, y0 + height * 0.6, posY, radius * pourLook.flash, hot, 1, 0.16);
    transient('shock', posX, posY, y0, radius * pourLook.shock, 0.6, warm, 0.4);
  }

  return {
    handlers: {
      nestStirs: scream,
      nestPours: pour,
      scuteOff: crack,
      glandDown: ({ x: posX, y: posY }: Ev<'glandDown'>) => combat.explosion(posX, posY, nestsLook.burst, true, 'gland', SAC * 0.5),
    },
    draw(world: World, dt: number) {
      if (world.opening) return;
      for (const hive of world.hives) if (hive.warn > 0) swell(hive, dt);
      const mother = world.mother;
      if (!mother?.shield || Math.hypot(camPos.x - mother.x, camPos.z - mother.y) > nestsLook.range) return;
      for (const gland of mother.glands) if (!gland.dead) pump(gland, mother, dt);
    },
  };
}
