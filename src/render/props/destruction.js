// Destruction: collapses and hits from world events or hp polling, rubble piles that rise as their object goes down, and
// smoke and fire for damaged objects and fresh ruins.
import { FAIRNESS, PROPS } from '../../config/index.js';
import { clamp, dist2 } from '../../core/math.js';
import { breachAt } from '../../sim/terrain.js';
import { ventAngle } from '../ventangle.js';
import { MODE } from './patterns.js';
import { eachSlot, shed, showScars, wound } from './wallscars.js';
import { buildRubblePool } from './rubblepool.js';

const C = PROPS.collapse, D = PROPS.damage, S = C.smolder;
const TOPPLE = new Set(C.topple.kinds), BURST = new Set(C.burst.kinds), LYING = new Set(C.topple.lying), NO_SMOLDER = new Set(S.never), WALLS = new Set(['rampart', 'gatehouse', 'barbette']);
const FOREVER = 1e6, NEVER = 1e9;

/** Seconds a collapse takes for an object of height H. */
const scaledDur = ({ dur, refHeight, durScale }, H) => dur * clamp(Math.sqrt(H / refHeight), durScale[0], durScale[1]);

/** A fire's light at (x, y, z) for the light pool. */
const fireLight = (x, y, z, { intensity, distance }) => ({ x, y, z, color: PROPS.wreck.fireLight, intensity, distance, flicker: true });

/**
 * Destruction for one map; `records` is what place.js returns. Handles 'collapse', 'obstacleHit' and 'plateFalls'
 * events, polls hp for damage without an event, raises rubble, and keeps the smoke/fire emitters and lights of the frame.
 */
