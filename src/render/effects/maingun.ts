// The mech's main guns (WEAPONS): what each fires looks like in flight, throws out at the muzzle and does where it hits. The gatling's
// rounds are the plain tracers of weapons.ts, the autocannon's bursts are explosions (combat.ts) with a ring and rays of their own.
import type { Bullet } from '../../sim/types.ts';
import type { Ev } from '../types.ts';
import type { Toolkit, Color } from './toolkit.ts';
import type { Variant } from '../../config/records.ts';
import * as THREE from 'three';
import { FX, WEAPONS } from '../../config/index.ts';
import { TAU, lerp, norm } from '../../core/math.ts';
import { rgb, rand, pick, count, NO_FLOOR } from './util.ts';

type TrailLook = Pick<typeof LINE, 'gain' | 'width' | 'life' | 'tail' | 'core'> & { len?: number };
type Shot = { b: Bullet; x: number; y: number };

const gunsLook = FX.guns;
const LINE = gunsLook.piercing.round;

/** Main gun effects on the shared toolkit. */
export function createMainGuns(fx: Toolkit) {
  const { fireball, droplet, spark, sparkBurst, flash, streaks, transient, ground, C: { white, trailSmoke } } = fx;
  const colors = Object.fromEntries(Object.keys(WEAPONS).map((id) => [id, rgb(WEAPONS[id].color)]));
  const shellColor = rgb(FX.cannon.color), lineColor = rgb(LINE.color);

  // the lines that piercing rounds and the shells of tanks leave behind: each follows its round and fades once that has stopped
  const lines = Array.from(
    { length: LINE.max + FX.cannon.max },
    () => ({ b: null as Bullet | null, look: LINE as TrailLook, c: null as Color | null, x0: 0, y0: 0, z0: 0, x: 0, y: 0, z: 0, k: 1, t: 0, seen: -1 })
  );
  let nextLine = 0;
  function lineOf(bullet: Bullet) {
    for (const line of lines) if (line.b === bullet) return line;
    return null;
  }

  /** How a round of each gun flies: (b, ux, s, uz, y, speed, room behind it to the muzzle, k its brightness ×, fast: its speed, endless in its first frame). */
  const rounds = {
    autocannon(bullet: Pick<Bullet, 'x' | 'y'>, ux: number, slope: number, uz: number, posY: number, speed: number, room: number, gain: number, fast: number) {
      const roundLook = gunsLook.autocannon.round, len = Math.min(room, fast * roundLook.len);
      streaks.add(bullet.x - ux * len, posY - slope * len, bullet.y - uz * len, bullet.x, posY, bullet.y, roundLook.width, colors.autocannon, roundLook.gain * gain, roundLook.tail);
      streaks.add(
        bullet.x - ux * len * 0.6, posY - slope * len * 0.6, bullet.y - uz * len * 0.6, bullet.x, posY, bullet.y,
        roundLook.width * roundLook.core, white, roundLook.gain * gain, roundLook.tail
      );
    },
    scatter(bullet: Pick<Bullet, 'x' | 'y'>, ux: number, slope: number, uz: number, posY: number, speed: number, room: number, gain: number, fast: number) {
      const roundLook = gunsLook.scatter.round, len = Math.min(room, fast * roundLook.len);
      streaks.add(bullet.x - ux * len, posY - slope * len, bullet.y - uz * len, bullet.x, posY, bullet.y, roundLook.width, colors.scatter, roundLook.gain * gain, roundLook.tail);
    },
    /** A tank's shell: a white-hot bolt on the end of a thick line. */
    cannon(bullet: Bullet, ux: number, slope: number, uz: number, posY: number, speed: number, room: number, gain: number) {
      const cannonLook = FX.cannon;
      follow(bullet, bullet.x, bullet.y, ux, slope, uz, posY, Math.hypot(bullet.x - bullet.x0, bullet.y - bullet.y0), gain, cannonLook, shellColor);
      streaks.glow(bullet.x, posY, bullet.y, cannonLook.width * cannonLook.head, shellColor, cannonLook.gain);
    },
    piercing: (
      { b: bullet, x: posX, y: posZ }: Shot, ux: number, slope: number, uz: number, posY: number, speed: number,
      room: number, gain: number
    ) => follow(bullet, posX, posZ, ux, slope, uz, posY, room, gain, LINE, lineColor),
  };

  /** The line of a round that is now at (x, y, z), begun `room` behind it. */
  function follow(bullet: Bullet, posX: number, posZ: number, ux: number, slope: number, uz: number, posY: number, room: number, gain: number, look: TrailLook, color: Color) {
    let line = lineOf(bullet);
    if (!line) {
      line = lines[nextLine];
      nextLine = (nextLine + 1) % lines.length;
      Object.assign(line, { b: bullet, x0: posX - ux * room, y0: posY - slope * room, z0: posZ - uz * room, k: gain, look, c: color });
    }
    const long = Math.hypot(posX - line.x0, posY - line.y0, posZ - line.z0), cut = look.len && long > look.len ? 1 - look.len / long : 0; // a short one follows its round
    line.x0 += (posX - line.x0) * cut;
    line.y0 += (posY - line.y0) * cut;
    line.z0 += (posZ - line.z0) * cut;
    Object.assign(line, { x: posX, y: posY, z: posZ, t: 0, seen: fx.now });
  }

  function drawLines() {
    for (const line of lines) {
      if (!line.b || !line.c) continue;
      if (line.seen !== fx.now) line.t += fx.dt;
      const { look, c: color } = line, left = 1 - line.t / look.life;
      if (left <= 0) { line.b = null; continue; }
      const gain = look.gain * line.k * left * left;
      streaks.add(line.x0, line.y0, line.z0, line.x, line.y, line.z, look.width, color, gain, look.tail);
      streaks.add(line.x0, line.y0, line.z0, line.x, line.y, line.z, look.width * look.core, white, gain, look.tail);
    }
  }

  const at = new THREE.Vector3(), way = new THREE.Vector3();
  /** Fan of n sparks from three (x, y, z) around the unit way (dx, dy, dz). */
  function fan(
    posX: number, posY: number, posZ: number, dx: number, dy: number, dz: number, amount: number,
    speed: readonly number[], spread: number, life: readonly number[], width: number, color: Color
  ) {
    for (let index = 0; index < amount; index++) {
      const velocity = pick(speed), angle = Math.random() * TAU, off = Math.sqrt(Math.random()) * spread, side = Math.cos(angle) * off;
      spark(
        posX, posY, posZ, (dx - dz * side) * velocity, (dy + Math.sin(angle) * off) * velocity,
        (dz + dx * side) * velocity, color, 2, pick(life), width, width * 0.3, 0, 2, 0.03, NO_FLOOR
      );
    }
  }

  /** A tongue of fire out of the muzzle at `at`, along `way`: the faster its parts, the smaller. */
  function flame([amount, speed, size0, size1, life]: readonly [number, readonly number[], number, number, readonly number[]], color: Color) {
    for (let index = 0, most = count(amount * fx.em, 2); index < most; index++) {
      const progress = (index + Math.random()) / most, velocity = lerp(speed[0], speed[1], progress), size = lerp(size1, size0, progress);
      fireball(at.x, at.y, at.z, way.x * velocity + rand(-20, 20), way.y * velocity + rand(-10, 20), way.z * velocity + rand(-20, 20),
        color, 1.3, size * 0.4, size, pick(life), 0, 3, 0, NO_FLOOR);
    }
  }

  /** What a gun blows out of its muzzle beyond the flash of the view model. */
  function muzzle({ side, gun }: Ev<'shot'>) {
    const config: Variant<typeof gunsLook[keyof typeof gunsLook]> = gunsLook[gun as keyof typeof gunsLook];
    const model = config?.muzzle;
    if (!model) return;
    const color = colors[gun];
    fx.muzzleAt(side, at);
    fx.camera.getWorldDirection(way);
    if (model.fan) fan(at.x, at.y, at.z, way.x, way.y, way.z, count(model.fan[0] * fx.em, 2), model.fan[1], model.fan[2], model.fan[3], model.fan[4], color);
    if ('flame' in model && model.flame) flame(model.flame, color);
    if (model.flash) flash(at.x, at.y, at.z, model.flash[0], color, model.flash[1], model.flash[2]);
    if (!model.smoke) return;
    const [amount, size, life] = model.smoke;
    for (let index = 0; index < amount; index++) {
      const speed = rand(40, 130);
      droplet(at.x, at.y, at.z, way.x * speed + rand(-14, 14), way.y * speed + rand(2, 14), way.z * speed + rand(-14, 14),
        trailSmoke, size * 0.3, size, life * rand(0.7, 1.3), 8, 2.4, 0.02, NO_FLOOR, 0, null, 0.4);
    }
  }

  /** Smoke rolling out of both barrels, hot from a whole magazine. */
  function vent({ gun }: Ev<'reload'>) {
    const [amount, size, life] = gunsLook[gun as 'scatter' | 'piercing' | 'autocannon'].vent;
    fx.camera.getWorldDirection(way);
    for (let index = 0; index < amount * 2; index++) {
      const speed = rand(6, 46);
      fx.muzzleAt(index % 2 ? 1 : -1, at);
      droplet(at.x, at.y, at.z, way.x * speed + rand(-5, 5), rand(6, 22), way.z * speed + rand(-5, 5), trailSmoke, size * 0.25, size,
        life * rand(0.6, 1.3), 12, 1.6, 0.02, NO_FLOOR, 0, null, 0.32);
    }
  }

  /** A shell of the autocannon cracking: a hard ring and a star of splinters over the sparks of its blast. */
  function crack({ x: posX, y: posZ, radius, lift = 0 }: Ev<'explosion'>) {
    const burstLook = gunsLook.autocannon.burst, groundY = ground(posX, posZ) + lift + 6, autocannon = colors.autocannon, turn = Math.random() * TAU;
    transient('shock', posX, posZ, groundY, radius * burstLook.ring, burstLook.life, autocannon, burstLook.gain);
    for (let index = 0; index < burstLook.rays; index++) {
      const angle = turn + ((index + rand(-0.3, 0.3)) / burstLook.rays) * TAU, distance = radius * pick(burstLook.ray), up = rand(0.15, 0.8);
      transient('line', posX + Math.cos(angle) * distance, posZ + Math.sin(angle) * distance, groundY + distance * up, groundY, burstLook.life * rand(0.6, 1.2), autocannon, posX, posZ);
    }
  }

  /** A round going through a body along (ux, uz): a sharp point of light and a thin jet of sparks out of the far side. */
  function puncture({ x: posX, y: posZ, z: height }: Ev<'hit'>, [ux, uz]: readonly number[], color: Color) {
    const punctureLook = gunsLook.piercing.puncture, posY = height ?? ground(posX, posZ) + FX.hit.height;
    flash(posX, posY, posZ, punctureLook.flash[0], color, punctureLook.flash[1], punctureLook.flash[2]);
    fan(posX, posY, posZ, ux, 0, uz, count(punctureLook.sparks * fx.em, 2), punctureLook.speed, punctureLook.spread, punctureLook.life, punctureLook.width, color);
  }

  return {
    rounds, muzzle, vent, crack,
    /** A round met something. Only the player's piercing gun and the shells of tanks answer here; the common hit is combat.ts's. */
    hit(ev: Ev<'hit'>) {
      const world = fx.world, player = world?.player;
      if (ev.pierced) return puncture(ev, ev.pierced, shellColor);
      if (ev.owner === 'player' && !ev.ground && !ev.bounce && !ev.rocket && player?.mode === 'mech' && world.weapon?.id === 'piercing') puncture(ev, norm(ev.x - player.x, ev.y - player.y), colors.piercing);
    },
    draw: drawLines,
    /** A tank fires from (x, y, z) at the sim angle a. */
    cannonade(posX: number, posY: number, posZ: number, angle: number) {
      const [size, gain, life] = FX.cannon.flash, [amount, big, last] = FX.cannon.smoke;
      flash(posX, posY, posZ, size, shellColor, gain, life);
      for (let index = 0; index < amount; index++) {
        const speed = rand(20, 210), side = rand(-0.5, 0.5);
        droplet(
          posX, posY, posZ, (Math.cos(angle) - Math.sin(angle) * side) * speed, rand(4, 26),
          (Math.sin(angle) + Math.cos(angle) * side) * speed, trailSmoke, big * 0.3, big, last * rand(0.6, 1.2),
          10, 1.8, 0.02, NO_FLOOR, 0, null, 0.45
        );
      }
    },
    /** Its shell goes into a giant at (x, y, z). */
    slam(posX: number, posY: number, posZ: number) {
      const { flash: [size, gain, life], ring: [radius, time] } = FX.cannon.hit;
      flash(posX, posY, posZ, size, shellColor, gain, life);
      transient('shockDome', posX, posZ, posY, radius, time, shellColor);
      sparkBurst(posX, posY, posZ, count(26 * fx.em, 6), 420, shellColor, 0.6, 1.6, 300, 0.05, NO_FLOOR, 0.4);
    },
  };
}
