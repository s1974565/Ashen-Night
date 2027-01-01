// The swarm's furnaces (models/swarm/planted.ts `furnace`), those of its bases and those behind its gates: the glow of their mouths and chimneys, smoke
// and embers, the line of light that feeds a screen or a shield, and how one goes up. All of it only while they burn. Those outside the shield of the last base pour a broad stream of light into it, which
// tears off as one goes out.
import type { World, Enemy as Furnace, DomeHull as Dome } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Combat } from './combat.ts';
import type { Ev, Base, Gate } from '../types.ts';
import { BASES, ENEMIES, FX } from '../../config/index.ts';
import { sideAt } from '../../core/battle/dome.ts';
import { TAU, lerp } from '../../core/math.ts';
import { layoutOf } from '../bases.ts';
import { drawBeads, drawDuct, straight } from './duct.ts';
import { count, emits, memo, pick, rand, rgb } from './util.ts';
import { DECAL } from './decals.ts';
import { MARK } from './marks.ts';

const furnaceLook = FX.furnace, NONE: never[] = [], topOf = ({ type }: Furnace) => ENEMIES[type].height;

/** The furnaces' effects on the shared toolkit; combat: the combat effects (for blasts). Returns {handlers, draw(world, dt)}. */
export function createFurnaceEffects(fx: Toolkit, combat: Combat) {
  const { smokePuff, spark, sparkBurst, flash, transient, streaks, marks, decals, lights, em, ground, camPos } = fx;
  const color = memo((css: string) => rgb(css)), warm = color(furnaceLook.color), hot = color(furnaceLook.hot);

  /** Glow, smoke and embers of one that burns, k: how brightly. */
  function burn(furnace: Furnace, share: number, dt: number) {
    const { id, x: posX, y: posY } = furnace, y0 = ground(posX, posY), TOP = topOf(furnace), size = TOP / ENEMIES.furnace.height, breath = share * (1 + 0.12 * Math.sin(fx.now * 3.3 + id)), [wx, wz] = fx.wind();
    streaks.glow(posX, y0 + TOP, posY, furnaceLook.chimney.size * size, hot, furnaceLook.chimney.gain * breath, furnaceLook.floor);
    streaks.glow(posX, y0 + TOP * furnaceLook.belly.at, posY, furnaceLook.belly.size * size, warm, furnaceLook.belly.gain * breath, furnaceLook.floor);
    marks.add(MARK.GLOW, posX, y0 + FX.telegraph.lift, posY, 0, furnaceLook.ground.size * size, furnaceLook.ground.size * size, 0, warm, furnaceLook.ground.gain * breath, 0, 0);
    const smokeLook = furnaceLook.smoke, embersLook = furnaceLook.embers;
    for (let index = emits(smokeLook.rate * share * em * dt); index > 0; index--) {
      smokePuff(posX + rand(-5, 5), y0 + TOP + 8, posY + rand(-5, 5), wx, pick(smokeLook.up), wz, color(smokeLook.color), smokeLook.size[0], smokeLook.size[1] * rand(0.7, 1.2),
        pick(smokeLook.life), smokeLook.rise, 0.5, 0, y0, smokeLook.heat, null, smokeLook.opacity);
    }
    for (let index = emits(embersLook.rate * share * em * dt); index > 0; index--) {
      spark(posX + rand(-7, 7), y0 + TOP + 4, posY + rand(-7, 7), wx + rand(-18, 18), pick(embersLook.up), wz + rand(-18, 18), warm, embersLook.gain, pick(embersLook.life),
        embersLook.width, embersLook.width * 0.3, -14, 0.5, 0.05, y0);
    }
  }

  /** The line of light from the chimney of f to its screen at three (x, y, z), with a bead that runs along it. */
  function feed(furnace: Furnace, posX: number, posY: number, posZ: number, gain: number) {
    const feedLook = furnaceLook.feed, y0 = ground(furnace.x, furnace.y) + topOf(furnace), progress = (fx.now * feedLook.beads + furnace.id * 0.37) % 1;
    streaks.add(furnace.x, y0, furnace.y, posX, posY, posZ, feedLook.width, warm, feedLook.gain * gain, 0.6);
    streaks.glow(lerp(furnace.x, posX, progress), lerp(y0, posY, progress), lerp(furnace.y, posZ, progress), feedLook.bead, hot, feedLook.beadGain * gain);
  }

  const streams = new Map<number, { at: ReturnType<typeof straight>; t: number | null }>(); // id of a furnace -> {at (duct.ts), t: s since it tore, null while it runs}

  /** What a furnace pours into the shield it lives outside of, or once it is out what is left of that: it is gone from the furnace on. */
  function stream(furnace: Furnace, shield: Dome, dt: number) {
    const streamLook = furnaceLook.stream;
    if (!streams.has(furnace.id)) {
      const [ex, ey, ez] = sideAt(shield, furnace.x, furnace.y, BASES.shield.fed);
      streams.set(furnace.id, { at: straight([furnace.x, ground(furnace.x, furnace.y) + topOf(furnace), furnace.y], [ex, ez, ey]), t: null });
    }
    const duct = streams.get(furnace.id)!;
    if (furnace.dead && duct.t === null) {
      duct.t = 0;
      for (let index = count(streamLook.sparks * em, 12); index > 0; index--) spark(
        ...duct.at(Math.random()), rand(-90, 90), rand(-40, 120), rand(-90, 90), hot, 2, rand(0.6, 1.8), 2, 0.5,
        260, 0.6, 0.05, ground(furnace.x, furnace.y)
      );
    }
    if (duct.t !== null) duct.t += dt;
    const torn = duct.t === null ? 0 : duct.t / streamLook.tears, gain = torn ? (1 - torn) * rand(0.6, 1.7) : 1 + 0.12 * Math.sin(fx.now * 5 + furnace.id);
    if (torn >= 1) return;
    drawDuct(streaks, duct.at, streamLook.glow, warm, streamLook.floor, gain, torn);
    drawDuct(streaks, duct.at, streamLook.core, hot, streamLook.floor, gain, torn);
    streaks.glow(...duct.at(1), streamLook.crown.size, warm, streamLook.crown.gain * gain, streamLook.floor);
    if (!torn) drawBeads(streaks, duct.at, streamLook.run, hot, streamLook.floor, fx.now + furnace.id * 0.37);
  }

  const near = (posX: number, posY: number, range: number = furnaceLook.range) => (posX - camPos.x) ** 2 + (posY - camPos.z) ** 2 < range * range;

  function ofBase(base: Base, dt: number) {
    const { x: posX, y: posY, state, shield, def, furnaces = NONE } = base;
    if (state === 'done' || !furnaces.length) return;
    const close = near(posX, posY), fed = shield && def && 'takes' in def && def.takes;
    if (!close && !(fed && near(posX, posY, furnaceLook.stream.range))) return;
    const { screen } = layoutOf(base), y0 = ground(posX, posY);
    for (const furnace of furnaces) {
      if (fed) stream(furnace, shield, dt);
      if (!close || furnace.dead) continue;
      burn(furnace, 1, dt);
      if (!fed) {
        const dx = furnace.x - posX, dy = furnace.y - posY, gain = screen.radius * 0.75 / Math.max(1, Math.hypot(dx, dy));
        feed(furnace, posX + dx * gain, y0 + screen.height * 0.66, posY + dy * gain, 1);
      }
    }
  }

  function ofGate({ x: posX, y: posY, dead, sealed, furnaces, shield }: Gate, dt: number) {
    if (dead || !near(posX, posY)) return;
    const gain = sealed ? furnaceLook.asleep : 1;
    for (const furnace of furnaces) {
      if (furnace.dead) continue;
      burn(furnace, gain, dt);
      if (shield) feed(furnace, shield.x, shield.ground + shield.h, shield.y, gain);
    }
  }

  /** One is out: its fire leaves it all at once, through the mouths and the chimney. */
  function burst(ev: Ev<'furnaceDown'>) {
    const downLook = furnaceLook.down, embersLook = downLook.embers, { x: posX, y: posY } = ev, y0 = ground(posX, posY), TOP = ENEMIES.furnace.height;
    combat.explosion(posX, posY, downLook.blast, true, 'furnace', downLook.lift);
    sparkBurst(posX, y0 + TOP * 0.8, posY, count(downLook.fountain * em, 8), downLook.speed, hot, downLook.life, 2, 320, 0.05, y0 + 0.5, 0.2);
    flash(posX, y0 + TOP * 0.5, posY, downLook.flash, hot, 1.3, 0.3, 1.5);
    transient('shock', posX, posY, y0, downLook.shock, 0.7, warm, 0.35);
    lights.pulse(posX, y0 + TOP * 0.7, posY, furnaceLook.color, downLook.light, downLook.reach, downLook.lightLife);
    decals.add(posX, posY, downLook.scorch, DECAL.SCORCH, fx.now);
    const [wx, wz] = fx.wind();
    for (let index = count(embersLook.count * em, 6); index > 0; index--) { // they hang in the air long after
      const angle = Math.random() * TAU, distance = Math.random() * embersLook.spread;
      spark(posX + Math.cos(angle) * distance, y0 + rand(20, TOP), posY + Math.sin(angle) * distance, wx + rand(-40, 40), pick(embersLook.up), wz + rand(-40, 40), warm, 1.8, pick(embersLook.life),
        embersLook.width, embersLook.width * 0.3, -10, 0.7, 0.05, y0, rand(0, 0.4));
    }
  }

  return {
    handlers: { furnaceDown: burst },
    draw(world: World, dt: number) {
      for (const base of world.bases ?? NONE) ofBase(base, dt);
      for (const gate of world.barriers ?? NONE) ofGate(gate, dt);
    },
  };
}
