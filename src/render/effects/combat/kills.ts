// An enemy falling apart: chunks, sparks, ichor and an oil stain; the large ones blow up and go on popping for a while.
import type { Toolkit } from '../toolkit.ts';
import type { Combat, Palette } from '../combat.ts';
import type { Wound } from './ichor.ts';
import type { Ev } from '../../types.ts';
import { ENEMIES, VISUALS, FX } from '../../../config/index.ts';
import { TAU } from '../../../core/math.ts';
import { rand, count } from '../util.ts';
import { DECAL } from '../decals.ts';
import { enemyColor } from './style.ts';

const explosionLook = FX.explosion;

/** explosion: that of blast.ts; wound: {ichor, mist} of ichor.ts; C: palette of combat.ts. Returns {kill(ev), laterBoom(s, x, z, radius, lift, big, source), runLater(dt)}. */
export function createKills(fx: Toolkit, colors: Palette, { explosion, wound: { ichor, mist } }: { explosion: Combat['explosion']; wound: Wound }) {
  const { em, ground, sparkBurst, flash, puff, splats, debris, varied } = fx;


  // delayed blasts: the secondary ones of huge kills, the bomblets of a round
  const later = Array.from({ length: FX.strike.laterMax }, () => ({ on: false, t: 0, x: 0, z: 0, r: 0, lift: 0, big: true, source: 'kill' }));
  let lHead = 0;
  function laterBoom(time: number, posX: number, posZ: number, radius: number, lift: number, big: boolean = true, source: string = 'kill') {
    const pending = later[lHead];
    lHead = (lHead + 1) % later.length;
    Object.assign(pending, { on: true, t: time, x: posX, z: posZ, r: radius, lift, big, source });
  }

  function blowUp(ev: Ev<'kill'>, type: string, radius: number) {
    const killLook = FX.kill;
    explosion(ev.x, ev.y, radius * killLook.blast, true, 'kill');
    const CH = explosionLook.chain, height = ENEMIES[type]?.height || radius;
    if (radius * killLook.blast < CH.minRadius) return;
    for (let index = 0; index < CH.count; index++) {
      const angle = Math.random() * TAU, distance = radius * CH.scatter * Math.random();
      laterBoom((index + 1) * CH.gap * rand(0.7, 1.3), ev.x + Math.cos(angle) * distance, ev.y + Math.sin(angle) * distance, radius * CH.size * rand(0.8, 1.2), height * rand(0.1, 0.6));
    }
  }

  function kill(ev: Ev<'kill'>) {
    const type = ev.enemy;
    const radius = ev.radius || ENEMIES[type]?.radius || 12;
    const y0 = ground(ev.x, ev.y);
    const yc = y0 + radius * 0.5;
    const col = enemyColor(type);
    const killLook = FX.kill;
    const debrisLook = FX.debris;
    const push = killLook.thrown.share * Math.min(1, killLook.thrown.max / (Math.hypot(ev.kx, ev.ky) || 1));
    for (let index = 0, amount = count((killLook.chunks + radius * killLook.chunksPerRadius) * em); index < amount; index++) {
      debris.spawn(ev.x, yc, ev.y, y0, debrisLook.speed * rand(0.6, 1.2) * Math.sqrt(radius / 12), Math.min(debrisLook.maxSize, radius * rand(debrisLook.size[0], debrisLook.size[1])),
        varied(col.body, rand(0.8, 1.15)), index === 0 && radius > 15, ev.kx * push * rand(0.6, 1.2), ev.ky * push * rand(0.6, 1.2));
    }
    sparkBurst(ev.x, yc, ev.y, count(killLook.glowBits * em, 1), 120 + radius * 6, col.glow, 0.6, Math.max(0.6, radius * 0.05), 600, 0.04, y0 + 0.5);
    flash(ev.x, yc, ev.y, radius * killLook.flash, col.glow, 1.2, 0.08);
    const crit = ev.crit ? killLook.crit : 1;
    ichor(ev.x, yc, ev.y, count(killLook.ichor * em * crit, 3), FX.hit.ichor.speed * 1.3, y0, (1 + radius / 25) * Math.sqrt(crit), col.ichor);
    mist(ev.x, yc, ev.y, count(killLook.mist * em, 1), 1 + radius / 15, col.ichor, y0);
    puff(ev.x, y0, ev.y, count(killLook.smoke * em, 1), radius * 1.2, colors.smoke, 2.6, 25, 0.2);
    splats.add(ev.x, ev.y, radius * killLook.splat, DECAL.OIL, fx.now);
    if (radius >= killLook.bigRadius && !VISUALS.giants[type]) blowUp(ev, type, radius); // a giant takes its time (giants.ts)
  }

  /** Sets off the delayed blasts that are due. */
  function runLater(dt: number) {
    for (const object of later) {
      if (!object.on || (object.t -= dt) > 0) continue;
      object.on = false;
      explosion(object.x, object.z, object.r, object.big, object.source, object.lift);
    }
  }

  return { kill, laterBoom, runLater };
}
