// An enemy falling apart: chunks, sparks, ichor and an oil stain; the large ones blow up and go on popping for a while.
import { ENEMIES, VISUALS, FX, WEAPONS } from '../../../config/index.js';
import { TAU } from '../../../core/math.js';
import { rgb, rand, pick, count } from '../util.js';
import { DECAL } from '../decals.js';
import { enemyColor } from './style.js';

const X = FX.explosion;

/** explosion: that of blast.js; wound: {ichor, mist} of ichor.js; C: palette of combat.js. Returns {kill(ev), laterBoom(s, x, z, radius, lift, big, source), runLater(dt)}. */
export function createKills(fx, C, { explosion, wound: { ichor, mist } }) {
  const { em, ground, discGround, fireball, sparkBurst, flash, puff, splats, debris, varied } = fx;

  const flame = rgb(WEAPONS.incendiary.color);

  // delayed blasts: the secondary ones of huge kills, the bomblets of a round
  const later = Array.from({ length: FX.strike.laterMax }, () => ({ on: false, t: 0, x: 0, z: 0, r: 0, lift: 0, big: true, source: 'kill' }));
  let lHead = 0;
  function laterBoom(t, x, z, r, lift, big = true, source = 'kill') {
    const o = later[lHead];
    lHead = (lHead + 1) % later.length;
    Object.assign(o, { on: true, t, x, z, r, lift, big, source });
  }

  function blowUp(ev, type, r) {
    const K = FX.kill;
    explosion(ev.x, ev.y, r * K.blast, true, 'kill');
    const CH = X.chain, height = ENEMIES[type]?.height || r;
    if (r * K.blast < CH.minRadius) return;
    for (let i = 0; i < CH.count; i++) {
      const a = Math.random() * TAU, d = r * CH.scatter * Math.random();
      laterBoom((i + 1) * CH.gap * rand(0.7, 1.3), ev.x + Math.cos(a) * d, ev.y + Math.sin(a) * d, r * CH.size * rand(0.8, 1.2), height * rand(0.1, 0.6));
    }
  }

  /** The fire on a burning machine bursts out of it as it dies. */
  function flareUp(x, y, z, r, floor) {
    const B = FX.kill.burning;
    for (let i = 0, n = count(B.flames * em, 1); i < n; i++) {
      fireball(x, y, z, rand(-1, 1) * B.speed, B.rise, rand(-1, 1) * B.speed, flame, 1.3, r * B.size[0], r * B.size[1] * rand(0.8, 1.2),
        pick(B.life), B.rise, 1.5, 0, floor, 0.5);
    }
    sparkBurst(x, y, z, count(B.sparks * em, 1), B.sparkSpeed, flame, 0.5, 0.7, 300, 0.04, floor + 0.5, 0.4);
  }

  function kill(ev) {
    const type = ev.enemy;
    const r = ev.radius || ENEMIES[type]?.radius || 12;
    const y0 = ground(ev.x, ev.y);
    const yc = y0 + r * 0.5;
    const col = enemyColor(type);
    const K = FX.kill;
    const D = FX.debris;
    const push = K.thrown.share * Math.min(1, K.thrown.max / (Math.hypot(ev.kx, ev.ky) || 1));
    for (let i = 0, n = count((K.chunks + r * K.chunksPerRadius) * em); i < n; i++) {
      debris.spawn(ev.x, yc, ev.y, y0, D.speed * rand(0.6, 1.2) * Math.sqrt(r / 12), Math.min(D.maxSize, r * rand(D.size[0], D.size[1])),
        varied(col.body, rand(0.8, 1.15)), i === 0 && r > 15, ev.kx * push * rand(0.6, 1.2), ev.ky * push * rand(0.6, 1.2));
    }
    sparkBurst(ev.x, yc, ev.y, count(K.glowBits * em, 1), 120 + r * 6, col.glow, 0.6, Math.max(0.6, r * 0.05), 600, 0.04, y0 + 0.5);
    if (ev.burning) flareUp(ev.x, yc, ev.y, r, y0);
    flash(ev.x, yc, ev.y, r * K.flash, col.glow, 1.2, 0.08);
    const crit = ev.crit ? K.crit : 1;
    ichor(ev.x, yc, ev.y, count(K.ichor * em * crit, 3), FX.hit.ichor.speed * 1.3, y0, (1 + r / 25) * Math.sqrt(crit), col.ichor);
    mist(ev.x, yc, ev.y, count(K.mist * em, 1), 1 + r / 15, col.ichor, y0);
    puff(ev.x, y0, ev.y, count(K.smoke * em, 1), r * 1.2, C.smoke, 2.6, 25, 0.2);
    splats.add(ev.x, discGround(ev.x, ev.y, r) + FX.decal.lift, ev.y, r * K.splat, DECAL.OIL, fx.now);
    if (r >= K.bigRadius && !VISUALS.giants[type]) blowUp(ev, type, r); // a giant takes its time (giants.js)
  }

  /** Sets off the delayed blasts that are due. */
  function runLater(dt) {
    for (const o of later) {
      if (!o.on || (o.t -= dt) > 0) continue;
      o.on = false;
      explosion(o.x, o.z, o.r, o.big, o.source, o.lift);
    }
  }

  return { kill, laterBoom, runLater };
}
