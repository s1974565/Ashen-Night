// Guns: bullets in flight (one round in a few as a tracer, the rest as faint heat streaks; the mech's other main guns: maingun.ts),
// rockets, enemy bolts, world muzzle flashes for allies and turrets, the gun turret's fire and smoke, and spent casings.
import type { World, Bullet, Sentry } from '../../sim/types.ts';
import type { Ev } from '../types.ts';
import type { Toolkit, Color } from './toolkit.ts';
import * as THREE from 'three';
import { ALLIES, VISUALS, FX } from '../../config/index.ts';
import { TAU, clamp } from '../../core/math.ts';
import { rgb, rand, pick, hash, memo, budget, emits, NO_FLOOR } from './util.ts';
import { createMainGuns } from './maingun.ts';
import { muzzleOf } from './siegeshells.ts';

type Hot = typeof TR.overcharge | null;
type Shot = NonNullable<Bullet['shot']>;
interface BarrelOffset { dx: number; dy: number; dz: number; seen: number }

const teamLook = VISUALS.team;
const TR = FX.tracer;
const muzzleFxLook = FX.muzzleFx;
const gatlingLook = FX.gatling;
const casingLook = FX.casing;
const TURRET = VISUALS.sentries;
const SIDES = [-1, 1];
const CASING = Object.keys(FX.debris.shapes).indexOf('casing');
/** Barrel tips of the turrets: [ahead, up] of where they stand. */
const TIP = {
  gun: [(TURRET.barrel.from + TURRET.barrel.length) * TURRET.scale.gun, TURRET.axis * TURRET.scale.gun],
  rocket: [TURRET.scale.rocket, TURRET.axis * TURRET.scale.rocket],
  turret: [TURRET.turret.tip * TURRET.turret.scale, TURRET.turret.axis * TURRET.turret.scale],
  light: [TURRET.town.tip * TURRET.town.scale, TURRET.town.axis * TURRET.town.scale],
};

