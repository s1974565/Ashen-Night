// Objective markers drawn in the world: the extraction zone (hand flare, signal smoke, the dropship's engines overhead
// and their downwash) and side objectives (a ring with posts of light that fill as it goes on, a flare when done, a puff when lost).
// Everything reads world.extract / world.sides and is guarded, so it stays quiet until gameplay provides them.
import type { World, Player } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Ev } from '../types.ts';
import type { Side } from '../../sim/director.ts';
import { FX, SIDE_RULES } from '../../config/index.ts';
import { TAU, clamp, dist, dist2, lerp, smoothstep } from '../../core/math.ts';
import { rgb, rand, pick, count, emits } from './util.ts';
import { MARK } from './marks.ts';
import { namedColor } from './combat.ts';

type Place = Pick<Side, 'x' | 'y' | 'r' | 'holding' | 'progress'>;
type Posts = typeof FX.sides.posts | typeof FX.sides.position.posts;

const extractLook = FX.extract;
const SD = FX.sides;
const TG = FX.telegraph;
const LIVE = new Set(['inbound', 'boarding']);

/** Objective effects on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createObjectives(fx: Toolkit) {
  const { smokePuff, spark, flash, puff, streaks, marks, lights, ground, discGround } = fx;
  const em = fx.em;
  const colors = {
    flare: rgb(extractLook.flare.color, 3), flareCore: rgb(extractLook.flare.core, 4), signal: rgb(extractLook.smoke.color), engine: rgb(extractLook.engines.color, extractLook.engines.gain),
    nav: rgb(extractLook.engines.nav, 3), side: namedColor(SD.color), position: namedColor(SD.position.color),
    done: namedColor(SD.done.color), fail: rgb(SD.fail.color),
  };

  /** The landing zone while the ship is inbound or boarding: flare, signal smoke, and once it is there, engines and downwash. */
  function drawExtract(posX: number, posZ: number, state: string, dt: number) {
    const groundY = ground(posX, posZ), flareLook = extractLook.flare, now = fx.now;
    const fl = rand(flareLook.flicker[0], flareLook.flicker[1]);
    streaks.glow(posX, groundY + flareLook.height, posZ, flareLook.size * fl, colors.flareCore, 1);
    streaks.glow(posX, groundY + flareLook.height, posZ, flareLook.size * 3 * fl, colors.flare, 0.5);
    lights.pulse(posX, groundY + flareLook.height + 8, posZ, flareLook.color, flareLook.light * fl, flareLook.reach, 0.15, 'extractFlare');
    for (let index = 0, amount = emits(flareLook.sparksPerSec * em * dt); index < amount; index++) {
      const angle = Math.random() * TAU;
      spark(posX, groundY + flareLook.height, posZ, Math.cos(angle) * 40, rand(40, 110), Math.sin(angle) * 40, colors.flare, 1, rand(0.3, 0.6), 0.35, 0.1, 300, 1, 0.03, groundY);
    }
    const SM = extractLook.smoke, [wx, wz] = fx.wind();
    for (let index = 0, amount = emits(SM.perSec * em * dt); index < amount; index++) {
      smokePuff(posX, groundY + 4, posZ, wx * SM.wind + rand(-1, 1) * SM.drift, SM.rise, wz * SM.wind + rand(-1, 1) * SM.drift, colors.signal,
        SM.size[0], SM.size[1] * rand(0.8, 1.2), pick(SM.life), SM.rise, 0.6, 0, groundY);
    }
    if (state !== 'boarding') return;
    const EN = extractLook.engines, posY = groundY + EN.hover;
    for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { // four engines under the hull, pointing down
      const ex = posX + ox * EN.spread[0], ez = posZ + oz * EN.spread[1];
      streaks.glow(ex, posY, ez, EN.glow, colors.engine, 1);
      streaks.add(ex, posY - EN.plume, ez, ex, posY, ez, EN.glow * 0.5, colors.engine, 0.25, 0);
    }
    if (Math.sin(now * TAU * EN.navBlink) > 0.6) streaks.glow(posX, posY + 12, posZ - EN.spread[1] * 1.3, 2.5, colors.nav, 1);
    lights.pulse(posX, posY - 40, posZ, EN.color, EN.light, EN.reach, 0.2, 'extractShip');
    const downwashLook = extractLook.downwash, dust = fx.blastDust(fx.surface(posX, posZ));
    marks.add(MARK.GLOW, posX, discGround(posX, posZ, downwashLook.radius) + TG.lift, posZ, 0, downwashLook.radius, downwashLook.radius, 0, colors.engine, downwashLook.glow, 0, 0);
    for (let index = 0, amount = emits(downwashLook.perSec * em * dt); index < amount; index++) { // dust rolling out under the engines
      const angle = Math.random() * TAU, distance = rand(0.2, 0.6) * downwashLook.radius, sp = downwashLook.radius * downwashLook.speed * rand(0.6, 1.2);
      const px = posX + Math.cos(angle) * distance, pz = posZ + Math.sin(angle) * distance, gy = ground(px, pz);
      smokePuff(px, gy + 4, pz, Math.cos(angle) * sp, rand(4, 14), Math.sin(angle) * sp, dust.c, downwashLook.radius * downwashLook.size[0],
        downwashLook.radius * downwashLook.size[1], pick(downwashLook.life), 4, 1.8, 0, gy);
    }
  }

  const sites = new WeakMap<Place, number[][]>(); // side objective → its posts [[x, height, z]]
  function postsOf(place: Place, count?: number) {
    if (!sites.has(place)) {
      const { gap, count: [lo, hi] } = SD.posts, amount = count ?? clamp(Math.round((TAU * place.r) / gap), lo, hi);
      sites.set(place, Array.from({ length: amount }, (_, index) => {
        const angle = (index / amount) * TAU, posX = place.x + Math.cos(angle) * place.r, posZ = place.y + Math.sin(angle) * place.r;
        return [posX, ground(posX, posZ), posZ];
      }));
    }
    return sites.get(place)!;
  }

  /** Posts of light around the edge, each filled as far as the job is: one of them is in view wherever the player looks. */
  function drawPost([x, floor, z]: number[], share: number, { height, width, empty, full }: Posts, gain: number, color = colors.side) {
    streaks.add(x, floor, z, x, floor + height, z, width, color, empty * gain, 1);
    if (share > 0) streaks.add(x, floor, z, x, floor + height * share, z, width, color, full * gain, 1);
  }

  /** The beam marks the switch from afar. Up close, follow the hillside with a dash and a gap per post. */
  function drawPosition(side: Side, player: Player, gain: number) {
    const { x, y, holding } = side, { height, width, glow, gain: intensity, close, posts, ring } = SD.position;
    const distance = dist(x, y, player.x, player.y), far = smoothstep(0, side.r * close.fade, distance);
    const floor = ground(x, y), top = floor + height;
    // Keep a thin guide over the box during the hold, without a bright column across the sight.
    streaks.add(x, floor, y, x, top, y, lerp(close.width, width, far), colors.position, lerp(close.gain, intensity, far) * gain, 1);
    streaks.glow(x, top, y, glow, colors.position, intensity * gain * far);
    if (distance >= SD.posts.near) return;
    const points = postsOf(side, ring.dashes * 2);
    for (let i = 0; i < points.length; i++) {
      if (i % 2 === 0) drawPost(points[i], side.progress, posts, holding ? gain : gain * posts.away, colors.position);
      else if (!holding) continue;
      const [ax, ay, az] = points[i], [bx, by, bz] = points[(i + 1) % points.length];
      streaks.add(ax, ay + TG.lift, az, bx, by + TG.lift, bz, ring.width, colors.position, gain * (holding ? ring.inside : ring.away), 1);
    }
  }

  /** How bright a side objective is drawn: 1 while it is open, fading out once it is done, 0 when lost. */
  function brightness({ state, linger }: Side) {
    if (state === 'active') return 1;
    return state === 'done' ? Math.max(0, 1 - (SIDE_RULES.linger - linger) / SD.posts.fade) : 0;
  }

  /** The circle of a place that fills while the player stands in it, k times as bright as it can be. */
  function drawPlace(place: Place, player: Player, gain: number) {
    const { posts, ring } = SD, posY = discGround(place.x, place.y, place.r) + TG.lift, band = Math.min(0.3, ring.edge / place.r);
    if (dist2(place.x, place.y, player.x, player.y) < posts.near ** 2) {
      for (const point of postsOf(place)) drawPost(point, place.progress, posts, place.holding ? gain : gain * posts.away);
    }
    if (place.holding) marks.add(MARK.RING, place.x, posY, place.y, 0, place.r, place.r, 1, colors.side, ring.inside * gain, band);
    else marks.add(MARK.DASH_CIRCLE, place.x, posY, place.y, 0, place.r, place.r, 0, colors.side, ring.away * gain, band, 0, ring.dashes);
  }

  function drawSides({ sides, player }: World) {
    for (const side of sides) {
      const gain = brightness(side);
      if (gain <= 0) continue;
      if (side.reward.kind === 'position') drawPosition(side, player, gain);
      else drawPlace(side, player, gain);
    }
  }

  const sideAt = (id: number) => fx.world?.sides?.find((side) => side.id === id);

  return {
    handlers: {
      sideDone: (ev: Ev<'sideDone'>) => {
        const side = sideAt(ev.id);
        if (!side) return;
        const doneLook = SD.done, groundY = ground(side.x, side.y);
        fx.sparkBurst(side.x, groundY + 6, side.y, count(doneLook.sparks * em, 4), doneLook.speed, colors.done, 1, 0.6, -40, 0.04, groundY, 0.8);
        flash(side.x, groundY + 10, side.y, doneLook.flash[0], colors.done, doneLook.flash[1], doneLook.flash[2]);
      },
      sideFail: (ev: Ev<'sideFail'>) => {
        const side = sideAt(ev.id);
        if (side) puff(side.x, ground(side.x, side.y), side.y, count(SD.fail.smoke * em, 1), SD.fail.size, colors.fail, 3, 20);
      },
    },
    /** The extraction zone, the house that the distress signal comes from and the side objectives. */
    draw(world: World, dt: number) {
      const ex = world.extract;
      if (ex && LIVE.has(ex.state) && Number.isFinite(ex.x + ex.y)) drawExtract(ex.x, ex.y, ex.state, dt);
      if (world.signal?.state === 'open') drawPlace(world.signal, world.player, 1);
      if (world.sides?.length) drawSides(world);
    },
  };
}
