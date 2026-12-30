// Wrecks left by kills.
import type { Sight } from '../sight.ts';
import type { Pose } from './pose.ts';
import type { Batch } from './batches.ts';
import { ENEMIES, VISUALS } from '../../config/index.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { flashShare, newPose } from './pose.ts';

type InFace = (type: string, pose: Pose) => boolean;
export interface Wreck {
  key?: string; batch: Batch; pose: Pose; mh: number; ground: number; drop: number; tilt: number;
  landing?: number; thrown?: ReturnType<typeof throwOf>; id?: number; stays?: boolean | number;
  breaks?: number; lifeScale?: number; collapse?: number; buckle?: number;
}
export interface Corpse {
  pose: Pose; batch: Batch; key: string; timing: typeof CORPSE & { keep?: boolean; buckle?: number };
  age: number; id?: number; stays: boolean; goes: number; life: number; x0: number; y0: number; z0: number;
  thrown: ReturnType<typeof throwOf>; vy: number; ground: number; height: number; rest: number; falls: boolean;
  hop: number; roll: number; pitch: number; roll0: number; pitch0: number; breaks: number; glow0: number;
  seed: number; active: boolean; still?: boolean;
}

export type Corpses = ReturnType<typeof createCorpses>;

const CORPSE = VISUALS.corpses, THROWN = CORPSE.thrown;
const FOR_GOOD = 1e9; // s
const STAYS = Object.freeze({ dx: 0, dz: 0, share: 0 });

/** How far a machine that died of the knock (kx, ky) is thrown: {dx, dz: units in the end; share: 0..1 of the hardest throw}. */
export function throwOf(kx: number, ky: number) {
  const distance = Math.hypot(kx, ky);
  if (!(distance > THROWN.from)) return STAYS;
  const share = Math.min(1, distance / THROWN.max), way = (share * THROWN.max) / THROWN.slow / distance;
  return { dx: kx * way, dz: ky * way, share };
}

/** Share 0..1 of the fall at share u of its time; a giant first buckles onto its knees (to `buckle` of the way), hangs there, then goes down. */
const goingDown = (progress: number, buckle = 0) => (buckle ? buckle * smoothstep(0, 0.35, progress) + (1 - buckle) * smoothstep(0.5, 1, progress) ** 1.6 : smoothstep(0, 1, progress));

/**
 * Pooled wrecks; onDown(wreck) as a giant's hits the ground, onCrumble(wreck) as one begins to fall to ash (ENEMIES[type].lies), after which it is gone for good: killed units fold up, drop, burn out, smoulder and sink; big ones split apart. Once the battle is over
 * (sync's `over`) those that lie there stay, and those that have sunk meanwhile lie there again as soon as nobody looks.
 */
