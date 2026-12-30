// Guns that people have mounted, great and small: their beds and barrels, the plates of armour around them that wear, tear and fall off (sim/combat/plates.js), what holds a patched one together, how a great
// one is loaded behind its turret, the ammunition beside the small ones, and the wreck that stays where one was destroyed.
import { VISUALS } from '../../config/index.js';
import { approach, clamp, lerp, smoothstep } from '../../core/math.js';
import { loadingOf } from '../../sim/siegeguns.js';
import { newPose, resetPose } from './pose.js';

const { sentries: SENTRY } = VISUALS, { plates: P, load: L, ammo: AMMO, hurt: HURT, wreck: W } = SENTRY;
const SIDES = [-1, 1];
const rand = ([a, b]) => a + Math.random() * (b - a);

/** How it is with a gun: the share of its own hull that is gone, 0..1. */
export const harmOf = (s) => (s.maxHp < Infinity ? 1 - s.hp / s.maxHp : 0);

/** batches (units/batches.js); tiltOf(s, dt): how far its gun is raised by now. */
export function createMounts({ cannon, mount, sentryBase, sentryHeads, townGun }, heightAt, tiltOf) {
  const pose = newPose(), hot = new WeakMap(); // plate -> {hp (as last drawn), flash}
  const falling = [], wrecks = [];

  function place(x, y, z, scale) {
    pose.x = x; pose.y = y; pose.z = z;
    pose.sx = pose.sy = pose.sz = scale;
  }

  /** Puts `pose` at [ahead, up, right] metres from (x, y, z), turned by yaw. */
  function at(x, y, z, yaw, scale, ahead, up, right = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    place(x + (ahead * c + right * s) * scale, y + up * scale, z + (right * c - ahead * s) * scale, scale);
    pose.yaw = yaw;
  }

  // ---------------------------------------------------------------- plates
  /** Where the plate at angle a stands around a gun of this kind. */
  function stand({ kind, x, y, plates, def }, a, foot) {
    const { out, tall } = P[kind], { scale } = scaleOf(kind), wide = 2 * out * Math.tan(def.plates.over / plates.length / 2) * P.lap * scale;
    place(x + Math.cos(a) * out * scale, foot, y + Math.sin(a) * out * scale, 1);
    pose.sx = tall * scale;
    pose.sy = tall * scale;
    pose.sz = wide;
    pose.yaw = -a;
    pose.pitch = P.lean;
  }

  function pushPlates(s, foot, dt) {
    s.plates.forEach((p, i) => {
      if (!(p.hp > 0)) return;
      const left = p.hp / s.plateHp, torn = left < P.torn;
      let h = hot.get(p);
      if (!h) hot.set(p, (h = { hp: left, flash: 0 }));
      if (left < h.hp - 0.004) h.flash = 1;
      h.hp = left;
      h.flash -= h.flash * approach(9, dt);
      resetPose(pose);
      stand(s, s.aim + p.a, foot);
      pose.char = (1 - left) * P.char;
      pose.flash = h.flash * P.flash;
      if (torn) {
        pose.pitch -= P.loose * (1 - left / P.torn);
        pose.roll = 0.1 * (i % 2 ? 1 : -1) * (1 - left / P.torn);
      }
      (s.patched ? mount.scrap : torn ? mount.torn : mount.plate).push(pose);
    });
  }

  /** One comes off (event gunPlate): it tips over outward, tumbles down to where it lies for a while and sinks in. */
  function shed(world, { id, a, x, y, up, patched }) {
    const s = world.sentries.find((q) => q.id === id), F = P.fall;
    if (!s) return;
    resetPose(pose);
    stand(s, a, heightAt(x, y) + up);
    const v = rand(F.out), side = (Math.random() - 0.5) * 40;
    if (falling.length >= P.most) falling.shift();
    falling.push({ pose: { ...pose, char: P.char, yaw: pose.yaw }, batch: patched ? mount.scrap : mount.torn, vx: Math.cos(a) * v - Math.sin(a) * side, vz: Math.sin(a) * v + Math.cos(a) * side, vy: rand(F.up),
      spin: -F.spin * (0.7 + Math.random() * 0.6), roll: (Math.random() - 0.5) * F.spin, lies: -1 });
  }

  function syncFalling(dt) {
    const F = P.fall;
    let n = 0;
    for (const f of falling) {
      const { pose: o } = f;
      if (f.lies < 0) {
        f.vy -= F.gravity * dt;
        o.x += f.vx * dt; o.y += f.vy * dt; o.z += f.vz * dt;
        o.pitch += f.spin * dt;
        o.roll += f.roll * dt;
        const floor = heightAt(o.x, o.z) + o.sx * 0.06;
        if (o.y < floor && f.vy < 0) { // flat on its face
          Object.assign(o, { y: floor, pitch: -Math.PI / 2, roll: 0 });
          f.lies = 0;
        }
      } else {
        f.lies += dt;
        if (f.lies > F.lies) o.y -= (o.sx * 0.3 * dt) / F.sinks;
        if (f.lies > F.lies + F.sinks) continue;
      }
      falling[n++] = f;
      f.batch.push(o);
    }
    falling.length = n;
  }

  // ---------------------------------------------------------------- guns
  const scaleOf = (kind) => ({ scale: SENTRY[kind]?.scale ?? SENTRY.scale[kind] });

  /** Behind the turret, on one side of it. */
  function pushLoading(s, side, x, y, z, yaw, scale) {
    const { jams } = L, u = loadingOf(s, side), part = ([from, to]) => {
      const k = clamp((u - from) / (to - from), 0, 1), limps = harmOf(s) > 1 - jams.below;
      return smoothstep(0, 1, limps ? clamp(k + (Math.sin(k * Math.PI * 2 * jams.times) * jams.share) / (Math.PI * 2 * jams.times), 0, 1) : k);
    };
    const { flash, char, glow } = pose, [hx, hy] = L.hatch, up = part(L.rise), rammed = part(L.ram), down = part(L.sink), open = part(L.open) - part(L.shut);
    const like = (batch, ahead, high, pitch) => {
      at(x, y, z, yaw, scale, ahead, high, side * SENTRY.apart);
      Object.assign(pose, { pitch, roll: 0, flash, char, glow });
      batch.push(pose);
    };
    like(mount.breech, hx, hy, -L.swing * open);
    const height = lerp(L.low, L.high, up) - (L.high - L.low) * down, tilt = (1 - smoothstep(L.tilts, 1, up) + smoothstep(0, 1 - L.tilts, down)) * (Math.PI / 2);
    like(mount.loader, L.rails, height, tilt);
    if (up > 0 && rammed < 1) like(mount.shell, L.rails + rammed * L.push, height, tilt);
  }

  /** A gun on a fortress wall, great or small: its barrels run back as they fire, by turns. */
  function pushCannon(s, dt) {
    const LOOK = SENTRY[s.kind], { x, y: z } = s, foot = heightAt(x, z) + s.up, great = s.kind === 'siege', every = great ? s.load ?? 0 : 1 / s.def.rate, since = every ? every - s.cd : Infinity;
    const kick = s.cd > 0 && since < LOOK.rest ? LOOK.kick * (1 - since / LOOK.rest) ** 2 : 0, char = harmOf(s) * HURT.char, yaw = -(s.aim || 0), y = foot + LOOK.axis * LOOK.scale;
    resetPose(pose);
    place(x, foot, z, LOOK.scale);
    pose.yaw = -s.front;
    pose.char = char;
    pose.glow = SENTRY.glow;
    cannon.base.push(pose);
    pose.yaw = yaw;
    pose.y = y;
    cannon.head.push(pose);
    if (s.patched) mount.patch.push(pose);
    pose.pitch = tiltOf(s, dt);
    for (const side of SIDES) {
      at(x, y, z, yaw, LOOK.scale, s.side !== side ? 0 : -kick / LOOK.scale, 0, side * SENTRY.apart);
      cannon.barrels.push(pose);
    }
    if (great) for (const side of SIDES) pushLoading(s, side, x, y, z, yaw, LOOK.scale);
  }

  function pushAmmo(s, foot) {
    const { back, scale } = AMMO[s.kind];
    resetPose(pose);
    at(s.x - Math.cos(s.front) * back, foot, s.y - Math.sin(s.front) * back, -s.front, scale, 0, 0);
    mount.ammo.push(pose);
  }

  // ---------------------------------------------------------------- wrecks
  /** What is left of a gun (event sentryEnd) stays where it stood; not on a wall that went down with it, nor on a carrier. */
  function leave({ kind, x, y, up, aim, town, cause }) {
    if (!town || cause === 'felled' || up === undefined || !(P[kind] || kind === 'light')) return;
    if (wrecks.length >= W.most) wrecks.shift();
    wrecks.push({ kind, x, z: y, foot: heightAt(x, y) + up, up, aim, turn: Math.random() < 0.5 ? -1 : 1 });
  }

  function part(w, batch, scale, high, [sinks, yaw, pitch, roll], back = 0, right = 0) {
    resetPose(pose);
    at(w.x, w.foot, w.z, -w.aim + yaw * w.turn, scale, -back, high - sinks, right);
    Object.assign(pose, { pitch, roll: roll * w.turn, char: 1, glow: 0 });
    batch.push(pose);
  }

  function syncWrecks() {
    let n = 0;
    for (const w of wrecks) {
      if (Math.abs(heightAt(w.x, w.z) + w.up - w.foot) > W.gone) continue; // the wall under it has gone down
      wrecks[n++] = w;
      const { scale } = scaleOf(w.kind), look = SENTRY[w.kind];
      if (w.kind === 'light') {
        part(w, townGun.base, SENTRY.town.scale, 0, [0, 0, 0, 0]);
        part(w, townGun.head, SENTRY.town.scale, SENTRY.town.axis, W.head);
      } else if (look?.axis) {
        part(w, cannon.base, scale, 0, [0, 0, 0, 0]);
        part(w, cannon.head, scale, look.axis, W.head);
        for (const side of SIDES) part(w, cannon.barrels, scale, look.axis, W.barrels, 0.7, side * SENTRY.apart);
      } else {
        part(w, sentryBase, scale, 0, [0, 0, 0, 0]);
        part(w, sentryHeads[w.kind], scale, 0, [0.12, 0.4, -0.2, 0.34]);
      }
    }
    wrecks.length = n;
  }

  return {
    pushCannon,
    /** What stands around a gun of the town, whatever it is itself. */
    pushAround(s, dt) {
      const foot = heightAt(s.x, s.y) + s.up;
      if (s.plates.length && P[s.kind]) pushPlates(s, foot, dt);
      if (AMMO[s.kind]) pushAmmo(s, foot);
    },
    sync(dt) {
      syncFalling(dt);
      syncWrecks();
    },
    handlers: { gunPlate: shed, sentryEnd: (world, ev) => leave(ev) },
  };
}
