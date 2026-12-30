// Wrecks left by kills.
import { ENEMIES, VISUALS } from '../../config/index.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { flashShare, newPose } from './pose.js';

const CORPSE = VISUALS.corpses, THROWN = CORPSE.thrown;
const FOR_GOOD = 1e9; // s
const STAYS = Object.freeze({ dx: 0, dz: 0, share: 0 });

/** How far a machine that died of the knock (kx, ky) is thrown: {dx, dz: units in the end; share: 0..1 of the hardest throw}. */
export function throwOf(kx, ky) {
  const v = Math.hypot(kx, ky);
  if (!(v > THROWN.from)) return STAYS;
  const share = Math.min(1, v / THROWN.max), way = (share * THROWN.max) / THROWN.slow / v;
  return { dx: kx * way, dz: ky * way, share };
}

/** Share 0..1 of the fall at share u of its time; a giant first buckles onto its knees (to `buckle` of the way), hangs there, then goes down. */
const goingDown = (u, buckle = 0) => (buckle ? buckle * smoothstep(0, 0.35, u) + (1 - buckle) * smoothstep(0.5, 1, u) ** 1.6 : smoothstep(0, 1, u));

/**
 * Pooled wrecks; onDown(wreck) as a giant's hits the ground, onCrumble(wreck) as one begins to fall to ash (ENEMIES[type].lies), after which it is gone for good: killed units fold up, drop, burn out, smoulder and sink; big ones split apart. Once the battle is over
 * (sync's `over`) those that lie there stay, and those that have sunk meanwhile lie there again as soon as nobody looks.
 */
