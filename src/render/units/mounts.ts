// Guns that people have mounted, great and small: their beds and barrels, the plates of armour around them that wear, tear and fall off (sim/combat/plates.ts), what holds a patched one together, how a great
// one is loaded behind its turret, the ammunition beside the small ones, and the wreck that stays where one was destroyed.
import type { World, Sentry } from '../../sim/types.ts';
import type { HeightAt, Ev } from '../types.ts';
import type { Batches, Batch } from './batches.ts';
import { VISUALS } from '../../config/index.ts';
import { approach, clamp, lerp, smoothstep } from '../../core/math.ts';
import { loadingOf } from '../../sim/siegeguns.ts';
import { newPose, resetPose } from './pose.ts';

interface GunWreck { kind: string; x: number; z: number; foot: number; up: number; aim: number; turn: number }
interface FallingPlate {
  pose: ReturnType<typeof newPose>; batch: Batch; vx: number; vy: number; vz: number;
  spin: number; roll: number; lies: number;
}

const { sentries: SENTRY } = VISUALS, { plates: plateLook, load, ammo: AMMO, hurt: HURT, wreck } = SENTRY;
const SIDES = [-1, 1];
const rand = ([low, high]: readonly number[]) => low + Math.random() * (high - low);

/** How it is with a gun: the share of its own hull that is gone, 0..1. */
export const harmOf = (sentry: Sentry) => (sentry.maxHp < Infinity ? 1 - sentry.hp / sentry.maxHp : 0);

