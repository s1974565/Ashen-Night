// The layered blast every explosion is drawn with, and how a crowd of them is thinned out.
import type { Toolkit, Color } from '../toolkit.ts';
import type { Palette } from '../combat.ts';
import { STRIKES, VISUALS, FX } from '../../../config/index.ts';
import { clamp, TAU } from '../../../core/math.ts';
import { rand, pick, memo, count, WET, emits } from '../util.ts';
import { createFountain, earthOf } from './fountain.ts';
import { resolveSource } from './style.ts';

const explosionLook = FX.explosion;

/** Rounded count of at least `min`, but none at all where the source wants none. */
const some = (amount: number, min: number) => (amount > 0 ? count(amount, min) : 0);

/** Blasts on the shared toolkit, C: palette of combat.ts. Returns explosion(x, z, radius, big, source, lift). */
export function createBlast(fx: Toolkit, colors: Palette) {
  const { em, ground, fireball, smokePuff, droplet, spark, flash, dustRing, transient, debris, lights, varied } = fx;
  const fountain = createFountain(fx);
  const blastStyle = memo((source: string) => resolveSource(source, STRIKES[source]?.color));
  /** Ground under a blast: its surface name, whether it is water, and its dust, clod, ejecta and fountain colours. */
  const groundLook = memo((name: string) => {
    const dust = fx.surfaceDust(name);
    return {
      name, wet: WET.has(name), dust, clod: dust.map((channel) => channel * FX.debris.clod), eject: dust.map((channel) => channel * explosionLook.ejecta.tint), earth: earthOf(dust),
    };
  });

  let crowd = 0, crowdAt = 0;
  /** How crowded with blasts the view has been in the last moments; adds a blast of radius R, `far` from the camera, that counts for `share` of one. */
  function joinCrowd(radius: number, far: number, share: number) {
    const crowdLook = explosionLook.crowd;
    crowd *= Math.exp(-Math.max(0, fx.now - crowdAt) / crowdLook.settle);
    crowdAt = fx.now;
    const before = crowd;
    crowd += share * clamp((radius * crowdLook.reach) / Math.max(radius, far), 0, 1);
    return before;
  }

  /**
   * The blast being drawn, shared by its layers (a scratch record). x, z: sim position; y0: ground; yc: its centre's height; R: drawn radius;
   * k: count multiplier; soot: the same for smoke; o: style of its source; gl: look of the ground; dim: how bright it may flash.
   */
  type BlastLook = ReturnType<typeof blastStyle> & { ground?: string };
  type Blast = typeof blast;
  const blast = { x: 0, z: 0, y0: 0, yc: 0, R: 0, k: 0, soot: 0, huge: false, dim: 1, o: null! as BlastLook, gl: null! as ReturnType<typeof groundLook> };

  function flashes({ x: posX, z: posZ, yc, R: radius, huge, dim, o: style }: Blast) {
    const flashLook = explosionLook.flash;
    const glow = dim * style.glow;
    flash(posX, yc + radius * 0.25, posZ, radius * flashLook.size, style.flash, flashLook.gain * glow, flashLook.life);
    flash(posX, yc + radius * 0.35, posZ, radius * flashLook.halo, style.flash, flashLook.haloGain * glow, flashLook.haloLife, 1.5);
    lights.pulse(posX, yc + VISUALS.lights.height + radius * 0.3, posZ, style.light, explosionLook.light.intensity * (huge ? 1.5 : 1) * glow,
      radius * explosionLook.light.distance, explosionLook.light.life * (huge ? 1.6 : 1));
  }

  function flames({ x: posX, z: posZ, y0, yc, R: radius, k: gain, huge, o: style }: Blast) {
    const countsLook = explosionLook.counts;
    const FB = explosionLook.fire;
    for (let index = 0, amount = some(countsLook.fireballs * gain * style.fire, 3); index < amount; index++) {
      const angle = Math.random() * TAU, progress = Math.random(), height = Math.sqrt(1 - progress * progress), sp = radius * pick(FB.speed);
      const ox = Math.cos(angle) * height, oz = Math.sin(angle) * height;
      fireball(posX + ox * radius * FB.spread, yc + radius * (0.12 + 0.2 * progress), posZ + oz * radius * FB.spread, ox * sp, progress * sp * 0.7, oz * sp,
        style.fire3, rand(0.8, 1.25), radius * FB.size[0] * rand(0.7, 1.2), radius * FB.size[1] * rand(0.75, 1.15), pick(FB.life) * (huge ? 1.25 : 1),
        radius * FB.rise, FB.drag, rand(0, 0.03), y0);
    }
  }

  /** The stem of fire under a large one. */
  function fireColumn({ x: posX, z: posZ, y0, yc, R: radius, k: gain, o: style }: Blast) {
    const CF = explosionLook.columnFire;
    for (let index = 0, amount = count(explosionLook.counts.column * gain * style.fire * style.column, 1); index < amount; index++) {
      const share = index / Math.max(1, amount - 1);
      fireball(posX + rand(-0.15, 0.15) * radius, yc + radius * 0.3, posZ + rand(-0.15, 0.15) * radius, rand(-0.2, 0.2) * radius, radius * CF.rise * (0.6 + share), rand(-0.2, 0.2) * radius,
        style.fire3, rand(0.8, 1.1), radius * CF.size[0], radius * CF.size[1] * (1.2 - share * 0.4), pick(CF.life), radius * 0.3, 1.6, CF.delay * share * 3, y0);
    }
  }

  function sparksAndEmbers({ x: posX, z: posZ, y0, yc, R: radius, k: gain, o: style }: Blast) {
    const countsLook = explosionLook.counts;
    const SK = explosionLook.spark, EB = explosionLook.ember;
    for (let index = 0, amount = some(countsLook.sparks * gain * style.sparks, 4); index < amount; index++) {
      const angle = Math.random() * TAU, progress = rand(0.05, 1), height = Math.sqrt(1 - progress * progress), sp = radius * pick(SK.speed);
      spark(posX, yc + radius * 0.15, posZ, Math.cos(angle) * height * sp, progress * sp, Math.sin(angle) * height * sp, style.spark, rand(0.6, 1.3), pick(SK.life),
        SK.width * rand(0.6, 1.3), SK.width * 0.25, SK.gravity, SK.drag, SK.trail, y0 + 0.5, 0, style.hold);
    }
    for (let index = 0, amount = some(countsLook.embers * gain * style.sparks, 2); index < amount; index++) {
      const angle = Math.random() * TAU, sp = radius * pick(EB.speed);
      spark(posX + rand(-0.3, 0.3) * radius, yc + radius * rand(0.2, 0.6), posZ + rand(-0.3, 0.3) * radius, Math.cos(angle) * sp * 0.6, sp, Math.sin(angle) * sp * 0.6,
        style.ember, rand(0.6, 1.2), pick(EB.life), EB.width, EB.width * 0.5, EB.gravity, EB.drag, EB.trail, y0 + 0.5, rand(0, 0.3), style.hold);
    }
  }

  function smokeOf({ x: posX, z: posZ, y0, yc, R: radius, soot, huge, o: style }: Blast) {
    const countsLook = explosionLook.counts;
    const SMK = explosionLook.smoke;
    for (let index = 0, amount = emits(countsLook.smoke * soot); index < amount; index++) { // soot rolling out of the fireball as it burns out
      const angle = Math.random() * TAU, distance = Math.random(), sp = radius * SMK.speed * rand(0.4, 1);
      smokePuff(posX + Math.cos(angle) * distance * radius * 0.35, yc + radius * rand(0.15, 0.5), posZ + Math.sin(angle) * distance * radius * 0.35, Math.cos(angle) * sp, radius * 0.25, Math.sin(angle) * sp,
        style.soot, radius * SMK.size[0], radius * SMK.size[1] * rand(0.8, 1.2), pick(SMK.life) * style.linger, radius * SMK.rise * rand(0.6, 1.3), 1.3,
        pick(SMK.delay), y0, SMK.heat, null, style.thin);
    }
    if (huge && style.column) {
      const SC = explosionLook.smokeColumn;
      for (let index = 0, amount = emits(countsLook.smokeColumn * soot * style.column); index < amount; index++) {
        smokePuff(posX + rand(-0.2, 0.2) * radius, yc + radius * 0.5, posZ + rand(-0.2, 0.2) * radius, rand(-0.15, 0.15) * radius, radius * SC.rise, rand(-0.15, 0.15) * radius,
          style.soot, radius * SC.size[0], radius * SC.size[1] * rand(0.8, 1.2), pick(SC.life) * style.linger, radius * SC.rise * rand(0.7, 1.2), 0.9,
          pick(SC.delay), y0, SC.heat, null, style.thin);
      }
    }
  }

  /** The dirt crown: tall clumps of earth thrown up in a cone that fall back, and a mist of fine dust above them. */
  function ejecta(posX: number, posZ: number, y0: number, radius: number, gain: number, gl: ReturnType<typeof groundLook>) {
    const ejectaLook = explosionLook.ejecta;
    for (let index = 0, amount = count(explosionLook.counts.ejecta * gain); index < amount; index++) {
      const angle = (index / Math.max(1, amount)) * TAU + rand(-0.3, 0.3), height = ejectaLook.cone * rand(0.25, 1), speed = Math.sqrt(1 - height * height);
      const sp = Math.sqrt(2 * ejectaLook.gravity * radius * pick(ejectaLook.height)) / speed; // climbs about height × R
      const scale = radius * pick(ejectaLook.size);
      droplet(posX + Math.cos(angle) * radius * 0.1, y0 + 2, posZ + Math.sin(angle) * radius * 0.1, Math.cos(angle) * height * sp, speed * sp, Math.sin(angle) * height * sp,
        varied(gl.eject, rand(0.7, 1.15)), scale * 0.6, scale * rand(1.2, 1.8), pick(ejectaLook.life), 0, 0.3, rand(0, 0.03), y0, 0, ejectaLook.gravity, 1, ejectaLook.stretch);
    }
    for (let index = 0, amount = count(explosionLook.counts.ejecta * gain * ejectaLook.mist); index < amount; index++) {
      const angle = Math.random() * TAU, distance = rand(0.1, 0.4) * radius;
      smokePuff(posX + Math.cos(angle) * distance, y0 + radius * rand(0.3, 0.8), posZ + Math.sin(angle) * distance, Math.cos(angle) * radius * 0.3, radius * rand(0.2, 0.6), Math.sin(angle) * radius * 0.3,
        gl.dust, radius * 0.2, radius * rand(0.5, 0.8), rand(2.5, 4), 8, 1.4, rand(0.08, 0.2), y0);
    }
  }

  /** Thin haze left hanging over a blast site, drifting downwind (n may be fractional). */
  function haze(posX: number, posZ: number, yc: number, radius: number, amount: number, color: Color) {
    const HZ = explosionLook.haze, [wx, wz] = fx.wind();
    for (let index = 0, particles = emits(amount); index < particles; index++) {
      const angle = Math.random() * TAU, distance = rand(0, 0.5) * radius, scale = radius * pick(HZ.size);
      smokePuff(posX + Math.cos(angle) * distance, yc + scale * 0.35, posZ + Math.sin(angle) * distance, wx * HZ.wind, HZ.rise, wz * HZ.wind, color, scale * 0.6, scale,
        pick(HZ.life), HZ.rise, 0.05, pick(HZ.delay), yc, 0, null, HZ.opacity);
    }
  }

  function clods({ x: posX, z: posZ, y0, R: radius, k: gain, o: style, gl }: Blast) {
    for (let index = 0, amount = count(explosionLook.counts.debris * gain * style.debris); index < amount; index++) {
      const color = gl.wet || index % 3 === 0 ? colors.rock : gl.clod;
      debris.spawn(posX, y0 + 5, posZ, y0, FX.debris.speed * rand(1, 1.8) * Math.sqrt(radius / 100), rand(1.5, FX.debris.maxSize) * Math.min(1.6, radius / 80),
        varied(color, rand(0.75, 1.2)), Math.random() < explosionLook.trailShare);
    }
  }

  let turn = 0; // of the small blasts, one after another

  /** One of hundreds of small blasts at once (X.pop): a spark of fire, and the earth it throws up. */
  function pop(posX: number, posZ: number, radius: number, style: BlastLook, lift: number) {
    const popLook = explosionLook.pop, far = Math.hypot(posX - fx.camPos.x, posZ - fx.camPos.z), distant = far > popLook.far;
    turn++;
    if (distant && turn % 2) return;
    const extent = radius * pick(popLook.vary) * (distant ? popLook.more : 1), y0 = ground(posX, posZ), posY = y0 + lift, { fire, dirt, dust } = popLook;
    const dim = clamp(far / (extent * explosionLook.crowd.near), explosionLook.crowd.floor, 1) / (1 + joinCrowd(extent, far, style.crowd) * explosionLook.crowd.flash);
    flash(posX, posY + extent * 0.3, posZ, extent * popLook.flash[0], style.flash, popLook.flash[1] * dim, popLook.flash[2]);
    for (let index = emits(fire.count * em); index > 0; index--) {
      const angle = Math.random() * TAU, sp = extent * pick(fire.speed);
      fireball(
        posX, posY + extent * 0.2, posZ, Math.cos(angle) * sp * 0.6, sp, Math.sin(angle) * sp * 0.6, style.fire3,
        rand(0.7, 1.1), extent * fire.size[0], extent * fire.size[1], pick(fire.life), extent * 0.5, 4, 0, posY
      );
    }
    for (let index = emits(popLook.sparks * em); index > 0; index--) {
      const angle = Math.random() * TAU, sp = extent * pick(explosionLook.spark.speed);
      spark(
        posX, posY + 2, posZ, Math.cos(angle) * sp * 0.7, sp * rand(0.4, 1), Math.sin(angle) * sp * 0.7,
        style.spark, rand(0.6, 1.2), pick(explosionLook.spark.life), explosionLook.spark.width, 0.2,
        explosionLook.spark.gravity, explosionLook.spark.drag, explosionLook.spark.trail, posY + 0.5, 0,
        style.hold
      );
    }
    if (turn % popLook.lit === 0) lights.pulse(posX, posY + VISUALS.lights.height, posZ, style.light, popLook.light, extent * explosionLook.light.distance * 2, explosionLook.light.life);
    if (lift > extent) return; // up on a hull there is no earth to throw
    const gl = groundLook(fx.surface(posX, posZ));
    for (let index = emits(dirt.count * em); index > 0; index--) {
      const angle = Math.random() * TAU, height = explosionLook.ejecta.cone * Math.random(), speed = Math.sqrt(2 * explosionLook.ejecta.gravity * extent * pick(dirt.height)), scale = extent * pick(dirt.size);
      droplet(
        posX, y0 + 2, posZ, Math.cos(angle) * height * speed, speed, Math.sin(angle) * height * speed,
        varied(gl.eject, rand(0.7, 1.15)), scale, scale * 1.7, pick(dirt.life), 0, 0.3, 0, y0, 0,
        explosionLook.ejecta.gravity, 1, explosionLook.ejecta.stretch
      );
    }
    for (let index = emits(dust.count * em); index > 0; index--) {
      const angle = Math.random() * TAU;
      smokePuff(
        posX, y0 + extent * 0.4, posZ, Math.cos(angle) * extent * 0.7, extent * rand(0.5, 1.3),
        Math.sin(angle) * extent * 0.7, gl.dust, extent * dust.size[0], extent * dust.size[1] * rand(0.8, 1.2),
        pick(dust.life), 6, 1.6, rand(0, 0.05), y0, 0, null, dust.opacity
      );
    }
  }

  /**
   * Layered blast at sim (x, z): a short white-hot flash and light, a fireball (+ stem) that burns out into soot, fast
   * fragments and embers, billowing lit smoke (+ column), a dirt crown and dust skirt in the ground's colours, clods,
   * a faint shock ring and the haze that lingers after.
   */
  return function explosion(posX: number, posZ: number, radius: number, big: boolean, source?: string, lift: number = 0) {
    if (!Number.isFinite(posX + posZ + radius + lift) || radius <= 0) return;
    const style: BlastLook = blastStyle(source!);
    if (style.pops) return pop(posX, posZ, radius, style, lift);
    const extent = radius * style.scale;
    const y0 = ground(posX, posZ);
    const crowdLook = explosionLook.crowd, far = Math.hypot(posX - fx.camPos.x, posZ - fx.camPos.z), crowded = joinCrowd(extent, far, style.crowd);
    const gain = ((extent / 100) * em) / (1 + crowded * crowdLook.count);
    const huge = big || extent >= explosionLook.bigRadius;
    const gl = groundLook(style.ground ?? fx.surface(posX, posZ));
    blast.x = posX; blast.z = posZ; blast.y0 = y0; blast.yc = y0 + lift;
    blast.R = extent; blast.k = gain; blast.huge = huge; blast.o = style; blast.gl = gl;
    blast.soot = ((extent / 100) * em * style.smoke) / (1 + crowded * crowdLook.smoke);
    blast.dim = clamp(far / (extent * crowdLook.near), crowdLook.floor, 1) / (1 + crowded * crowdLook.flash);
    if (style.glow) flashes(blast);
    flames(blast);
    if (huge && style.column && style.fire) fireColumn(blast);
    sparksAndEmbers(blast);
    smokeOf(blast);
    if (!gl.wet && lift < extent * 0.3) {
      ejecta(posX, posZ, y0, extent, gain * style.ejecta, gl);
      if (style.fountain) fountain(posX, posZ, y0, extent, style.fountain, gl.earth, em / (1 + crowded * crowdLook.fountain));
    }
    if (lift < extent) dustRing(posX, posZ, y0, extent * 0.6, count(explosionLook.counts.dust * Math.sqrt(gain) * style.dust, 3), fx.blastDust(gl.name));
    if (lift < extent) clods(blast);
    haze(posX, posZ, blast.yc, extent, (explosionLook.counts.haze * fx.Q.haze * style.haze * em) / (1 + crowded * crowdLook.smoke), gl.dust);
    if (huge && lift < extent) transient('shock', posX, posZ, y0, radius, explosionLook.shock.life, colors.ring, explosionLook.shock.blast / explosionLook.shock.gain);
  };
}