export function createCorpses(max, life, onDown, onCrumble) {
  const pool = [], kept = Math.round(max * CORPSE.kept), sunk = []; // sunk: wrecks that are gone, for when the battle is over
  let next = 0;

  /** Its place in the field is kept. */
  function remember(c) {
    if (c.goes || c.age < c.timing.charTime) return;
    const last = { ...c, pose: { ...c.pose, y: c.rest, glow: 0, char: 1, brk: c.breaks, flash: 0 } };
    if (sunk.length < kept) sunk.push(last);
    else sunk[Math.floor(Math.random() * kept)] = last;
  }

  /** Brings a few of the sunk ones back where nobody looks. sees(x, y, z, r): is that in view. */
  function dig(sees) {
    for (let i = 0; i < CORPSE.dug && sunk.length && pool.length < max + kept; i++) {
      const c = sunk.at(-1);
      if (sees(c.pose.x, c.pose.y, c.pose.z, c.height * 2)) { sunk.unshift(sunk.pop()); continue; }
      sunk.pop();
      pool.push(Object.assign(c, { active: true, still: true }));
    }
  }
  /** Slot to recycle in a full pool: the oldest, passing over a giant that is still going down. */
  function oldest() {
    let slot = next;
    for (let i = 0; i < max && pool[slot].active && (pool[slot].timing.keep || pool[slot].goes || pool[slot].stays); i++) slot = (slot + 1) % max;
    next = (slot + 1) % max;
    return slot;
  }
  return {
    /**
     * Starts a wreck from a unit's last pose. o: {batch, pose, mh, ground (under it), drop, tilt, breaks, lifeScale, thrown (throwOf), landing (the
     * ground where it is thrown to)} and its own timings (VISUALS.corpses).
     */
    add({ thrown = STAYS, landing, ...o }) {
      let c;
      if (pool.length < max) pool.push((c = { pose: newPose() }));
      else {
        c = pool[oldest()];
        if (c.active) remember(c);
        c.still = false;
      }
      Object.assign(c.pose, o.pose);
      c.batch = o.batch;
      c.key = o.key;
      c.timing = o.collapse ? { ...CORPSE, ...o } : CORPSE;
      c.age = 0;
      const { stands, goes } = ENEMIES[o.key]?.lies ?? {};
      c.id = o.id;
      c.stays = !!o.stays; // until it is told to go
      c.goes = c.stays ? 0 : goes ?? 0;
      c.life = c.stays ? FOR_GOOD : c.goes ? stands + goes : life * (o.lifeScale ?? 1);
      c.x0 = o.pose.x;
      c.y0 = o.pose.y;
      c.z0 = o.pose.z;
      c.thrown = thrown;
      c.vy = 0;
      c.ground = landing ?? o.ground;
      c.height = o.pose.sy * o.mh;
      c.rest = c.ground - o.drop * c.height;
      c.falls = c.y0 > o.ground + (1 - o.drop) * c.height; // a flier
      c.hop = c.falls ? 0 : thrown.share * THROWN.max * THROWN.hop;
      c.roll = (Math.random() * 2 - 1) * o.tilt * (1 + THROWN.roll * thrown.share);
      c.pitch = (Math.random() - 0.5) * o.tilt * 0.5;
      c.roll0 = o.pose.roll;
      c.pitch0 = o.pose.pitch;
      c.breaks = o.breaks || 0;
      c.glow0 = o.pose.glow;
      c.seed = Math.random() * 100;
      c.active = true;
    },
    /** The wreck of unit `id`, which has stayed (sim/wrecks.js), falls to ash within `t` s from now on. */
    go(id, t) {
      const c = pool.find((o) => o.active && o.stays && o.id === id);
      if (c) Object.assign(c, { stays: false, goes: t, life: c.age + t });
    },
    /** Advances and draws every wreck into its batch. over: the battle is; sees: as dig's; inFace(key, pose): is it right at the eye, where it is not drawn. */
    sync(dt, time, over, sees, inFace) {
      if (over && dt > 0) dig(sees);
      for (const c of pool) {
        if (!c.active) continue;
        if (c.still) { if (!inFace(c.key, c.pose)) c.batch.push(c.pose); continue; }
        const before = c.age;
        c.age += dt;
        if (over && !c.goes && c.age > c.life - c.timing.sink) c.age = Math.max(before, c.life - c.timing.sink); // it lies there for good
        if (c.age >= c.life) { c.active = false; remember(c); continue; }
        const T = c.timing, dust = c.goes ? clamp((c.age - c.life) / c.goes + 1, 0, 1) : 0; // how much of it has fallen to ash
        if (dust > 0 && before <= c.life - c.goes) onCrumble(c);
        if (T.buckle && before < T.collapse && c.age >= T.collapse) onDown(c);
        const o = c.pose, k = goingDown(c.age / T.collapse, T.buckle);
        const { dx, dz, share } = c.thrown, way = share && 1 - Math.exp(-THROWN.slow * c.age);
        o.x = c.x0 + dx * way;
        o.z = c.z0 + dz * way;
        if (c.falls && c.y0 > c.rest + c.height) { // still falling
          c.vy += CORPSE.fall.gravity * dt;
          c.y0 = Math.max(c.rest, c.y0 - c.vy * dt);
          o.y = c.y0;
          o.pitch += dt * CORPSE.fall.spin;
          o.fold = CORPSE.fall.fold;
        } else {
          const u = Math.min(1, c.age / T.collapse);
          o.y = lerp(c.y0, c.rest, k) + c.hop * 4 * u * (1 - u) - (c.goes ? 0 : c.height * smoothstep(c.life - T.sink, c.life, c.age));
          o.fold = k * T.foldTo;
          o.roll = lerp(c.roll0, c.roll, k);
          o.pitch = lerp(c.pitch0, c.pitch, k);
        }
        o.brk = c.breaks * smoothstep(0, T.breakTime, c.age);
        o.atk = CORPSE.droop * k;
        o.open = Math.max(o.open, k);
        o.amp = 0;
        o.stun = 0;
        o.flash = c.age < CORPSE.flash ? flashShare(c.height / 2) : 0;
        o.char = smoothstep(0, T.charTime, c.age) + dust;
        const out = clamp(1 - c.age / T.glowOut, 0, 1);
        o.glow = c.glow0 * out * (Math.sin(time * CORPSE.flicker.rate + c.seed) > 0.3 - out ? 1 : CORPSE.flicker.low);
        if (!inFace(c.key, o)) c.batch.push(o);
      }
    },
  };
}