export function createCorpses(max: number, life: number, onDown: (corpse: Corpse) => void, onCrumble: (corpse: Corpse) => void) {
  const pool: Corpse[] = [], kept = Math.round(max * CORPSE.kept), sunk: Corpse[] = []; // sunk: wrecks that are gone, for when the battle is over
  let next = 0;

  /** Its place in the field is kept. */
  function remember(corpse: Corpse) {
    if (corpse.goes || corpse.age < corpse.timing.charTime) return;
    const last = { ...corpse, pose: { ...corpse.pose, y: corpse.rest, glow: 0, char: 1, brk: corpse.breaks, flash: 0 } };
    if (sunk.length < kept) sunk.push(last);
    else sunk[Math.floor(Math.random() * kept)] = last;
  }

  /** Brings a few of the sunk ones back where nobody looks. sees(x, y, z, r): is that in view. */
  function dig(sees: Sight['sees']) {
    for (let index = 0; index < CORPSE.dug && sunk.length && pool.length < max + kept; index++) {
      const corpse = sunk.at(-1)!;
      if (sees(corpse.pose.x, corpse.pose.y, corpse.pose.z, corpse.height * 2)) { sunk.unshift(sunk.pop()!); continue; }
      sunk.pop();
      pool.push(Object.assign(corpse, { active: true, still: true }));
    }
  }
  /** Slot to recycle in a full pool: the oldest, passing over a giant that is still going down. */
  function oldest() {
    let slot = next;
    for (let index = 0; index < max && pool[slot].active && (pool[slot].timing.keep || pool[slot].goes || pool[slot].stays); index++) slot = (slot + 1) % max;
    next = (slot + 1) % max;
    return slot;
  }
  return {
    /**
     * Starts a wreck from a unit's last pose. o: {batch, pose, mh, ground (under it), drop, tilt, breaks, lifeScale, thrown (throwOf), landing (the
     * ground where it is thrown to)} and its own timings (VISUALS.corpses).
     */
    add({ thrown = STAYS, landing, ...wreck }: Wreck) {
      let color;
      if (pool.length < max) pool.push((color = { pose: newPose() } as Corpse));
      else {
        color = pool[oldest()];
        if (color.active) remember(color);
        color.still = false;
      }
      Object.assign(color.pose, wreck.pose);
      color.batch = wreck.batch;
      color.key = wreck.key!;
      color.timing = wreck.collapse ? { ...CORPSE, ...wreck } : CORPSE;
      color.age = 0;
      const { stands, goes } = ENEMIES[wreck.key!]?.lies as { stands: number; goes: number } ?? {};
      color.id = wreck.id;
      color.stays = !!wreck.stays; // until it is told to go
      color.goes = color.stays ? 0 : goes ?? 0;
      color.life = color.stays ? FOR_GOOD : color.goes ? stands + goes : life * (wreck.lifeScale ?? 1);
      color.x0 = wreck.pose.x;
      color.y0 = wreck.pose.y;
      color.z0 = wreck.pose.z;
      color.thrown = thrown;
      color.vy = 0;
      color.ground = landing ?? wreck.ground;
      color.height = wreck.pose.sy * wreck.mh;
      color.rest = color.ground - wreck.drop * color.height;
      color.falls = color.y0 > wreck.ground + (1 - wreck.drop) * color.height; // a flier
      color.hop = color.falls ? 0 : thrown.share * THROWN.max * THROWN.hop;
      color.roll = (Math.random() * 2 - 1) * wreck.tilt * (1 + THROWN.roll * thrown.share);
      color.pitch = (Math.random() - 0.5) * wreck.tilt * 0.5;
      color.roll0 = wreck.pose.roll;
      color.pitch0 = wreck.pose.pitch;
      color.breaks = wreck.breaks || 0;
      color.glow0 = wreck.pose.glow;
      color.seed = Math.random() * 100;
      color.active = true;
    },
    /** The wreck of unit `id`, which has stayed (sim/wrecks.ts), falls to ash within `t` s from now on. */
    go(id: number, time: number) {
      const remains = pool.find((corpse) => corpse.active && corpse.stays && corpse.id === id);
      if (remains) Object.assign(remains, { stays: false, goes: time, life: remains.age + time });
    },
    /** Advances and draws every wreck into its batch. over: the battle is; sees: as dig's; inFace(key, pose): is it right at the eye, where it is not drawn. */
    sync(dt: number, time: number, over: boolean, sees: Sight['sees'], inFace: InFace) {
      if (over && dt > 0) dig(sees);
      for (const corpse of pool) {
        if (!corpse.active) continue;
        if (corpse.still) { if (!inFace(corpse.key, corpse.pose)) corpse.batch.push(corpse.pose); continue; }
        const before = corpse.age;
        corpse.age += dt;
        if (over && !corpse.goes && corpse.age > corpse.life - corpse.timing.sink) corpse.age = Math.max(before, corpse.life - corpse.timing.sink); // it lies there for good
        if (corpse.age >= corpse.life) { corpse.active = false; remember(corpse); continue; }
        const timingLook = corpse.timing, dust = corpse.goes ? clamp((corpse.age - corpse.life) / corpse.goes + 1, 0, 1) : 0; // how much of it has fallen to ash
        if (dust > 0 && before <= corpse.life - corpse.goes) onCrumble(corpse);
        if (timingLook.buckle && before < timingLook.collapse && corpse.age >= timingLook.collapse) onDown(corpse);
        const pose = corpse.pose, gain = goingDown(corpse.age / timingLook.collapse, timingLook.buckle);
        const { dx, dz, share: thrown } = corpse.thrown, way = thrown && 1 - Math.exp(-THROWN.slow * corpse.age);
        pose.x = corpse.x0 + dx * way;
        pose.z = corpse.z0 + dz * way;
        if (corpse.falls && corpse.y0 > corpse.rest + corpse.height) { // still falling
          corpse.vy += CORPSE.fall.gravity * dt;
          corpse.y0 = Math.max(corpse.rest, corpse.y0 - corpse.vy * dt);
          pose.y = corpse.y0;
          pose.pitch += dt * CORPSE.fall.spin;
          pose.fold = CORPSE.fall.fold;
        } else {
          const progress = Math.min(1, corpse.age / timingLook.collapse);
          pose.y = lerp(corpse.y0, corpse.rest, gain) + corpse.hop * 4 * progress * (1 - progress) - (corpse.goes ? 0 : corpse.height * smoothstep(corpse.life - timingLook.sink, corpse.life, corpse.age));
          pose.fold = gain * timingLook.foldTo;
          pose.roll = lerp(corpse.roll0, corpse.roll, gain);
          pose.pitch = lerp(corpse.pitch0, corpse.pitch, gain);
        }
        pose.brk = corpse.breaks * smoothstep(0, timingLook.breakTime, corpse.age);
        pose.atk = CORPSE.droop * gain;
        pose.open = Math.max(pose.open, gain);
        pose.amp = 0;
        pose.stun = 0;
        pose.flash = corpse.age < CORPSE.flash ? flashShare(corpse.height / 2) : 0;
        pose.char = smoothstep(0, timingLook.charTime, corpse.age) + dust;
        const out = clamp(1 - corpse.age / timingLook.glowOut, 0, 1);
        pose.glow = corpse.glow0 * out * (Math.sin(time * CORPSE.flicker.rate + corpse.seed) > 0.3 - out ? 1 : CORPSE.flicker.low);
        if (!inFace(corpse.key, pose)) corpse.batch.push(pose);
      }
    },
  };
}
