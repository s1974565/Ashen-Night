// Rounds that strike something: a wall, a shell they bounce off, or a machine that bleeds ichor.
import type { Enemy } from '../../../sim/types.ts';
import type { Toolkit } from '../toolkit.ts';
import type { Palette } from '../combat.ts';
import type { Wound } from './ichor.ts';
import type { Ev } from '../../types.ts';
import { FX } from '../../../config/index.ts';
import { clamp } from '../../../core/math.ts';
import { rand, pick, count, budget } from '../util.ts';
import { DECAL } from '../decals.ts';
import { enemyColor } from './style.ts';

const hitLook = FX.hit;

/** wound: {ichor, mist} of ichor.ts; C: palette of combat.ts. Returns hit(ev). */
export function createHits(fx: Toolkit, colors: Palette, { ichor, mist }: Wound) {
  const { em, ground, spark, sparkBurst, flash, puff, splats, debris } = fx;

  // nearest live enemy to a hit (its type colours the ichor); the callback is built once
  let probeX = 0, probeY = 0, probeBest = Infinity, probeType = null;
  const probe = (enemy: Enemy) => {
    if (enemy.dead) return;
    const distance = (enemy.x - probeX) ** 2 + (enemy.y - probeY) ** 2;
    if (distance < probeBest) { probeBest = distance; probeType = enemy.type; }
  };
  function enemyAt(posX: number, posY: number) {
    probeX = posX; probeY = posY; probeBest = Infinity; probeType = null;
    fx.world?.forEnemiesNear?.(posX, posY, hitLook.probe, probe);
    return probeType;
  }

  const rich = { player: budget(hitLook.rich.player), others: budget(hitLook.rich.others) };
  /** Whether a hit gets the full effect: a storm of bullets shares a budget, the player's own hits have theirs. */
  function isRich(ev: Ev<'hit'>) {
    if (ev.owner === 'player') return rich.player(fx.now);
    return (ev.x - fx.camPos.x) ** 2 + (ev.y - fx.camPos.z) ** 2 < hitLook.rich.range ** 2 && rich.others(fx.now);
  }

  function wallHit(ev: Ev<'hit'>, posY: number, g0: number) {
    const wallLook = hitLook.wall;
    sparkBurst(ev.x, posY, ev.y, count(wallLook.sparks * em, 2), hitLook.sparks.speed, colors.hit, hitLook.sparks.life * 1.4, hitLook.sparks.width, 800, 0.03, g0 + 0.5, 0.1);
    flash(ev.x, posY, ev.y, hitLook.flash, colors.pin, 1.5, hitLook.flashLife);
    puff(ev.x, posY - 4, ev.y, wallLook.dust, 8, colors.wallDust, 1.4, 12);
    for (let index = 0; index < wallLook.chips; index++) debris.spawn(ev.x, posY, ev.y, g0, FX.debris.speed * 0.4, rand(0.6, 1.2), colors.rock);
  }

  /** How much larger something is drawn that has to be seen from where one shoots. */
  const largeFrom = (posX: number, posY: number, posZ: number, { far, most }: { far: number; most: number }) => clamp(Math.hypot(posX - fx.camPos.x, posY - fx.camPos.y, posZ - fx.camPos.z) / far, 1, most);

  function bounceHit(ev: Ev<'hit'>, posY: number, g0: number) {
    const bounceLook = hitLook.bounce, large = largeFrom(ev.x, posY, ev.y, bounceLook);
    flash(ev.x, posY, ev.y, bounceLook.flash * large, colors.pin, 1.5, hitLook.flashLife);
    sparkBurst(ev.x, posY, ev.y, count(bounceLook.sparks * em, 2), bounceLook.speed, colors.hit, bounceLook.life, bounceLook.width * large, 800, 0.025, g0 + 0.5, 0.15);
    if (!ev.off) return;
    const offLook = bounceLook.off, angle = Math.atan2(ev.off[1], ev.off[0]) + rand(-offLook.astray, offLook.astray), up = pick(offLook.up), speed = pick(offLook.speed), flat = speed * Math.cos(up);
    spark(
      ev.x, posY, ev.y, Math.cos(angle) * flat, Math.sin(up) * speed, Math.sin(angle) * flat, colors.thrownOff,
      offLook.gain, pick(offLook.life), offLook.width * large, offLook.width * large * 0.5, offLook.gravity, 0.4,
      offLook.trail, g0 + 0.5
    );
  }

  function fleshHit(ev: Ev<'hit'>, posY: number, g0: number) {
    const ownerGain = hitLook.owner[ev.owner as keyof typeof hitLook.owner] ?? 1;
    const col = enemyColor(enemyAt(ev.x, ev.y)!);
    const player = fx.world?.player;
    let bx = 0, bz = 0;
    if (ev.owner === 'player' && player) { // the spurt kicks back toward the gun
      const dx = player.x - ev.x, dz = player.y - ev.y, distance = Math.hypot(dx, dz);
      if (distance > 1) { bx = (dx / distance) * hitLook.ichor.back; bz = (dz / distance) * hitLook.ichor.back; }
    }
    flash(ev.x, posY, ev.y, hitLook.flash * ownerGain, colors.pin, 1.2, hitLook.flashLife);
    sparkBurst(ev.x, posY, ev.y, count(hitLook.sparks.count * ownerGain * em, 1), hitLook.sparks.speed, colors.hit, hitLook.sparks.life, hitLook.sparks.width, 800, 0.025, g0 + 0.5, 0.2);
    const crit = ev.crit ? hitLook.crit : null;
    ichor(ev.x, posY, ev.y, count(hitLook.ichor.drops * ownerGain * em * (crit ? crit.drops : ev.part ? hitLook.part : 1), 1), hitLook.ichor.speed, g0, ownerGain, col.ichor, bx, bz);
    mist(ev.x, posY, ev.y, count(hitLook.ichor.mist * em, 1), ownerGain, col.ichor, g0);
    if (crit) { // a sharp star of white sparks and a torn-off chunk of shell
      const large = largeFrom(ev.x, posY, ev.y, crit);
      flash(ev.x, posY, ev.y, crit.flash * large, colors.crit, 1.4, hitLook.flashLife * 1.3);
      sparkBurst(ev.x, posY, ev.y, count(crit.sparks * em, 3), crit.speed, colors.crit, crit.life, crit.width * large, 900, 0.02, g0 + 0.5, 0.15);
      debris.spawn(ev.x, posY, ev.y, g0, FX.debris.speed * 0.7, pick(crit.chunk), col.body);
    }
    if (Math.random() < hitLook.ichor.splat * ownerGain) splats.add(ev.x + rand(-6, 6), ev.y + rand(-6, 6), pick(hitLook.ichor.splatSize), DECAL.OIL, fx.now);
  }

  return function hit(ev: Ev<'hit'>) {
    if (ev.ground) return; // the surface answers (ground.ts)
    const g0 = ground(ev.x, ev.y);
    const posY = ev.z ?? g0 + hitLook.height; // aimed shots report where they struck
    if (!ev.crit && !isRich(ev)) {
      flash(ev.x, posY, ev.y, hitLook.flash, ev.wall ? colors.pin : colors.hit, 1.2, hitLook.flashLife);
      return;
    }
    if (ev.wall) wallHit(ev, posY, g0);
    else if (ev.bounce) bounceHit(ev, posY, g0);
    else fleshHit(ev, posY, g0);
  };
}
