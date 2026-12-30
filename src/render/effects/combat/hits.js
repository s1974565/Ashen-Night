// Rounds that strike something: a wall, a shell they bounce off, or a machine that bleeds ichor.
import { FX } from '../../../config/index.js';
import { clamp } from '../../../core/math.js';
import { rand, pick, count, budget } from '../util.js';
import { DECAL } from '../decals.js';
import { enemyColor } from './style.js';

const H = FX.hit;

/** wound: {ichor, mist} of ichor.js; C: palette of combat.js. Returns hit(ev). */
export function createHits(fx, C, { ichor, mist }) {
  const { em, ground, spark, sparkBurst, flash, puff, splats, debris } = fx;

  // nearest live enemy to a hit (its type colours the ichor); the callback is built once
  let probeX = 0, probeY = 0, probeBest = Infinity, probeType = null;
  const probe = (e) => {
    if (e.dead) return;
    const d = (e.x - probeX) ** 2 + (e.y - probeY) ** 2;
    if (d < probeBest) { probeBest = d; probeType = e.type; }
  };
  function enemyAt(x, y) {
    probeX = x; probeY = y; probeBest = Infinity; probeType = null;
    fx.world?.forEnemiesNear?.(x, y, H.probe, probe);
    return probeType;
  }

  const rich = { player: budget(H.rich.player), others: budget(H.rich.others) };
  /** Whether a hit gets the full effect: a storm of bullets shares a budget, the player's own hits have theirs. */
  function isRich(ev) {
    if (ev.owner === 'player') return rich.player(fx.now);
    return (ev.x - fx.camPos.x) ** 2 + (ev.y - fx.camPos.z) ** 2 < H.rich.range ** 2 && rich.others(fx.now);
  }

  function wallHit(ev, y, g0) {
    const W = H.wall;
    sparkBurst(ev.x, y, ev.y, count(W.sparks * em, 2), H.sparks.speed, C.hit, H.sparks.life * 1.4, H.sparks.width, 800, 0.03, g0 + 0.5, 0.1);
    flash(ev.x, y, ev.y, H.flash, C.pin, 1.5, H.flashLife);
    puff(ev.x, y - 4, ev.y, W.dust, 8, C.wallDust, 1.4, 12);
    for (let i = 0; i < W.chips; i++) debris.spawn(ev.x, y, ev.y, g0, FX.debris.speed * 0.4, rand(0.6, 1.2), C.rock);
  }

  /** How much larger something is drawn that has to be seen from where one shoots. */
  const largeFrom = (x, y, z, { far, most }) => clamp(Math.hypot(x - fx.camPos.x, y - fx.camPos.y, z - fx.camPos.z) / far, 1, most);

  function bounceHit(ev, y, g0) {
    const B = H.bounce, large = largeFrom(ev.x, y, ev.y, B);
    flash(ev.x, y, ev.y, B.flash * large, C.pin, 1.5, H.flashLife);
    sparkBurst(ev.x, y, ev.y, count(B.sparks * em, 2), B.speed, C.hit, B.life, B.width * large, 800, 0.025, g0 + 0.5, 0.15);
    if (!ev.off) return;
    const O = B.off, a = Math.atan2(ev.off[1], ev.off[0]) + rand(-O.astray, O.astray), up = pick(O.up), v = pick(O.speed), flat = v * Math.cos(up);
    spark(ev.x, y, ev.y, Math.cos(a) * flat, Math.sin(up) * v, Math.sin(a) * flat, C.thrownOff, O.gain, pick(O.life), O.width * large, O.width * large * 0.5, O.gravity, 0.4, O.trail, g0 + 0.5);
  }

  function fleshHit(ev, y, g0) {
    const g = H.owner[ev.owner] ?? 1;
    const col = enemyColor(enemyAt(ev.x, ev.y));
    const p = fx.world?.player;
    let bx = 0, bz = 0;
    if (ev.owner === 'player' && p) { // the spurt kicks back toward the gun
      const dx = p.x - ev.x, dz = p.y - ev.y, l = Math.hypot(dx, dz);
      if (l > 1) { bx = (dx / l) * H.ichor.back; bz = (dz / l) * H.ichor.back; }
    }
    flash(ev.x, y, ev.y, H.flash * g, C.pin, 1.2, H.flashLife);
    sparkBurst(ev.x, y, ev.y, count(H.sparks.count * g * em, 1), H.sparks.speed, C.hit, H.sparks.life, H.sparks.width, 800, 0.025, g0 + 0.5, 0.2);
    const crit = ev.crit ? H.crit : null;
    ichor(ev.x, y, ev.y, count(H.ichor.drops * g * em * (crit ? crit.drops : ev.part ? H.part : 1), 1), H.ichor.speed, g0, g, col.ichor, bx, bz);
    mist(ev.x, y, ev.y, count(H.ichor.mist * em, 1), g, col.ichor, g0);
    if (crit) { // a sharp star of white sparks and a torn-off chunk of shell
      const large = largeFrom(ev.x, y, ev.y, crit);
      flash(ev.x, y, ev.y, crit.flash * large, C.crit, 1.4, H.flashLife * 1.3);
      sparkBurst(ev.x, y, ev.y, count(crit.sparks * em, 3), crit.speed, C.crit, crit.life, crit.width * large, 900, 0.02, g0 + 0.5, 0.15);
      debris.spawn(ev.x, y, ev.y, g0, FX.debris.speed * 0.7, pick(crit.chunk), col.body);
    }
    if (Math.random() < H.ichor.splat * g) splats.add(ev.x + rand(-6, 6), ev.y + rand(-6, 6), pick(H.ichor.splatSize), DECAL.OIL, fx.now);
  }

  return function hit(ev) {
    if (ev.ground) return; // the surface answers (ground.js)
    const g0 = ground(ev.x, ev.y);
    const y = ev.z ?? g0 + H.height; // aimed shots report where they struck
    if (!ev.crit && !isRich(ev)) {
      flash(ev.x, y, ev.y, H.flash, ev.wall ? C.pin : C.hit, 1.2, H.flashLife);
      return;
    }
    if (ev.wall) wallHit(ev, y, g0);
    else if (ev.bounce) bounceHit(ev, y, g0);
    else fleshHit(ev, y, g0);
  };
}