export function* buildDestruction(ctx, map, shading, slots, records, group, chunkOf) {
  const byId = new Map(records.filter((r) => r.o.id !== undefined).map((r) => [r.o.id, r]));
  const rubble = yield* buildRubblePool(ctx, shading, group, chunkOf);
  const recent = []; // collapses waiting for their rubble entry {x, y, rec, start, dir, len}
  const smolder = [];
  let known = 0, polled = 0, time = 0;
  const emitters = [], lights = [], damaged = [];

  /** Collapse one record now (idempotent). */
  function collapse(rec, topple) {
    if (rec.down) return;
    rec.down = true;
    rec.dmg = 1;
    slots.hit(rec.slot, time, PROPS.flash.structure);
    const k = rec.o.kind, H = rec.H;
    let dir = topple?.dir ?? rec.o.topple?.dir, delay;
    if (dir === undefined) dir = ((rec.o.id ?? 0) * 0.6180339887 % 1) * Math.PI * 2;
    if (TOPPLE.has(k)) {
      const dur = scaledDur(C.topple, H);
      slots.collapse(rec.slot, MODE.topple, time, dir, dur, 0, LYING.has(k) ? FOREVER : C.topple.linger);
      delay = dur * C.appear.toppleDelay;
    } else if (BURST.has(k) && !rec.o.swept) { // swept: nothing of it may stay where it stood
      slots.setDamage(rec.slot, 1);
      slots.collapse(rec.slot, MODE.burst, time, dir, C.burst.dur, C.burst.roll * (0.6 + 0.8 * ((rec.slot * 0.37) % 1)));
      delay = C.burst.dur * C.appear.burstDelay;
    } else if (rec.o.blast?.stands && !rec.o.swept) {
      const wait = Math.max(FAIRNESS.minTelegraph, rec.o.blast.delay);
      slots.collapse(rec.slot, MODE.crumble, time + wait, ventAngle(rec.o.id), C.cook.dur, C.crumble.tilt, wait);
      delay = wait + C.cook.dur * C.appear.crumbleDelay;
    } else {
      const small = H < C.crumble.smallBelow;
      const dur = small ? C.crumble.smallDur : scaledDur(C.crumble, H);
      eachSlot(rec, (slot) => slots.collapse(slot, MODE.crumble, time, dir, dur, C.crumble.tilt * (0.5 + ((rec.slot * 0.61) % 1))));
      delay = dur * C.appear.crumbleDelay;
    }
    recent.push({ x: rec.o.x, y: rec.o.y, rec, start: time + delay, dir, len: topple?.len ?? rec.o.topple?.len ?? H });
  }

  /** Damage share from hp (bullets and blasts), with a hit flash as strong as the share that went at once; damaged objects are watched for plumes. */
  function syncHp(rec) {
    const o = rec.o;
    if (!rec.watched) { rec.watched = true; damaged.push(rec); }
    if (!(o.maxHp < Infinity) || !(o.maxHp > 0)) return;
    const d = clamp(1 - o.hp / o.maxHp, 0, 1);
    if (rec.thirds) showScars(rec, slots, time);
    if (d > rec.dmg + 1e-4) {
      slots.hit(rec.slot, time, Math.min(1, (d - rec.dmg) / PROPS.flash.full));
      rec.dmg = d;
      slots.setDamage(rec.slot, d);
    }
  }

  /** Look at a share of the obstacles each frame, all of them once per C.poll seconds. */
  function pollHp(dt) {
    for (let n = Math.min(records.length, Math.ceil((records.length * dt) / C.poll)); n > 0; n--) {
      const rec = records[polled = (polled + 1) % records.length], o = rec.o;
      if (rec.down || !(o.maxHp < Infinity)) continue;
      if (o.dead) collapse(rec, o.topple);
      else if (o.hp < o.maxHp) syncHp(rec);
    }
  }

  /** Plume source of a fresh pile. */
  function smolderOf(e, base, { start, rec }) {
    return { x: e.x, y: base, z: e.y, h: Math.max(10, (e.height ?? 20) * S.height),
      spread: Math.min(S.maxSpread, (e.r ?? Math.max(e.hw ?? 20, e.hh ?? 20)) * S.spread),
      until: start + S.smoke, fireUntil: start + S.fire * (rec.o.explosive ? 1 : S.plainFire), smoke: 0, fire: 0 };
  }

  /** Take rubble entries appended since the last frame (and the ones present at build). */
  function takeRubble() {
    const list = map.rubble || [];
    for (; known < list.length; known++) {
      const e = list[known];
      const ri = recent.findIndex((c) => Math.abs(c.x - e.x) < 1 && Math.abs(c.y - e.y) < 1);
      const info = ri >= 0 ? recent.splice(ri, 1)[0] : null;
      if (e.swept) continue;
      const base = ctx.heightAt(e.x, e.y);
      const slot = slots.alloc(e.x, base, e.y, Math.max(4, e.height ?? 20));
      if (info) {
        slots.collapse(slot, MODE.appear, info.start, 0, C.appear.dur, 0);
        if (!NO_SMOLDER.has(e.kind)) smolder.push(smolderOf(e, base, info));
      }
      rubble.add(e, slot, base, info, info?.start ?? time, WALLS.has(e.style) ? breachAt(map.breaches, e.x, e.y) : null);
    }
  }

  /** This frame's plumes and fire lights near the camera. */
  function feedEmitters(cam) {
    emitters.length = 0;
    lights.length = 0;
    const r2 = D.range * D.range;
    for (let i = damaged.length - 1; i >= 0; i--) {
      if (damaged[i].down) damaged.splice(i, 1);
    }
    for (const rec of damaged) {
      if (rec.dmg < D.smokeAbove || dist2(rec.cx, rec.cz, cam.x, cam.z) > r2) continue;
      const e = rec.em ??= { x: rec.cx, y: rec.base, z: rec.cz, h: rec.H * D.plume.height,
        spread: Math.min(D.plume.maxSpread, rec.R * D.plume.spread), smoke: 0, fire: 0 };
      if (rec.thirds) Object.assign(e, wound(rec));
      e.smoke = clamp((rec.dmg - D.smokeAbove) / (1 - D.smokeAbove) + D.plume.base, 0, 1);
      e.fire = rec.dmg > D.fireAbove ? 1 : 0;
      emitters.push(e);
      if (e.fire) lights.push(rec.fireLight ??= fireLight(rec.cx, rec.base + rec.H * D.light.height, rec.cz, D.light));
    }
    for (let i = smolder.length - 1; i >= 0; i--) {
      const s = smolder[i];
      if (time > s.until) { smolder.splice(i, 1); continue; }
      if (time < s.until - S.smoke || dist2(s.x, s.z, cam.x, cam.z) > r2) continue;
      s.smoke = S.rate[1] + (S.rate[0] - S.rate[1]) * ((s.until - time) / S.smoke);
      s.fire = time < s.fireUntil ? S.fireRate : 0;
      emitters.push(s);
      if (s.fire) lights.push(s.light ??= fireLight(s.x, s.y + S.light.height, s.z, S.light));
    }
  }

  for (const o of map.stowed ?? []) slots.collapse(byId.get(o.id).slot, MODE.appear, NEVER, 0, C.raise.dur, 0);
  takeRubble();
  yield* rubble.buildQueued();
  return {
    emitters, lights,
    /** World events (forwarded by the renderer when it does). */
    handleEvent(ev) {
      if (ev.type === 'campUp') ev.ids.forEach((id, i) => slots.collapse(byId.get(id).slot, MODE.appear, time + i * C.raise.apart, 0, ev.dur ?? C.raise.dur, 0));
      const rec = byId.get(ev.id);
      if (!rec) return;
      if (ev.type === 'collapse') collapse(rec, ev.topple);
      else if (ev.type === 'obstacleHit') syncHp(rec);
      else if (ev.type === 'plateFalls') shed(rec, slots, ev, time);
    },
    /** Poll hp, take new rubble, feed plumes. */
    update(t, dt, cam) {
      time = t;
      pollHp(dt);
      takeRubble();
      rubble.update(time);
      for (let i = recent.length - 1; i >= 0; i--) if (time - recent[i].start > C.forget) recent.splice(i, 1);
      feedEmitters(cam);
    },
  };
}