/** batches (units/batches.ts); tiltOf(s, dt): how far its gun is raised by now. */
export function createMounts({ cannon, mount, sentryBase, sentryHeads, townGun }: Batches, heightAt: HeightAt, tiltOf: (sentry: Sentry, dt: number) => number) {
  const pose = newPose(), hot = new WeakMap<Sentry['plates'][number], { hp: number; flash: number }>(); // plate -> {hp (as last drawn), flash}
  const falling: FallingPlate[] = [], wrecks: GunWreck[] = [];

  function place(posX: number, posY: number, posZ: number, scale: number) {
    pose.x = posX; pose.y = posY; pose.z = posZ;
    pose.sx = pose.sy = pose.sz = scale;
  }

  /** Puts `pose` at [ahead, up, right] metres from (x, y, z), turned by yaw. */
  function at(posX: number, posY: number, posZ: number, yaw: number, scale: number, ahead: number, up: number, right = 0) {
    const cosine = Math.cos(yaw), sine = Math.sin(yaw);
    place(posX + (ahead * cosine + right * sine) * scale, posY + up * scale, posZ + (right * cosine - ahead * sine) * scale, scale);
    pose.yaw = yaw;
  }

  // ---------------------------------------------------------------- plates
  /** Where the plate at angle a stands around a gun of this kind. */
  function stand({ kind, x: posX, y: posY, plates, def }: Sentry, angle: number, foot: number) {
    const { out, tall } = plateLook[kind as 'turret' | 'siege'], { scale } = scaleOf(kind), wide = 2 * out * Math.tan(def.plates!.over / plates.length / 2) * plateLook.lap * scale;
    place(posX + Math.cos(angle) * out * scale, foot, posY + Math.sin(angle) * out * scale, 1);
    pose.sx = tall * scale;
    pose.sy = tall * scale;
    pose.sz = wide;
    pose.yaw = -angle;
    pose.pitch = plateLook.lean;
  }

  function pushPlates(sentry: Sentry, foot: number, dt: number) {
    sentry.plates.forEach((plate, index) => {
      if (!(plate.hp > 0)) return;
      const left = plate.hp / sentry.plateHp, torn = left < plateLook.torn;
      let heatState = hot.get(plate);
      if (!heatState) hot.set(plate, (heatState = { hp: left, flash: 0 }));
      if (left < heatState.hp - 0.004) heatState.flash = 1;
      heatState.hp = left;
      heatState.flash -= heatState.flash * approach(9, dt);
      resetPose(pose);
      stand(sentry, sentry.aim + plate.a, foot);
      pose.char = (1 - left) * plateLook.char;
      pose.flash = heatState.flash * plateLook.flash;
      if (torn) {
        pose.pitch -= plateLook.loose * (1 - left / plateLook.torn);
        pose.roll = 0.1 * (index % 2 ? 1 : -1) * (1 - left / plateLook.torn);
      }
      (sentry.patched ? mount.scrap : torn ? mount.torn : mount.plate).push(pose);
    });
  }

  /** One comes off (event gunPlate): it tips over outward, tumbles down to where it lies for a while and sinks in. */
  function shed(world: World, { id, a: angle, x: posX, y: posY, up, patched }: Ev<'gunPlate'>) {
    const sentry = world.sentries.find((candidate) => candidate.id === id), fallLook = plateLook.fall;
    if (!sentry) return;
    resetPose(pose);
    stand(sentry, angle, heightAt(posX, posY) + up);
    const speed = rand(fallLook.out), side = (Math.random() - 0.5) * 40;
    if (falling.length >= plateLook.most) falling.shift();
    falling.push({ pose: { ...pose, char: plateLook.char, yaw: pose.yaw }, batch: patched ? mount.scrap : mount.torn, vx: Math.cos(angle) * speed - Math.sin(angle) * side, vz: Math.sin(angle) * speed + Math.cos(angle) * side, vy: rand(fallLook.up),
      spin: -fallLook.spin * (0.7 + Math.random() * 0.6), roll: (Math.random() - 0.5) * fallLook.spin, lies: -1 });
  }

  function syncFalling(dt: number) {
    const fallLook = plateLook.fall;
    let count = 0;
    for (const plate of falling) {
      const { pose: output } = plate;
      if (plate.lies < 0) {
        plate.vy -= fallLook.gravity * dt;
        output.x += plate.vx * dt; output.y += plate.vy * dt; output.z += plate.vz * dt;
        output.pitch += plate.spin * dt;
        output.roll += plate.roll * dt;
        const floor = heightAt(output.x, output.z) + output.sx * 0.06;
        if (output.y < floor && plate.vy < 0) { // flat on its face
          Object.assign(output, { y: floor, pitch: -Math.PI / 2, roll: 0 });
          plate.lies = 0;
        }
      } else {
        plate.lies += dt;
        if (plate.lies > fallLook.lies) output.y -= (output.sx * 0.3 * dt) / fallLook.sinks;
        if (plate.lies > fallLook.lies + fallLook.sinks) continue;
      }
      falling[count++] = plate;
      plate.batch.push(output);
    }
    falling.length = count;
  }

  // ---------------------------------------------------------------- guns
  const scaleOf = (kind: string) => ({ scale: SENTRY[kind as 'turret' | 'siege']?.scale ?? SENTRY.scale[kind as keyof typeof SENTRY.scale] });

  /** Behind the turret, on one side of it. */
  function pushLoading(sentry: Sentry, side: number, posX: number, posY: number, posZ: number, yaw: number, scale: number) {
    const { jams } = load, progress = loadingOf(sentry, side), part = ([from, to]: readonly number[]) => {
      const gain = clamp((progress - from) / (to - from), 0, 1), limps = harmOf(sentry) > 1 - jams.below;
      return smoothstep(0, 1, limps ? clamp(gain + (Math.sin(gain * Math.PI * 2 * jams.times) * jams.share) / (Math.PI * 2 * jams.times), 0, 1) : gain);
    };
    const { flash, char, glow } = pose, [hx, hy] = load.hatch, up = part(load.rise), rammed = part(load.ram), down = part(load.sink), open = part(load.open) - part(load.shut);
    const like = (batch: Batch, ahead: number, high: number, pitch: number) => {
      at(posX, posY, posZ, yaw, scale, ahead, high, side * SENTRY.apart);
      Object.assign(pose, { pitch, roll: 0, flash, char, glow });
      batch.push(pose);
    };
    like(mount.breech, hx, hy, -load.swing * open);
    const height = lerp(load.low, load.high, up) - (load.high - load.low) * down, tilt = (1 - smoothstep(load.tilts, 1, up) + smoothstep(0, 1 - load.tilts, down)) * (Math.PI / 2);
    like(mount.loader, load.rails, height, tilt);
    if (up > 0 && rammed < 1) like(mount.shell, load.rails + rammed * load.push, height, tilt);
  }

  /** A gun on a fortress wall, great or small: its barrels run back as they fire, by turns. */
  function pushCannon(sentry: Sentry, dt: number) {
    const LOOK = SENTRY[sentry.kind as 'turret' | 'siege'], { x: posX, y: posZ } = sentry, foot = heightAt(posX, posZ) + sentry.up, great = sentry.kind === 'siege', every = great ? sentry.load ?? 0 : 1 / sentry.def.rate!, since = every ? every - sentry.cd : Infinity;
    const kick = sentry.cd > 0 && since < LOOK.rest ? LOOK.kick * (1 - since / LOOK.rest) ** 2 : 0, char = harmOf(sentry) * HURT.char, yaw = -(sentry.aim || 0), posY = foot + LOOK.axis * LOOK.scale;
    resetPose(pose);
    place(posX, foot, posZ, LOOK.scale);
    pose.yaw = -sentry.front;
    pose.char = char;
    pose.glow = SENTRY.glow;
    cannon.base.push(pose);
    pose.yaw = yaw;
    pose.y = posY;
    cannon.head.push(pose);
    if (sentry.patched) mount.patch.push(pose);
    pose.pitch = tiltOf(sentry, dt);
    for (const side of SIDES) {
      at(posX, posY, posZ, yaw, LOOK.scale, sentry.side !== side ? 0 : -kick / LOOK.scale, 0, side * SENTRY.apart);
      cannon.barrels.push(pose);
    }
    if (great) for (const side of SIDES) pushLoading(sentry, side, posX, posY, posZ, yaw, LOOK.scale);
  }

  function pushAmmo(sentry: Sentry, foot: number) {
    const { back, scale } = AMMO[sentry.kind as keyof typeof AMMO];
    resetPose(pose);
    at(sentry.x - Math.cos(sentry.front) * back, foot, sentry.y - Math.sin(sentry.front) * back, -sentry.front, scale, 0, 0);
    mount.ammo.push(pose);
  }

  // ---------------------------------------------------------------- wrecks
  /** What is left of a gun (event sentryEnd) stays where it stood; not on a wall that went down with it, nor on a carrier. */
  function leave({ kind, x: posX, y: posY, up, aim, town, cause }: Ev<'sentryEnd'>) {
    if (!town || cause === 'felled' || up === undefined || !(plateLook[kind as 'turret' | 'siege'] || kind === 'light')) return;
    if (wrecks.length >= wreck.most) wrecks.shift();
    wrecks.push({ kind, x: posX, z: posY, foot: heightAt(posX, posY) + up, up, aim, turn: Math.random() < 0.5 ? -1 : 1 });
  }

  function part(remains: GunWreck, batch: Batch, scale: number, high: number, [sinks, yaw, pitch, roll]: readonly number[], back = 0, right = 0) {
    resetPose(pose);
    at(remains.x, remains.foot, remains.z, -remains.aim + yaw * remains.turn, scale, -back, high - sinks, right);
    Object.assign(pose, { pitch, roll: roll * remains.turn, char: 1, glow: 0 });
    batch.push(pose);
  }

  function syncWrecks() {
    let count = 0;
    for (const remains of wrecks) {
      if (Math.abs(heightAt(remains.x, remains.z) + remains.up - remains.foot) > wreck.gone) continue; // the wall under it has gone down
      wrecks[count++] = remains;
      const { scale } = scaleOf(remains.kind), look = SENTRY[remains.kind as 'turret' | 'siege'];
      if (remains.kind === 'light') {
        part(remains, townGun.base, SENTRY.town.scale, 0, [0, 0, 0, 0]);
        part(remains, townGun.head, SENTRY.town.scale, SENTRY.town.axis, wreck.head);
      } else if (look?.axis) {
        part(remains, cannon.base, scale, 0, [0, 0, 0, 0]);
        part(remains, cannon.head, scale, look.axis, wreck.head);
        for (const side of SIDES) part(remains, cannon.barrels, scale, look.axis, wreck.barrels, 0.7, side * SENTRY.apart);
      } else {
        part(remains, sentryBase, scale, 0, [0, 0, 0, 0]);
        part(remains, sentryHeads[remains.kind], scale, 0, [0.12, 0.4, -0.2, 0.34]);
      }
    }
    wrecks.length = count;
  }

  return {
    pushCannon,
    /** What stands around a gun of the town, whatever it is itself. */
    pushAround(sentry: Sentry, dt: number) {
      const foot = heightAt(sentry.x, sentry.y) + sentry.up;
      if (sentry.plates.length && plateLook[sentry.kind as 'turret' | 'siege']) pushPlates(sentry, foot, dt);
      if (AMMO[sentry.kind as keyof typeof AMMO]) pushAmmo(sentry, foot);
    },
    sync(dt: number) {
      syncFalling(dt);
      syncWrecks();
    },
    handlers: { gunPlate: shed, sentryEnd: (world: World, ev: Ev<'sentryEnd'>) => leave(ev) },
  };
}
