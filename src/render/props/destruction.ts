import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { Point } from '../../core/math.ts';
import type { GameEvent } from '../../sim/types.ts';
import type { GameMap } from '../../sim/terrain.ts';
import type { LightCandidate, Emitter } from './lights.ts';
import type { Shading } from './shader.ts';
import type { Slots } from './slots.ts';
import type { PropRecord } from './place.ts';
import type { RubbleEntry, CollapseInfo } from './rubble.ts';
// Destruction: collapses and hits from world events or hp polling, rubble piles that rise as their object goes down, and
// smoke and fire for damaged objects and fresh ruins.
import { FAIRNESS, PROPS } from '../../config/index.ts';
import { clamp, dist2 } from '../../core/math.ts';
import { breachAt } from '../../sim/terrain.ts';
import { ventAngle } from '../ventangle.ts';
import { MODE } from './patterns.ts';
import { eachSlot, shed, showScars, wound } from './wallscars.ts';
import { buildRubblePool } from './rubblepool.ts';

const sceneCollapse = PROPS.collapse, damage = PROPS.damage, sceneSmolder = sceneCollapse.smolder;
const TOPPLE = new Set(sceneCollapse.topple.kinds), BURST = new Set(sceneCollapse.burst.kinds), LYING = new Set(sceneCollapse.topple.lying), NO_SMOLDER = new Set(sceneSmolder.never), WALLS = new Set(['rampart', 'gatehouse', 'barbette']);
const FOREVER = 1e6, NEVER = 1e9;

/** Seconds a collapse takes for an object of height H. */
const scaledDur = ({ dur, refHeight, durScale }: { dur: number; refHeight: number; durScale: readonly number[] }, height: number) => dur * clamp(Math.sqrt(height / refHeight), durScale[0], durScale[1]);

/** A fire's light at (x, y, z) for the light pool. */
const fireLight = (
  posX: number, posY: number, posZ: number, { intensity, distance }: { intensity: number; distance: number }
) => ({ x: posX, y: posY, z: posZ, color: PROPS.wreck.fireLight, intensity, distance, flicker: true });

/**
 * Destruction for one map; `records` is what place.ts returns. Handles 'collapse', 'obstacleHit' and 'plateFalls'
 * events, polls hp for damage without an event, raises rubble, and keeps the smoke/fire emitters and lights of the frame.
 */
