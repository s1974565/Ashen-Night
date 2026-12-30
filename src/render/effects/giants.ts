// What a giant (VISUALS.giants) does to the air and the ground around it: smoke from its stacks, slag from its hopper, the glow of
// its furnaces in the haze, dust under its feet, the horizon that lights up behind it as it comes, the wounds in its hull, and its fall.
import type { World, Enemy } from '../../sim/types.ts';
import type { Point } from '../../core/math.ts';
import type { Toolkit } from './toolkit.ts';
import type { Combat } from './combat.ts';
import type { Ev } from '../types.ts';
import { ENEMIES, FX, VISUALS } from '../../config/index.ts';
import { clamp, lerp, smoothstep, TAU } from '../../core/math.ts';
import { risen, sunkOf } from '../../sim/enemies.ts';
import { blend, count, emits, hash, memo, pick, rand, rgb } from './util.ts';
import { MARK } from './marks.ts';
import { DECAL } from './decals.ts';
import { createBulk } from './giantbulk.ts';

export interface Giant {
  id: number; type: string; down: boolean; model: typeof VISUALS.giants[string];
  unit: number; sunk: number; glow: number; since: number; stepAt: number; pour: number;
  x: number; y: number; facing: number; state: string; seen: number; slabs: number;
  whole: Enemy['whole']; open: number; rapt: number; up: number; far: number;
}
export type Place = (giant: Giant, ahead: number, up: number, right: number) => [number, number, number];
interface Bed { x: number; y: number; total: number; t: number }
type Falling = Giant & { t: number; next: number };

const giantsLook = FX.giants;