/** Weapon effects on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createWeapons(fx: Toolkit) {
  const { smokePuff, droplet, spark, flash, streaks, lights, debris, ground } = fx;
  const palette = {
    tracer: Object.fromEntries(Object.entries(TR.color).map(([owner, tint]) => [owner, rgb(tint)])), shimmer: rgb(TR.shimmer.color),
    rocket: rgb(TR.rocketColor), trailSmoke: fx.C.trailSmoke, ally: rgb(TR.color.ally), sentry: rgb(TR.color.sentry),
    boltCore: rgb(FX.bolt.coreColor), gunSmoke: rgb(muzzleFxLook.smokeColor), overcharge: rgb(TR.overcharge.color), hotSmoke: rgb(gatlingLook.smoke.color), brass: rgb(casingLook.color),
  };
  const guns = createMainGuns(fx);
  /** Colour of the bolts an enemy fires. */
  const boltColor = memo((enemy: string) => rgb(FX.bolt.colors[enemy as keyof typeof FX.bolt.colors] || teamLook.enemyShot));

  /** Is this round a tracer? Stable for a bullet's whole flight (its velocity never changes, but for the fall of a lobbed one), so no per-bullet state. */
  const isTracer = (bullet: Bullet, every: number) => hash(bullet.vx * 0.0731 + bullet.vy * 0.0173 + (bullet.fall ? 0 : bullet.vz || 0) * 0.11) * every < 1;

  const starts = new WeakMap<Shot, BarrelOffset>(), tip = new THREE.Vector3(); // shot of the player's -> {dx, dy, dz (the drawn barrel's end off where it left), seen}
  const seen = { x: 0, y: 0, high: 0, ux: 0, s: 0, uz: 0, room: 0, first: false };
  /**
   * How a round of the player's looks: it leaves the end of the drawn barrel, which is not quite where the simulation has it start, and is on its
   * true path by the point it was aimed at. In its first frame its trace reaches back to the barrel, however far it has come by then.
   */
  function fromBarrel(bullet: Bullet, shot: Shot, height: number, ux: number, slope: number, uz: number) {
    const distance = Math.hypot(bullet.x - shot.x, bullet.y - shot.y);
    let offset = starts.get(shot);
    if (!offset) {
      fx.muzzleAt(shot.side, tip);
      offset = { dx: tip.x - shot.x, dy: tip.y - shot.z, dz: tip.z - shot.y, seen: fx.now };
      starts.set(shot, offset);
    }
    const goal = Math.min(shot.goal, TR.straighten), off = Math.max(0, 1 - distance / goal);
    const first = offset.seen === fx.now, bend = !distance ? 0 : first ? (1 - off) / distance : off && 1 / goal;
    return Object.assign(seen, {
      b: bullet, x: bullet.x + offset.dx * off, y: bullet.y + offset.dz * off, high: height + offset.dy * off,
      ux: ux - offset.dx * bend, s: slope - offset.dy * bend, uz: uz - offset.dz * bend, room: distance, first,
    });
  }

  function drawBullets(world: World) {
    const player = world.player;
    const pilot = player?.mode === 'pilot', boost = player?.overcharge > 0 ? TR.overcharge : null;
    for (const bullet of world.bullets) {
      const sp = Math.hypot(bullet.vx, bullet.vy);
      if (!(sp > 0)) continue;
      const mine = bullet.owner === 'player';
      if (bullet.shot && bullet.z !== undefined) { drawShot(bullet, bullet.shot, bullet.z, sp, boost); continue; }
      const room = mine ? Math.hypot(bullet.x - player.x, bullet.y - player.y) - TR.clip : Infinity;
      if (room <= 0) continue;
      const len = Math.min(room, clamp(sp * TR.speedLen, TR.minLen, TR.maxLen));
      const ux = bullet.vx / sp, uz = bullet.vy / sp;
      // 3D shots fly their true path (vz per unit of ground travel); the rest at their owner's height
      const slope = bullet.z !== undefined ? bullet.vz / sp : 0;
      const posY = bullet.z ?? ground(bullet.x, bullet.y) + (mine ? (pilot ? TR.height.pilot : TR.height.player) : TR.height[bullet.owner as keyof typeof TR.height] ?? TR.height.ally);
      if (bullet.rocket) { drawRocket(bullet, ux, slope, uz, posY, sp, len); continue; }
      if (bullet.gun === 'cannon') guns.rounds.cannon(bullet, ux, slope, uz, posY, sp, room, 1);
      else drawRound(bullet, bullet, ux, slope, uz, posY, len, palette.tracer[bullet.owner] ? bullet.owner as keyof typeof TR.every : 'ally', null);
    }
  }

  function drawShot(bullet: Bullet, shot: Shot, height: number, speed: number, hot: Hot) {
    if (bullet.x === shot.x && bullet.y === shot.y) return; // it leaves next
    const round = fromBarrel(bullet, shot, height, bullet.vx / speed, bullet.vz / speed, bullet.vy / speed);
    const { ux, s: slope, uz, high, room, first } = round;
    const { gun } = bullet;
    if (gun === 'scatter' || gun === 'autocannon' || gun === 'piercing') {
      guns.rounds[gun](round, ux, slope, uz, high, speed, room, hot ? hot.gain : 1, first ? Infinity : speed);
    } else {
      const length = first ? room : Math.min(room, clamp(speed * TR.speedLen, TR.minLen, TR.maxLen));
      drawRound(bullet, round, ux, slope, uz, high, length, 'player', hot);
    }
  }

  /** A plain round b at `at`: a tracer, or no more than a shimmer. */
  function drawRound(bullet: Bullet, at: Pick<Bullet, 'x' | 'y'>, ux: number, slope: number, uz: number, posY: number, len: number, who: keyof typeof TR.every, hot: Hot) {
    if (isTracer(bullet, hot ? hot.every : TR.every[who])) {
      streaks.add(at.x - ux * len, posY - slope * len, at.y - uz * len, at.x, posY, at.y, TR.width[who] * (hot ? hot.width : 1), hot ? palette.overcharge : palette.tracer[who],
        TR.intensity[who] * (hot ? hot.gain : 1), TR.tail);
    } else {
      const length = len * TR.shimmer.len;
      streaks.add(at.x - ux * length, posY - slope * length, at.y - uz * length, at.x, posY, at.y, TR.shimmer.width, palette.shimmer, TR.shimmer.gain, 0);
    }
  }

  function drawRocket(bullet: Bullet, ux: number, slope: number, uz: number, posY: number, sp: number, len: number) {
    streaks.add(bullet.x - ux * len * 0.6, posY - slope * len * 0.6, bullet.y - uz * len * 0.6, bullet.x, posY, bullet.y, TR.rocketWidth, palette.rocket, 2.5, 0);
    streaks.glow(bullet.x, posY, bullet.y, TR.rocketWidth * 2.2, palette.rocket, 2.2);
    if (Math.random() < (sp * fx.dt) / TR.rocketSmokeEvery) {
      smokePuff(bullet.x, posY, bullet.y, rand(-8, 8), rand(4, 12), rand(-8, 8), palette.trailSmoke, 3, 14, 1.8, 6, 1.5, 0, NO_FLOOR);
      spark(bullet.x, posY, bullet.y, -ux * 60, 0, -uz * 60, palette.rocket, 1.5, 0.12, 2, 0.8, 0, 2, 0.02, NO_FLOOR);
    }
  }

  function drawEnemyShots(world: World) {
    const boltLook = FX.bolt;
    for (const enemyShot of world.enemyShots) {
      const sp = Math.hypot(enemyShot.vx, enemyShot.vy);
      if (!(sp > 0)) continue;
      const len = Math.max(boltLook.minLen, sp * boltLook.len);
      const ux = enemyShot.vx / sp, uz = enemyShot.vy / sp;
      const groundY = ground(enemyShot.x, enemyShot.y) + (enemyShot.z ?? boltLook.height), color = boltColor(enemyShot.enemy);
      streaks.add(enemyShot.x - ux * len, groundY, enemyShot.y - uz * len, enemyShot.x, groundY, enemyShot.y, boltLook.size, color, boltLook.intensity, 0.1);
      streaks.glow(enemyShot.x, groundY, enemyShot.y, boltLook.size * boltLook.head, color, boltLook.intensity);
      streaks.glow(enemyShot.x, groundY, enemyShot.y, boltLook.size * boltLook.core, palette.boltCore, boltLook.coreGain);
      if (Math.random() < fx.dt / boltLook.trailEvery) {
        spark(enemyShot.x, groundY, enemyShot.y, rand(-15, 15), rand(-5, 15), rand(-15, 15), color, 1.5, 0.3, boltLook.size * 0.8, 0.3, 40, 1, 0, NO_FLOOR);
      }
    }
  }

  const rich = budget(muzzleFxLook.rich), brass = budget(casingLook.rate);
  const near = (posX: number, posZ: number, range: number) => (posX - fx.camPos.x) ** 2 + (posZ - fx.camPos.z) ** 2 < range ** 2;

  /**
   * Muzzle flash at sim (x, z), height h, firing along angle a and `up` radians above the level: a brief flame tongue of random length and a round flash; near the
   * camera, for as many as the budget allows, also side prongs, a stray spark, and a wisp of gun smoke left hanging.
   */
  function muzzle(posX: number, posZ: number, height: number, angle: number, scale: number, color: Color, up = 0) {
    const groundY = ground(posX, posZ), posY = groundY + height;
    const life = pick(muzzleFxLook.life), size = pick(muzzleFxLook.size) * scale, length = size * pick(muzzleFxLook.length);
    const ux = Math.cos(angle) * Math.cos(up), uz = Math.sin(angle) * Math.cos(up);
    spark(posX, posY, posZ, (ux * length) / life, (Math.sin(up) * length) / life, (uz * length) / life, color, muzzleFxLook.gain, life, size * 0.32, size * 0.1, 0, 0, life, NO_FLOOR);
    flash(posX, posY, posZ, size * rand(0.6, 1), color, muzzleFxLook.gain * 0.8, life);
    if (!near(posX, posZ, muzzleFxLook.range) || !rich(fx.now)) return;
    if (Math.random() < muzzleFxLook.prongs) {
      for (const sd of SIDES) {
        const px = ux * 0.5 - uz * sd, pz = uz * 0.5 + ux * sd;
        spark(posX, posY, posZ, (px * length * 0.35) / life, 0, (pz * length * 0.35) / life, color, muzzleFxLook.gain * 0.7, life, size * 0.18, size * 0.05, 0, 0, life, NO_FLOOR);
      }
    }
    for (let index = 0; index < muzzleFxLook.sparks; index++) {
      const sp = rand(150, 320), sd = rand(-0.4, 0.4);
      spark(posX, posY, posZ, (ux - uz * sd) * sp, rand(-30, 60), (uz + ux * sd) * sp, color, 2, 0.12, 0.4, 0.15, 300, 1, 0.03, groundY);
    }
    if (Math.random() < muzzleFxLook.smoke) {
      const factor = pick(muzzleFxLook.smokeSize) * scale;
      droplet(posX + ux * 4, posY, posZ + uz * 4, ux * 25, 6, uz * 25, palette.gunSmoke, factor * 0.4, factor, pick(muzzleFxLook.smokeLife), 6, 2, 0.02, groundY, 0, null, 0.5);
    }
  }

  /** Smoke blown out of the back of a rocket launcher at height y. */
  function backblast(posX: number, posY: number, posZ: number, angle: number) {
    const backblastLook = muzzleFxLook.backblast, ux = Math.cos(angle), uz = Math.sin(angle), groundY = ground(posX, posZ);
    for (let index = 0; index < backblastLook.count; index++) {
      const sp = backblastLook.speed * rand(0.4, 1);
      droplet(posX - ux * 6, posY, posZ - uz * 6, -ux * sp + rand(-14, 14), rand(-4, 14), -uz * sp + rand(-14, 14), palette.gunSmoke, backblastLook.size[0],
        backblastLook.size[1], pick(backblastLook.life), 8, 2.4, 0, groundY, 0, null, 0.6);
    }
  }

  /** A spent casing leaving a gun at three (x, y, z) that points along angle a, to its right (side 1) or left (-1). */
  function casing(posX: number, posY: number, posZ: number, angle: number, side: number, size = casingLook.size) {
    if (!brass(fx.now)) return;
    const [out, up, back] = casingLook.speed, rx = -Math.sin(angle) * side, rz = Math.cos(angle) * side, speed = out * rand(0.7, 1.3), width = back * rand(0.4, 1.4);
    debris.launch(
      posX, posY, posZ, ground(posX, posZ), rx * speed - Math.cos(angle) * width, up * rand(0.7, 1.3),
      rz * speed - Math.sin(angle) * width, size, palette.brass, 0, CASING, casingLook.life, casingLook.bounce
    );
  }

  const heat = new WeakMap<Sentry, number>(); // gun turret -> how hot its barrels are, 0..1
  /** The turrets' fire while they fire (redrawn every frame, so it flickers like a rotary gun), and their smoke after. */
  function drawTurrets(world: World, dt: number) {
    for (const sentry of world.sentries) {
      if (sentry.kind !== 'gun') continue;
      const temperature = clamp((heat.get(sentry) || 0) + (sentry.firing ? dt / gatlingLook.heat : -dt / gatlingLook.cool), 0, 1);
      heat.set(sentry, temperature);
      if (temperature <= 0) continue;
      const angle = sentry.aim || 0, pitch = sentry.pitch || 0, flat = Math.cos(pitch), uy = Math.sin(pitch), ux = Math.cos(angle) * flat, uz = Math.sin(angle) * flat, groundY = ground(sentry.x, sentry.y) + sentry.up;
      const posX = sentry.x + ux * TIP.gun[0], posY = groundY + TIP.gun[1] + uy * TIP.gun[0], posZ = sentry.y + uz * TIP.gun[0];
      const smokeLook = gatlingLook.smoke;
      if (near(posX, posZ, muzzleFxLook.range)) {
        for (let index = 0, count = emits((sentry.firing ? smokeLook.hot : smokeLook.after * temperature) * dt); index < count; index++) {
          smokePuff(posX - ux * rand(0, 12), posY + 1, posZ - uz * rand(0, 12), rand(-4, 4), smokeLook.rise * 0.5, rand(-4, 4), palette.hotSmoke, smokeLook.size[0],
            smokeLook.size[1] * rand(0.7, 1.2), pick(smokeLook.life), smokeLook.rise, 1.4, 0, NO_FLOOR, 0, null, smokeLook.opacity);
        }
      }
      if (!sentry.firing) continue;
      const gain = pick(gatlingLook.gain), length = gatlingLook.size * pick(gatlingLook.length);
      streaks.add(posX + ux * length, posY + uy * length, posZ + uz * length, posX, posY, posZ, gatlingLook.size * gatlingLook.width, palette.sentry, gain, 1);
      streaks.glow(posX + ux * 2, posY + uy * 2, posZ + uz * 2, gatlingLook.size * gatlingLook.glow * rand(0.7, 1.15), palette.sentry, gain * 0.6);
      for (let index = 0, turn = Math.random() * TAU; index < gatlingLook.arms; index++) { // a star of short flames around the barrels
        const second = turn + (index / gatlingLook.arms) * TAU, radius = gatlingLook.size * pick(gatlingLook.arm), side = Math.cos(second) * radius;
        streaks.add(
          posX - uz * side + ux * radius * 0.6, posY + Math.sin(second) * radius,
          posZ + ux * side + uz * radius * 0.6, posX, posY, posZ, gatlingLook.size * gatlingLook.width * 0.5,
          palette.sentry, gain * 0.7, 1
        );
      }
      lights.pulse(posX, posY, posZ, TR.color.sentry, gatlingLook.light * rand(0.6, 1.1), gatlingLook.lightReach, 0.1, sentry);
    }
  }

  const eject = new THREE.Vector3();
  let twin = 1; // which of a walker's guns fires next
  const handlers = {
    explosion: (ev: Ev<'explosion'>) => ev.source === 'autocannon' && guns.crack(ev),
    hit: (ev: Ev<'hit'>) => { if (ev.shell) guns.slam(ev.x, ev.z!, ev.y); else guns.hit(ev); },
    reload: guns.vent,
    /** The player's own flash belongs to the view model; what else leaves the gun and the brass fly past the cockpit. */
    shot: (ev: Ev<'shot'>) => {
      if (ev.mode !== 'mech' || !fx.world) return;
      guns.muzzle(ev);
      const size = casingLook.mech.size * (FX.guns[ev.gun as keyof typeof FX.guns]?.brass ?? 1);
      if (!size) return;
      const [posX, posY, posZ] = casingLook.mech.at;
      eject.set(posX * ev.side, posY, posZ).applyMatrix4(fx.camera.matrixWorld);
      casing(eject.x, eject.y, eject.z, fx.world.player.aim || 0, ev.side, size);
    },
    allyShot: (ev: Ev<'allyShot'>) => {
      if (ev.second) { // from the roof of a tank
        const { up, ahead } = VISUALS.allies[ev.allyType].second!;
        muzzle(ev.x + Math.cos(ev.aim) * ahead, ev.y + Math.sin(ev.aim) * ahead, up, ev.aim, muzzleFxLook.ally.walker, palette.ally);
        return;
      }
      // the queue overwrites a payload field named `type` with the event name, so the shooter's type comes as allyType
      const { muzzle: [reach, high, right], hinge = 0, twin: both } = VISUALS.allies[ev.allyType], def = ALLIES[ev.allyType];
      const pitch = ev.pitch ?? 0, ahead = hinge + (reach - hinge) * Math.cos(pitch), up = high + (reach - hinge) * Math.sin(pitch);
      const angle = ev.aim ?? 0, side = both ? right * (twin = -twin) : right, distance = ahead - def.radius; // the event stands a radius ahead already
      const posX = ev.x + Math.cos(angle) * distance - Math.sin(angle) * side, posZ = ev.y + Math.sin(angle) * distance + Math.cos(angle) * side;
      muzzle(posX, posZ, up, angle, muzzleFxLook.ally[ev.allyType as keyof typeof muzzleFxLook.ally], def.rocket ? palette.rocket : palette.ally, pitch);
      if (def.hunts) guns.cannonade(posX, ground(posX, posZ) + up, posZ, angle);
      if (def.rocket) backblast(posX - Math.cos(angle) * ahead, ground(posX, posZ) + up, posZ - Math.sin(angle) * ahead, angle);
    },
    sentryShot: (ev: Ev<'sentryShot'>) => {
      if (ev.kind === 'siege') {
        const { x: posX, y: posY, z: posZ } = muzzleOf(ev, ground(ev.x, ev.y));
        muzzle(posX, posZ, posY - ground(posX, posZ), ev.aim, muzzleFxLook.siege, palette.rocket, ev.pitch);
        guns.cannonade(posX, posY, posZ, ev.aim);
        return;
      }
      const { aim: angle, pitch } = ev, groundY = ground(ev.x, ev.y) + ev.up;
      const [reach, high] = TIP[ev.kind], distance = reach * Math.cos(pitch), up = high + reach * Math.sin(pitch), rocket = ev.kind === 'rocket';
      const beside = ev.kind === 'turret' ? (ev.side ?? 0) * TURRET.apart * TURRET.turret.scale : 0, mx = ev.x + Math.cos(angle) * distance - Math.sin(angle) * beside, mz = ev.y + Math.sin(angle) * distance + Math.cos(angle) * beside;
      if (ev.kind !== 'gun') muzzle(mx, mz, up + groundY - ground(mx, mz), angle, rocket ? muzzleFxLook.rocket : muzzleFxLook.town, rocket ? palette.rocket : palette.sentry, pitch);
      if (rocket) backblast(ev.x, groundY + high, ev.y, angle);
      else if (near(ev.x, ev.y, casingLook.range)) casing(ev.x, groundY + high, ev.y, angle, -1);
    },
    wingShot: (ev: Ev<'wingShot'>) => {
      const { x: posX, y: posZ, z: posY, aim } = ev;
      muzzle(posX, posZ, posY - ground(posX, posZ), aim, muzzleFxLook.wing, palette.ally, ev.pitch);
      if (near(posX, posZ, casingLook.range)) casing(posX, posY, posZ, aim, 1);
    },
    enemyShot: (ev: Ev<'enemyShot'>) => {
      if (VISUALS.giants[ev.enemy]) return; // from its mortars: giants.ts
      const groundY = ground(ev.x, ev.y) + (ev.z ?? FX.bolt.height);
      flash(ev.x, groundY, ev.y, FX.bolt.flash, boltColor(ev.enemy), 1.6, muzzleFxLook.life[1] * 1.5);
    },
  };

  return {
    handlers,
    /** Bullets, rockets and bolts in flight, and firing turrets. */
    draw(world: World, dt: number) {
      drawBullets(world);
      guns.draw();
      drawEnemyShots(world);
      drawTurrets(world, dt);
    },
  };
}