export function* buildDestruction(
  ctx: RenderContext, map: GameMap, shading: Shading, slots: Slots, records: PropRecord[], group: Three.Group,
  chunkOf: (posX: number, posY: number) => string
) {
  const byId = new Map(records.filter((record) => record.o.id !== undefined).map((record) => [record.o.id, record]));
  const rubble = yield* buildRubblePool(ctx, shading, group, chunkOf);
  const recent: CollapseInfo[] = []; // collapses waiting for their rubble entry {x, y, rec, start, dir, len}
  const smolder: (ReturnType<typeof smolderOf> & { light?: LightCandidate })[] = [];
  let known = 0, polled = 0, time = 0;
  const emitters: Emitter[] = [], lights: LightCandidate[] = [], damaged: PropRecord[] = [];

  /** Collapse one record now (idempotent). */
  function collapse(rec: PropRecord, topple?: { dir: number; len?: number } | null) {
    if (rec.down) return;
    rec.down = true;
    rec.dmg = 1;
    slots.hit(rec.slot, time, PROPS.flash.structure);
    const kind = rec.o.kind, height = rec.H;
    let dir = topple?.dir ?? rec.o.topple?.dir, delay;
    if (dir === undefined) dir = ((rec.o.id ?? 0) * 0.6180339887 % 1) * Math.PI * 2;
    if (TOPPLE.has(kind)) {
      const dur = scaledDur(sceneCollapse.topple, height);
      slots.collapse(rec.slot, MODE.topple, time, dir, dur, 0, LYING.has(kind) ? FOREVER : sceneCollapse.topple.linger);
      delay = dur * sceneCollapse.appear.toppleDelay;
    } else if (BURST.has(kind) && !rec.o.swept) { // swept: nothing of it may stay where it stood
      slots.setDamage(rec.slot, 1);
      slots.collapse(rec.slot, MODE.burst, time, dir, sceneCollapse.burst.dur, sceneCollapse.burst.roll * (0.6 + 0.8 * ((rec.slot * 0.37) % 1)));
      delay = sceneCollapse.burst.dur * sceneCollapse.appear.burstDelay;
    } else if (rec.o.blast?.stands && !rec.o.swept) {
      const wait = Math.max(FAIRNESS.minTelegraph, rec.o.blast.delay);
      slots.collapse(rec.slot, MODE.crumble, time + wait, ventAngle(rec.o.id), sceneCollapse.cook.dur, sceneCollapse.crumble.tilt, wait);
      delay = wait + sceneCollapse.cook.dur * sceneCollapse.appear.crumbleDelay;
    } else {
      const small = height < sceneCollapse.crumble.smallBelow;
      const dur = small ? sceneCollapse.crumble.smallDur : scaledDur(sceneCollapse.crumble, height);
      eachSlot(rec, (slot) => slots.collapse(slot, MODE.crumble, time, dir, dur, sceneCollapse.crumble.tilt * (0.5 + ((rec.slot * 0.61) % 1))));
      delay = dur * sceneCollapse.appear.crumbleDelay;
    }
    recent.push({ x: rec.o.x, y: rec.o.y, rec, start: time + delay, dir, len: topple?.len ?? rec.o.topple?.len ?? height });
  }

  /** Damage share from hp (bullets and blasts), with a hit flash as strong as the share that went at once; damaged objects are watched for plumes. */
  function syncHp(rec: PropRecord) {
    const obstacle = rec.o;
    if (!rec.watched) { rec.watched = true; damaged.push(rec); }
    if (!(obstacle.maxHp < Infinity) || !(obstacle.maxHp > 0)) return;
    const localDamage = clamp(1 - obstacle.hp / obstacle.maxHp, 0, 1);
    if (rec.thirds) showScars(rec, slots, time);
    if (localDamage > rec.dmg + 1e-4) {
      slots.hit(rec.slot, time, Math.min(1, (localDamage - rec.dmg) / PROPS.flash.full));
      rec.dmg = localDamage;
      slots.setDamage(rec.slot, localDamage);
    }
  }

  /** Look at a share of the obstacles each frame, all of them once per C.poll seconds. */
  function pollHp(dt: number) {
    for (let count = Math.min(records.length, Math.ceil((records.length * dt) / sceneCollapse.poll)); count > 0; count--) {
      const rec = records[polled = (polled + 1) % records.length], obstacle = rec.o;
      if (rec.down || !(obstacle.maxHp < Infinity)) continue;
      if (obstacle.dead) collapse(rec, obstacle.topple);
      else if (obstacle.hp < obstacle.maxHp) syncHp(rec);
    }
  }

  /** Plume source of a fresh pile. */
  function smolderOf(inputRubble: RubbleEntry & Point, base: number, { start, rec }: CollapseInfo) {
    return { x: inputRubble.x, y: base, z: inputRubble.y, h: Math.max(10, (inputRubble.height ?? 20) * sceneSmolder.height),
      spread: Math.min(sceneSmolder.maxSpread, (inputRubble.r ?? Math.max(inputRubble.hw ?? 20, inputRubble.hh ?? 20)) * sceneSmolder.spread),
      until: start + sceneSmolder.smoke, fireUntil: start + sceneSmolder.fire * (rec.o.explosive ? 1 : sceneSmolder.plainFire), smoke: 0, fire: 0 };
  }

  /** Take rubble entries appended since the last frame (and the ones present at build). */
  function takeRubble() {
    const list = map.rubble || [];
    for (; known < list.length; known++) {
      const entry = list[known];
      const ri = recent.findIndex((recentHit) => Math.abs(recentHit.x - entry.x) < 1 && Math.abs(recentHit.y - entry.y) < 1);
      const info = ri >= 0 ? recent.splice(ri, 1)[0] : null;
      if (entry.swept) continue;
      const base = ctx.heightAt(entry.x, entry.y);
      const slot = slots.alloc(entry.x, base, entry.y, Math.max(4, entry.height ?? 20));
      if (info) {
        slots.collapse(slot, MODE.appear, info.start, 0, sceneCollapse.appear.dur, 0);
        if (!NO_SMOLDER.has(entry.kind)) smolder.push(smolderOf(entry, base, info));
      }
      rubble.add(entry, slot, base, info, info?.start ?? time, WALLS.has(entry.style!) ? breachAt(map.breaches, entry.x, entry.y) : null);
    }
  }

  /** This frame's plumes and fire lights near the camera. */
  function feedEmitters(cam: Three.Vector3) {
    emitters.length = 0;
    lights.length = 0;
    const r2 = damage.range * damage.range;
    for (let index = damaged.length - 1; index >= 0; index--) {
      if (damaged[index].down) damaged.splice(index, 1);
    }
    for (const rec of damaged) {
      if (rec.dmg < damage.smokeAbove || dist2(rec.cx, rec.cz, cam.x, cam.z) > r2) continue;
      const emitter = rec.em ??= { x: rec.cx, y: rec.base, z: rec.cz, h: rec.H * damage.plume.height,
        spread: Math.min(damage.plume.maxSpread, rec.R * damage.plume.spread), smoke: 0, fire: 0 };
      if (rec.thirds) Object.assign(emitter, wound(rec));
      emitter.smoke = clamp((rec.dmg - damage.smokeAbove) / (1 - damage.smokeAbove) + damage.plume.base, 0, 1);
      emitter.fire = rec.dmg > damage.fireAbove ? 1 : 0;
      emitters.push(emitter);
      if (emitter.fire) lights.push(rec.fireLight ??= fireLight(rec.cx, rec.base + rec.H * damage.light.height, rec.cz, damage.light));
    }
    for (let index = smolder.length - 1; index >= 0; index--) {
      const ember = smolder[index];
      if (time > ember.until) { smolder.splice(index, 1); continue; }
      if (time < ember.until - sceneSmolder.smoke || dist2(ember.x, ember.z, cam.x, cam.z) > r2) continue;
      ember.smoke = sceneSmolder.rate[1] + (sceneSmolder.rate[0] - sceneSmolder.rate[1]) * ((ember.until - time) / sceneSmolder.smoke);
      ember.fire = time < ember.fireUntil ? sceneSmolder.fireRate : 0;
      emitters.push(ember);
      if (ember.fire) lights.push(ember.light ??= fireLight(ember.x, ember.y + sceneSmolder.light.height, ember.z, sceneSmolder.light));
    }
  }

  for (const obstacle of map.stowed ?? []) slots.collapse(byId.get(obstacle.id)!.slot, MODE.appear, NEVER, 0, sceneCollapse.raise.dur, 0);
  takeRubble();
  yield* rubble.buildQueued();
  return {
    emitters, lights,
    /** World events (forwarded by the renderer when it does). */
    handleEvent(ev: GameEvent) {
      if (ev.type === 'campUp') ev.ids.forEach((id, index) => slots.collapse(
        byId.get(id)!.slot, MODE.appear, time + index * sceneCollapse.raise.apart, 0,
        ev.dur ?? sceneCollapse.raise.dur, 0
      ));
      if (ev.type !== 'collapse' && ev.type !== 'obstacleHit' && ev.type !== 'plateFalls') return;
      const rec = byId.get(ev.id);
      if (!rec) return;
      if (ev.type === 'collapse') collapse(rec, ev.topple);
      else if (ev.type === 'obstacleHit') syncHp(rec);
      else if (ev.type === 'plateFalls') shed(rec, slots, ev, time);
    },
    /** Poll hp, take new rubble, feed plumes. */
    update(inputTime: number, dt: number, cam: Three.Vector3) {
      time = inputTime;
      pollHp(dt);
      takeRubble();
      rubble.update(time);
      for (let index = recent.length - 1; index >= 0; index--) if (time - recent[index].start > sceneCollapse.forget) recent.splice(index, 1);
      feedEmitters(cam);
    },
  };
}