/** The giants' effects on the shared toolkit; combat: the combat effects (for blasts). Returns {handlers, draw(world, dt)}. */
export function createGiants(fx: Toolkit, combat: Combat) {
  const { smokePuff, spark, sparkBurst, flash, dustRing, transient, streaks, marks, decals, debris, lights, em, ground } = fx;
  const color = memo((css: string) => rgb(css)), listening = memo((gain: number) => memo((css: string) => blend(css, VISUALS.enemyAnim.listen.color, gain)));
  /** The CSS colour of a light on one that a sound may have: violet for as far as it has it. */
  const lightOf = ({ rapt }: Giant, css: string) => (rapt ? listening(rapt)(css) : css), hue = (giant: Giant, css: string) => color(lightOf(giant, css));
  const at: [number, number, number] = [0, 0, 0];
  /** Three-space place of a model point [ahead, up, right] on a giant (a scratch array). */
  function place(giant: Giant, ahead: number, up: number, right: number) {
    const unit = giant.unit, cosine = Math.cos(giant.facing), sine = Math.sin(giant.facing);
    at[0] = giant.x + (ahead * cosine - right * sine) * unit;
    at[1] = ground(giant.x, giant.y) + up * unit * (1 - giant.sunk);
    at[2] = giant.y + (ahead * sine + right * cosine) * unit;
    return at;
  }

  const { mist, slide, searchlight } = createBulk(fx, place);

  function stackSmoke(giant: Giant, dt: number, amount = 1) {
    const stackLook = giantsLook.stack, [wx, wz] = fx.wind();
    for (const [ahead, right, top, radius] of giant.model.stacks) {
      for (let index = emits(stackLook.rate * amount * em * dt); index > 0; index--) {
        const [posX, posY, posZ] = place(giant, ahead, top + radius, right), size = radius * giant.unit * rand(2, 3);
        smokePuff(posX, posY, posZ, wx * stackLook.wind + rand(-1, 1) * stackLook.drift, pick(stackLook.up), wz * stackLook.wind + rand(-1, 1) * stackLook.drift, color(stackLook.color), size,
          size * pick(stackLook.grow), pick(stackLook.life), stackLook.rise, stackLook.drag, 0, 0, stackLook.heat, null, stackLook.opacity);
      }
      if (Math.random() < stackLook.sparks * amount * em * dt) {
        const [posX, posY, posZ] = place(giant, ahead, top + radius, right);
        spark(posX, posY, posZ, rand(-30, 30) + wx, rand(90, 190), rand(-30, 30) + wz, color(stackLook.sparkColor), 2, rand(1.2, 2.6), 2.2, 0.8, -20, 0.8, 0.05, 0);
      }
    }
  }

  /** Slag runs from the hopper in clots that burst on the ground. */
  function slag(giant: Giant, dt: number) {
    const slagLook = giantsLook.slag;
    for (let index = emits(slagLook.rate * dt); index > 0; index--) {
      const angle = Math.random() * TAU, [posX, posY, posZ] = place(giant, Math.cos(angle) * 0.3, giant.model.hopper, Math.sin(angle) * 0.25), y0 = ground(posX, posZ);
      const fall = Math.sqrt((2 * Math.max(1, posY - y0)) / slagLook.gravity);
      spark(
        posX, posY, posZ, rand(-6, 6), 0, rand(-6, 6), color(slagLook.color), slagLook.gain, fall * 1.05,
        pick(slagLook.width), slagLook.width[0], slagLook.gravity, 0, slagLook.trail, y0
      );
      if (Math.random() < slagLook.splash) {
        for (let amount = count(slagLook.drops * em, 2); amount > 0; amount--) {
          spark(posX, y0 + 2, posZ, rand(-1, 1) * slagLook.throw, rand(0.3, 1) * slagLook.throw, rand(-1, 1) * slagLook.throw, color(slagLook.color), 1.6,
            rand(0.5, 1), 1.8, 0.5, 420, 0.5, 0.04, y0 + 0.5, fall);
        }
        decals.add(posX, posZ, pick(slagLook.pool), DECAL.EMBER, fx.now);
      }
    }
  }

  /** The furnaces light the haze about the belly and the ground under it; what it is about to do shows in them. */
  function fires(giant: Giant) {
    const haloLook = giantsLook.halo, charge = haloLook.states[giant.state as keyof typeof haloLook.states] ?? 1, breath = 1 + haloLook.breath * Math.sin(fx.now * haloLook.rate + giant.id);
    const [bx, by, bz] = place(giant, 0, giant.model.belly, 0), lift = fx.through(bx, by, bz, haloLook.floor) * giant.glow * breath;
    streaks.glow(bx, by, bz, haloLook.size, hue(giant, haloLook.color), haloLook.gain * lift * lerp(1, charge, 0.4));
    if (!giant.down) { // the maw is shut by the fall
      const open = clamp(1 - 2.5 * giant.sunk, 0, 1);
      const [ahead, up] = giant.model.maw, [mx, my, mz] = place(giant, ahead, up, 0);
      streaks.glow(
        mx, my, mz,
        haloLook.maw * lerp(haloLook.shut, 1, giant.open) * charge * (1 + haloLook.bared * giant.slabs),
        hue(giant, haloLook.mawColor), haloLook.mawGain * charge * lift * open
      );
    }
    const y0 = fx.discGround(giant.x, giant.y, haloLook.ground) + FX.telegraph.lift;
    marks.add(MARK.GLOW, giant.x, y0, giant.y, 0, haloLook.ground, haloLook.ground, 0, hue(giant, haloLook.color), haloLook.groundGain * giant.glow * breath * charge, 0, 0);
    if (lights.size > haloLook.lightFrom) lights.pulse(bx, y0 + haloLook.lightUp, bz, lightOf(giant, haloLook.color), haloLook.light * giant.glow * charge, haloLook.reach, 0.3, giant);
  }

  // the giants alive, by id: what their effects need, and where they were when they fell
  const giants = new Map<number, Giant>();
  function follow(enemy: Enemy) {
    let giant = giants.get(enemy.id);
    if (!giant) {
      const unit = ENEMIES[enemy.type].radius * VISUALS.enemies[enemy.type].scale;
      giant = { id: enemy.id, type: enemy.type, down: false, model: VISUALS.giants[enemy.type], unit, sunk: 0, glow: 1, since: fx.now, stepAt: -Infinity, pour: 0 } as Giant;
      giants.set(enemy.id, giant);
    }
    giant.x = enemy.x;
    giant.y = enemy.y;
    giant.facing = enemy.facing || 0;
    giant.state = enemy.state;
    giant.seen = fx.now;
    giant.slabs = enemy.slabs ?? 0;
    giant.whole = enemy.whole;
    giant.open = enemy.stance!.open;
    giant.rapt = Math.round((enemy.rapt || 0) * 20) / 20;
    giant.up = risen(enemy);
    if (enemy.state === 'rise' || giant.sunk) giant.sunk = sunkOf(enemy);
    giant.glow = giant.up;
    giant.far = Math.hypot(enemy.x - fx.camPos.x, enemy.y - fx.camPos.z);
    return giant;
  }

  // ---------- on the horizon ----------
  /** While it is far off the sky glows behind it, smoke stands over it and lit dust leaps up at every step, so that it is seen through any haze. */
  function horizon(giant: Giant, dt: number) {
    const omenLook = giantsLook.omen, show = smoothstep(...omenLook.away, giant.far) * smoothstep(0, omenLook.show, fx.now - giant.since);
    if (!show) return;
    const cosine = Math.cos(giant.facing), sine = Math.sin(giant.facing), posX = giant.x - cosine * omenLook.behind, posZ = giant.y - sine * omenLook.behind, groundY = ground(posX, posZ);
    const lift = fx.through(posX, groundY + omenLook.up, posZ, giantsLook.halo.floor) * show * giant.glow, flicker = 1 + 0.12 * Math.sin(fx.now * 1.7) + 0.06 * Math.sin(fx.now * 5.3);
    streaks.glow(posX, groundY + omenLook.up, posZ, omenLook.size, hue(giant, omenLook.color), omenLook.gain * lift * flicker);
    streaks.glow(posX, groundY + omenLook.up * 1.2, posZ, omenLook.size * 0.35, hue(giant, omenLook.core), omenLook.coreGain * lift * flicker);
    const jump = clamp(1 - (fx.now - giant.stepAt) / omenLook.jump, 0, 1) ** 2;
    for (let index = 0; index < omenLook.clouds; index++) {
      const side = ((index + 0.5) / omenLook.clouds - 0.5) * 2 + (hash(index) - 0.5) * 0.3, gain = 1 - side * side,
        size = omenLook.cloud * (0.6 + 0.8 * hash(index + 9)) * (0.8 + 0.35 * jump);
      streaks.glow(posX - sine * omenLook.bank * side, groundY + size * (0.1 + 0.3 * jump * hash(index + 5)), posZ + cosine * omenLook.bank * side, size, hue(giant, omenLook.color),
        omenLook.cloudGain * gain * lift * lerp(0.4, 1, jump));
    }
    const [wx, wz] = fx.wind();
    for (let index = emits(omenLook.smoke * em * dt * show); index > 0; index--) {
      smokePuff(posX + rand(-1, 1) * omenLook.wide, groundY + rand(300, 800), posZ + rand(-1, 1) * omenLook.wide, wx + rand(-20, 20), rand(30, 70), wz + rand(-20, 20),
        color(omenLook.soot), 90, rand(260, 420), rand(7, 11), 14, 0.5, 0, groundY, 0.2, null, 0.7);
    }
  }

  /** Dust boiling out from (x, z) to about r on all sides, tall and slow. */
  function dustWall(posX: number, posZ: number, radius: number, amount: number, opacity = 1) {
    const dustLook = giantsLook.dust, tint = fx.surfaceDust(fx.surface(posX, posZ)), y0 = ground(posX, posZ);
    for (let index = 0; index < amount; index++) {
      const angle = ((index + Math.random()) / amount) * TAU, distance = radius * rand(0.15, 0.45), sp = radius * pick(dustLook.speed), size = radius * pick(dustLook.size);
      smokePuff(posX + Math.cos(angle) * distance, y0 + size * 0.3, posZ + Math.sin(angle) * distance, Math.cos(angle) * sp, sp * pick(dustLook.up), Math.sin(angle) * sp, tint, size * 0.4, size,
        pick(dustLook.life), dustLook.rise, dustLook.drag, rand(0, 0.15), y0, 0, null, dustLook.opacity * opacity);
    }
  }

  // ---------- it gets up ----------
  /** Earth runs off it in sheets and boils up around it as it heaves itself out of the ground. */
  function rise(giant: Giant, dt: number) {
    const riseLook = giantsLook.rise;
    shed(giant, dt * riseLook.shed);
    if (Math.random() < riseLook.slides * dt) slide(giant);
    for (let index = emits(riseLook.walls * (giant.whole ? riseLook.whole : 1) * dt); index > 0; index--) dustWall(giant.x, giant.y, pick(riseLook.dust), count(riseLook.puffs * em, 4), 0.8);
  }

  /** Before one gets up close by the ground there heaves: dust and earth thrown up, ever harder until it breaks out. */
  const beds: Bed[] = [];
  function heave(bed: Bed, dt: number) {
    const heaveLook = giantsLook.rise.heave, gain = (bed.t += dt) / bed.total, y0 = ground(bed.x, bed.y);
    for (let index = emits(heaveLook.dust * gain * em * dt); index > 0; index--) dustWall(bed.x + rand(-1, 1) * heaveLook.wide, bed.y + rand(-1, 1) * heaveLook.wide, pick(heaveLook.size), 4, 0.8);
    for (let index = emits(heaveLook.clods * gain * em * dt); index > 0; index--) debris.spawn(
      bed.x + rand(-1, 1) * heaveLook.wide, y0 + 6, bed.y + rand(-1, 1) * heaveLook.wide, y0,
      rand(0.4, 1) * heaveLook.up * gain, rand(4, 16), color(giantsLook.fall.rubble)
    );
    return gain < 1;
  }

  // ---------- its hull ----------
  /** A slab of its hull breaks away. */
  function hurt(ev: Ev<'giantHurt'>) {
    const giant = nearest(ev), hurtLook = giantsLook.hurt;
    if (!giant) return;
    giant.pour = hurtLook.pour;
    for (let index = 0; index < hurtLook.blasts; index++) {
      const [posX, posY, posZ] = place(giant, rand(-1.9, 1.9), rand(3.4, 7.4), rand(-1.7, 1.7));
      combat.explosion(posX, posZ, pick(hurtLook.blast), true, 'kill', posY - ground(posX, posZ));
    }
    const [pointX, pointY, pointZ] = place(giant, ...giant.model.wounds.at[ev.slabs - 1] as [number, number, number]);
    flash(pointX, pointY, pointZ, giantsLook.fall.flash, color(giantsLook.halo.mawColor), 1.4, 0.45, 1.6);
    sparkBurst(pointX, pointY, pointZ, count(hurtLook.sparks * em), 460, color(giantsLook.slag.color), 2.6, 4, 260, 0.06, 0, -0.1);
    dustWall(ev.x, ev.y, hurtLook.dust, count(hurtLook.puffs * em), 0.8);
  }
  /** What the slabs it has lost laid bare smoulders and smokes. */
  function wounds(giant: Giant, dt: number) {
    const woundLook = giantsLook.hurt.wound, [wx, wz] = fx.wind();
    for (let index = 0; index < giant.slabs; index++) {
      const [posX, posY, posZ] = place(giant, ...giant.model.wounds.at[index] as [number, number, number]), flicker = 0.75 + 0.25 * Math.sin(fx.now * (5 + index) + index * 2.1);
      streaks.glow(posX, posY, posZ, woundLook.size, color(woundLook.color), woundLook.gain * flicker * fx.through(posX, posY, posZ, giantsLook.halo.floor));
      for (let amount = emits(woundLook.rate * em * dt); amount > 0; amount--) {
        smokePuff(posX, posY, posZ, wx + rand(-15, 15), pick(woundLook.up), wz + rand(-15, 15), color(giantsLook.stack.color), woundLook.size0, pick(woundLook.size1), pick(woundLook.life), giantsLook.stack.rise,
          giantsLook.stack.drag, 0, 0, 0.6, null, giantsLook.stack.opacity);
      }
    }
    if (giant.pour > 0) {
      giant.pour -= dt;
      shed(giant, dt);
    }
  }

  // ---------- its fall ----------
  const falls: Falling[] = [];
  function fall(ev: Ev<'kill'>) {
    if (!VISUALS.giants[ev.enemy]) return;
    const giant = giants.get(ev.id) ?? { id: ev.id ?? 0, type: ev.enemy, model: VISUALS.giants[ev.enemy], unit: 100,
      x: ev.x, y: ev.y, facing: 0, sunk: 0, glow: 1 } as Giant;
    giants.delete(ev.id);
    falls.push(Object.assign(giant, { t: 0, next: 0, down: false, state: 'dying' }));
    const [posX, posY, posZ] = place(giant, ...giantsLook.fall.breach);
    flash(posX, posY, posZ, giantsLook.fall.flash, color(giantsLook.halo.mawColor), 1.6, 0.5, 1.6);
    sparkBurst(posX, posY, posZ, count(giantsLook.fall.sparks * em), 420, color(giantsLook.slag.color), 2.4, 4, 260, 0.06, 0, -0.1);
  }
  /** Rust, ash and rubble pour off it while its legs give way. */
  function shed(giant: Giant, dt: number) {
    const shedLook = giantsLook.fall.shed;
    for (let index = emits(shedLook.rate * em * dt); index > 0; index--) {
      const [posX, posY, posZ] = place(giant, rand(-2.4, 2.4), rand(0.4, 6), rand(-2.2, 2.2)), size = pick(shedLook.size);
      smokePuff(posX, posY, posZ, rand(-1, 1) * shedLook.drift, rand(-1, 0.1) * shedLook.drop, rand(-1, 1) * shedLook.drift, color(shedLook.color), size * 0.35, size, pick(shedLook.life),
        6, 0.8, 0, ground(posX, posZ), 0, null, shedLook.opacity);
      if (Math.random() < shedLook.rubble) debris.spawn(posX, posY, posZ, ground(posX, posZ), rand(30, 120), rand(6, 18), color(giantsLook.fall.rubble), false);
    }
  }
  /** Until it is down blasts run through it, faster and faster; then the wreck burns out under its smoke. */
  function drawFall(giant: Falling, dt: number) {
    const fallLook = giantsLook.fall;
    giant.t += dt;
    const out = clamp(1 - giant.t / fallLook.burn, 0, 1);
    giant.glow = out * (hash(Math.floor(giant.t * 14) + giant.id) > 0.35 ? 1.25 : 0.55);
    giant.sunk = VISUALS.enemies[giant.type].corpse.drop * smoothstep(0.5, 1, giant.t / (VISUALS.enemies[giant.type].corpse as { collapse: number }).collapse);
    if (!giant.down && giant.t >= giant.next) {
      giant.next = giant.t + lerp(fallLook.gap[0], fallLook.gap[1], clamp(giant.t / fallLook.rush, 0, 1)) * rand(0.7, 1.3);
      const [posX, posY, posZ] = place(giant, rand(-1.9, 1.9), rand(3.2, 7.6), rand(-1.5, 1.5));
      combat.explosion(posX, posZ, pick(fallLook.blast), true, 'kill', posY - ground(posX, posZ));
    }
    if (!giant.down) shed(giant, dt);
    if (out > 0) { fires(giant); stackSmoke(giant, dt, fallLook.smoke * out); }
    if (giant.down) for (let index = 0; index < fallLook.pyres.length; index++) {
      const [ahead, right, radius] = fallLook.pyres[index], [posX, , posZ] = place(giant, ahead, 0, right);
      fx.flameField(posX, posZ, ground(posX, posZ), radius, out, dt, FX.burn, color(FX.burn.color), color(FX.burn.glowColor), null, 1, false);
    }
    return out > 0;
  }
  function crash(ev: Ev<'giantDown'>) {
    const fallLook = giantsLook.fall, y0 = ground(ev.x, ev.y), giant = falls.find((machine) => !machine.down);
    if (giant) giant.down = true;
    dustWall(ev.x, ev.y, fallLook.wall, count(fallLook.puffs * em));
    dustWall(ev.x, ev.y, fallLook.wall * 0.5, count(fallLook.puffs * 0.5 * em));
    for (let index = 0; index < fallLook.crash; index++) {
      const angle = (index / fallLook.crash) * TAU + 0.5;
      combat.explosion(ev.x + Math.cos(angle) * ev.r * 0.8, ev.y + Math.sin(angle) * ev.r * 0.8, fallLook.crashBlast, true, 'kill', 40);
    }
    sparkBurst(ev.x, y0 + 200, ev.y, count(fallLook.fountain * em), 620, color(giantsLook.slag.color), 3.4, 4, 230, 0.07, y0, -0.1);
    for (let index = count(fallLook.debris * em); index > 0; index--) {
      debris.spawn(ev.x + rand(-1, 1) * ev.r, y0 + rand(40, 300), ev.y + rand(-1, 1) * ev.r, y0, rand(180, 460), rand(6, 22), color(fallLook.rubble), index % 3 === 0);
    }
    transient('shock', ev.x, ev.y, y0, fallLook.wall * 1.6, 1.4, color(FX.explosion.ringColor), 0.35);
    lights.pulse(ev.x, y0 + 260, ev.y, giantsLook.halo.color, fallLook.light, fallLook.wall * 4, 2.2);
    decals.add(ev.x, ev.y, ev.r * fallLook.scorch, DECAL.SCORCH, fx.now);
  }

  function footfall(ev: Ev<'footfall'>) {
    const stepLook = giantsLook.step, y0 = ground(ev.x, ev.y), giant = VISUALS.giants[ev.enemy] && nearest(ev);
    if (giant) giant.stepAt = fx.now;
    if (giant && giant.far < giantsLook.slide.within) slide(giant);
    if (giant && giant.far > giantsLook.omen.away[1]) return dustWall(ev.x, ev.y, giantsLook.omen.dust, count(giantsLook.omen.puffs * em, 4), 0.6);
    dustRing(ev.x, ev.y, y0, ev.r * stepLook.ring, count(stepLook.puffs * em, 6), fx.blastDust(fx.surface(ev.x, ev.y)));
    transient('shock', ev.x, ev.y, y0, ev.r * stepLook.shock, 0.6, color(FX.explosion.ringColor), 0.12);
    decals.add(ev.x, ev.y, ev.r * 1.25, DECAL.DUST, fx.now);
    for (let index = count(stepLook.clods * em); index > 0; index--) {
      debris.spawn(ev.x + rand(-1, 1) * ev.r, y0 + 6, ev.y + rand(-1, 1) * ev.r, y0, rand(90, 220), rand(2, 7), color(giantsLook.fall.rubble));
    }
  }

  /** A round leaves the slag mortars on its shoulders. */
  let launchAt = 0, launched = 0;
  function launch(ev: Ev<'enemyShot'>) {
    const giant = ev.lob && VISUALS.giants[ev.enemy] ? nearest(ev) : null;
    if (!giant) return;
    if (launchAt !== fx.now) { launchAt = fx.now; launched = 0; }
    if (++launched > giantsLook.launch.most) return;
    const launchLook = giantsLook.launch, [ahead, right] = giant.model.launchers[Math.floor(Math.random() * giant.model.launchers.length)];
    const [posX, posY, posZ] = place(giant, ahead + 0.1, giant.model.launcherTop, right * 1.13);
    flash(posX, posY, posZ, Math.max(launchLook.flash, launchLook.least * giant.far), color(giantsLook.halo.mawColor), 1.5, 0.16);
    sparkBurst(posX, posY, posZ, count(launchLook.sparks * em, 3), 260, color(giantsLook.slag.color), 0.9, 2.4, 300, 0.05, 0, 0.5);
    for (let index = 0; index < launchLook.smoke; index++) {
      smokePuff(posX, posY, posZ, rand(-40, 40), rand(60, 160), rand(-40, 40), color(giantsLook.stack.color), 14, rand(60, 100), rand(2.4, 4), 24, 1, 0, 0, 0.8, null, 0.8);
    }
  }
  function nearest(ev: Point) {
    let best = null, least = Infinity;
    for (const giant of giants.values()) {
      const distance = Math.hypot(giant.x - ev.x, giant.y - ev.y);
      if (distance < least) { least = distance; best = giant; }
    }
    return best;
  }

  /** Its packs come out from under the gates in a cloud of dust. */
  function release(ev: Ev<'summon'>) {
    if (VISUALS.giants[ev.enemy]) dustWall(ev.x, ev.y, giantsLook.step.release, count(giantsLook.step.puffs * em, 6));
  }

  return {
    handlers: {
      footfall,
      giantStir: ({ x: posX, y: posY, t: time }: Ev<'giantStir'>) => { if (posX !== undefined) beds.push({ x: posX, y: posY!, t: 0, total: time }); },
      giantRises: ({ x: posX, y: posY, t: time, whole }: Ev<'giantRises'>) => { if (whole) beds.push({ x: posX, y: posY, t: 0, total: time * giantsLook.rise.breaks }); },
      giantDown: crash,
      kill: fall,
      enemyShot: launch,
      summon: release,
      giantHurt: hurt,
    },
    draw(world: World, dt: number) {
      for (let index = beds.length - 1; index >= 0; index--) if (!heave(beds[index], dt)) beds.splice(index, 1);
      let sought = false; // by the ship's light, one at a time
      for (const group of [world.enemies, world.rising]) for (const enemy of group) {
        if (enemy.dead || !VISUALS.giants[enemy.type]) continue;
        const giant = follow(enemy);
        stackSmoke(giant, dt, 1 + giantsLook.hurt.smoke * giant.slabs);
        if (giant.far < giantsLook.slagWithin) slag(giant, dt);
        fires(giant);
        horizon(giant, dt);
        mist(giant, dt);
        if (!sought) searchlight(giant, world.ship);
        sought = true;
        wounds(giant, dt);
        if (giant.up < 1) rise(giant, dt);
      }
      for (const [id, giant] of giants) if (giant.seen !== fx.now) giants.delete(id); // walked off
      for (let index = falls.length - 1; index >= 0; index--) if (!drawFall(falls[index], dt)) falls.splice(index, 1);
    },
  };
}
