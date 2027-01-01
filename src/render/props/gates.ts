import type { Structure } from '../../sim/director.ts';
import type { World, Enemy } from '../../sim/types.ts';
import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { GameMap, Obstacle } from '../../sim/terrain.ts';
import type { Builder } from './builder.ts';
import type { LightCandidate, Emitter } from './lights.ts';
import type { Slots } from './slots.ts';
import type { ModelEnv } from './model.ts';
import type { RunTime } from './doorclock.ts';
// The gates that are fought over: the flood doors of the player's side (doors.ts), and those of the swarm's walls, two claws (swarmgates.ts; the shield over them: effects/energydome.ts). All of it that can fall is
// in the shared prop material, with an object slot for each piece: the claw or the hoist that comes down, the foot that stays, the rubble, the spikes along the swarm's walls, and of a door the leaf,
// the bridge and the truss. The leaf is a mesh of its own, since it goes up and down. The gauges are one more mesh (gategauge.ts), whose shader reads every gate's state from uniforms.
import { DEFENCE, PROPS } from '../../config/index.ts';
import { besideGate, frontOf } from '../../core/world/gate.ts';
import { approach, clamp, lerp } from '../../core/math.ts';
import { deckOf } from '../../sim/terrain.ts';
import { createFalter, lagOf } from '../screens.ts';
import { createBuilder, meshesFrom } from './builder.ts';
import { bridge, hoist, leaf, sluices, stump, truss } from './doors.ts';
import { doorClocks } from './doorclock.ts';
import { gateGauges } from './gategauge.ts';
import { createHalos } from './lights.ts';
import { MODE, SETTLED } from './patterns.ts';
import { rubbleModel } from './rubble.ts';
import { clawFoot, clawMast, spikesOf, wallSpike } from './swarmgates.ts';

export type GateSite = (Structure | World['barriers'][number]) & { hostile?: boolean; lit?: number; furnaces?: Enemy[]; door?: boolean; open?: boolean; shut?: number };

type Gauges = ReturnType<typeof gateGauges> extends Generator<unknown, infer Result> ? Result : never;
type Stand = ReturnType<typeof pylon>;
type Spike = ReturnType<typeof spike>;
type DoorParts = ReturnType<typeof between>;
type Panel = { mesh: Three.Mesh; lower: boolean };

const props = PROPS, gate = props.gate, sceneDoor = gate.door, SIDES = [-1, 1], LAMPS = gate.hostile.lamps, SLOTS_PER_GATE = 8;

export const isGate = (inputGate: GateSite) => inputGate.half > 0;

/** Object slots the gates among `sites` take. */
export function gateSlots(map: GameMap, sites: GateSite[]) {
  const gates = sites.filter(isGate);
  return gates.reduce((count, inputGate) => count + SLOTS_PER_GATE + spikesOf(map, gates, inputGate).length, 0);
}

/**
 * Step generator: every gate among `sites` in one go. Returns view(site) -> its per-frame update (st, dt, time, emitters, lights),
 * the same as other structures have, and update() for what they share.
 */
export function* buildGates({ ctx, shading, slots, parent, map }: ModelEnv, sites: GateSite[]) {
  const gates = sites.filter(isGate);
  if (!gates.length) return null;
  const builder = createBuilder(ctx), pylons = new Map<GateSite, Stand[]>(), spikes = new Map<GateSite, Spike[]>(), beams = new Map<GateSite, DoorParts>();
  for (const localSide of gates) {
    pylons.set(localSide, SIDES.map((side) => (localSide.hostile ? pylon : doorEnd)(builder, ctx, slots, map, localSide, side)));
    if (!localSide.hostile) beams.set(localSide, between(builder, slots, map, localSide, gates.indexOf(localSide)));
    spikes.set(localSide, spikesOf(map, gates, localSide).map((obstacle) => spike(builder, ctx, slots, obstacle)));
    yield;
  }
  const leaves = new Map<GateSite, Panel[]>();
  for (const mesh of meshesFrom(ctx, shading, yield* builder.buildGeometries())) {
    parent.add(mesh);
    const panel = /^props:(leaf|sluices)(\d+):/.exec(mesh.name);
    if (panel) {
      const site = gates[Number(panel[2])];
      leaves.set(site, [...leaves.get(site) ?? [], { mesh, lower: panel[1] === 'sluices' }]);
    }
  }
  const clocks = doorClocks(ctx, gates.filter((inputGate) => inputGate.door), (side) => sillOf(map, side));
  if (clocks) parent.add(clocks.mesh);
  const gauges = yield* gateGauges(ctx, gates, map);
  const halos = createHalos(ctx, builder.out.halos, shading, 'gateHalos');
  parent.add(gauges.mesh, halos);
  return {
    view: (inputGate: GateSite) => createView(
      ctx, slots, gauges, inputGate, gates.indexOf(inputGate), pylons.get(inputGate)!, spikes.get(inputGate)!,
      beams.get(inputGate), leaves.get(inputGate)!
    ),
    clock: (run: RunTime | null, time: number) => clocks?.update(run, liftOf, time),
    update() { halos.material.setScale(); },
  };
}

/** One spike of the swarm's on cliff o: its slot and where it stands. */
function spike(builder: Builder, ctx: RenderContext, slots: Slots, obstacle: Obstacle) {
  const base = ctx.heightAt(obstacle.x, obstacle.y), slot = slots.alloc(obstacle.x, base, obstacle.y, obstacle.height + LAMPS.over);
  wallSpike(builder.begin(obstacle.x, base, obstacle.y, 0, { pid: slot, chunk: 'gates', cast: true, seed: slot + 3 }), obstacle.height);
  return { slot, x: obstacle.x };
}

/** The object slots of what stands on one side of a gate, up to `foot` and `height` high, and its rubble, which waits. */
function standSlots(slots: Slots, posX: number, base: number, posY: number, height: number, foot: number) {
  const [mast, stump, rubble] = [height, foot, foot].map((inputHeight) => slots.alloc(posX, base, posY, inputHeight));
  slots.collapse(rubble, MODE.appear, 1e9, 0, props.collapse.appear.dur, 0);
  return { mast, foot: stump, rubble };
}

/** One claw of the swarm's, its front to the opening, and what is left of it later. */
function pylon(builder: Builder, ctx: RenderContext, slots: Slots, map: GameMap, inputGate: GateSite, side: number) {
  const posX = inputGate.x + side * (inputGate.half + gate.pylon.outside), base = ctx.heightAt(posX, inputGate.y) - 2, turn = side > 0 ? Math.PI : 0;
  const { mast, foot, rubble } = standSlots(slots, posX, base, inputGate.y, gate.pylon.height, gate.pylon.foot);
  const frame = (pid: number, ry = turn) => builder.begin(posX, base, inputGate.y, ry, { pid, chunk: 'gates', cast: true, seed: pid + 3 });
  clawFoot(frame(foot));
  clawMast(frame(mast));
  rubbleModel(frame(rubble, 0), { kind: 'building', style: 'metal', ...gate.pylon.rubble }, null);
  return { mast, foot, rubble, side, high: gate.pylon.foot, emitter: { x: posX, y: base, z: inputGate.y, h: gate.pylon.height, spread: gate.pylon.spread, smoke: 0, fire: 0 } };
}

/** The ground behind a flood door: what stands there is measured from it. */
const sillOf = (map: GameMap, inputGate: GateSite) => deckOf(map, inputGate)!.top - DEFENCE.barrage.over;

/** How far the leaf of a door is drawn up: all the way, down, or on its way, faster and faster. */
const liftAt = (shut: number) => (1 - shut ** 1.6) * sceneDoor.leaf.lift;
const liftOf = (inputGate: GateSite) => inputGate.open ? liftAt(inputGate.shut ?? 0) : 0;
const waitingLift = liftAt(DEFENCE.fallBack.half);

/** The end of a flood door's truss at one side of the opening, and what is left there of its bridge later. */
function doorEnd(builder: Builder, ctx: RenderContext, slots: Slots, map: GameMap, inputGate: GateSite, side: number) {
  const [posX, posY] = besideGate(inputGate, side * inputGate.half), base = sillOf(map, inputGate);
  const { mast, foot, rubble } = standSlots(slots, posX, base, posY, sceneDoor.tower.high, DEFENCE.barrage.over);
  const frame = (pid: number, height = base) => builder.begin(posX, height, posY, -frontOf(inputGate), { pid, chunk: 'gates', cast: true, seed: pid + 3 });
  stump(frame(foot), -side);
  hoist(frame(mast), -side);
  rubbleModel(frame(rubble, base + sceneDoor.bed), { kind: 'building', style: 'metal', ...gate.pylon.rubble }, null);
  return { mast, foot, rubble, side, high: DEFENCE.barrage.over, emitter: { x: posX, y: base, z: posY, h: sceneDoor.tower.high, spread: sceneDoor.spread, smoke: 0, fire: 0 } };
}

/** What spans the opening: the leaf, a mesh of its own, the bridge behind it and the truss over them. Their slots. */
function between(builder: Builder, slots: Slots, map: GameMap, inputGate: GateSite, index: number) {
  const base = sillOf(map, inputGate), parts = {
    leaf: slots.alloc(inputGate.x, base + sceneDoor.bed, inputGate.y, sceneDoor.leaf.top - sceneDoor.bed),
    bridge: slots.alloc(inputGate.x, base, inputGate.y, DEFENCE.barrage.over),
    truss: slots.alloc(inputGate.x, base, inputGate.y, sceneDoor.truss.from + sceneDoor.truss.high)
  };
  const frame = (pid: number, chunk: string = 'gates') => builder.begin(inputGate.x, base, inputGate.y, -frontOf(inputGate), { pid, chunk, cast: true, seed: pid + 3 });
  leaf(frame(parts.leaf, `leaf${index}`), inputGate.half, inputGate.line + 1);
  sluices(frame(parts.leaf, `sluices${index}`), inputGate.half);
  bridge(frame(parts.bridge), inputGate.half);
  truss(frame(parts.truss), inputGate.half);
  return parts;
}

/** Follows one gate: wear, blows, the wait for its line, and its end. */
function createView(
  ctx: RenderContext, slots: Slots, gauges: Gauges, inputGate: GateSite, index: number, pylons: Stand[],
  spikes: Spike[], door: DoorParts | undefined, leaves: Panel[]
) {
  const look = gauges.states[index], falter = createFalter(index);
  const light = { x: inputGate.x, y: ctx.heightAt(inputGate.x, inputGate.y) + gate.light.height, z: inputGate.y, color: look.color, intensity: 0, distance: gate.light.distance };
  let sealed = inputGate.sealed, downAt: number | null = null, met = false, up: number | null = null, held = 1, jolt = 0; // downAt: when it falls, met: seen for the first time, up: how far its leaf is drawn up, held: share of its hull at the last look, jolt: 1 as a giant strikes it, then less

  /** It goes down at `at`, and the spikes of its stretch of wall one after another. */
  function breakDown(at: number) {
    const { crumble, appear } = props.collapse;
    downAt = at;
    if (door) { // the leaf is thrown out over the swarm
      slots.collapse(door.truss, MODE.crumble, at + sceneDoor.fall.truss, frontOf(inputGate), sceneDoor.fall.dur, crumble.tilt);
      slots.collapse(door.bridge, MODE.crumble, at + sceneDoor.fall.bridge, frontOf(inputGate), sceneDoor.fall.dur, crumble.tilt);
      slots.collapse(door.leaf, MODE.topple, at + sceneDoor.fall.leaf, frontOf(inputGate), sceneDoor.fall.dur, 0, sceneDoor.fall.linger);
    }
    for (const point of pylons) {
      const sideIndex = point.side > 0 ? 1 : 0;
      if (inputGate.hostile) slots.collapse(point.mast, MODE.crumble, at + gate.fall.masts[sideIndex], point.side > 0 ? 0 : Math.PI, gate.fall.dur, crumble.tilt);
      else slots.collapse(point.mast, MODE.topple, at + sceneDoor.fall.leaves[sideIndex], frontOf(inputGate), sceneDoor.fall.dur, 0, sceneDoor.fall.linger);
      slots.collapse(point.rubble, MODE.appear, at + gate.fall.dur * appear.crumbleDelay, 0, appear.dur, 0);
    }
    for (const { slot, x: posX } of spikes) slots.collapse(slot, MODE.crumble, at + Math.abs(posX - inputGate.x) / LAMPS.speed, posX > inputGate.x ? 0 : Math.PI, LAMPS.dur, LAMPS.tilt);
    ruin();
  }

  /** One that lay open before anybody saw it: no fall, only what is left. */
  function layOpen(time: number) {
    downAt = time - gate.smoke.settle;
    if (door) for (const slot of Object.values(door)) slots.collapse(slot, MODE.crumble, 0, 0, SETTLED, 0);
    for (const point of pylons) {
      slots.collapse(point.mast, MODE.crumble, 0, 0, SETTLED, 0);
      slots.collapse(point.rubble, MODE.appear, 0, 0, SETTLED, 0);
    }
    for (const { slot } of spikes) slots.collapse(slot, MODE.crumble, 0, 0, SETTLED, 0);
    ruin();
  }

  function ruin() {
    for (const point of pylons) {
      slots.setDamage(point.foot, 1);
      point.emitter.h = point.high;
    }
  }

  function wear(st: GateSite, share: number) {
    if (door) for (const slot of Object.values(door)) slots.setDamage(slot, 1 - share);
    for (const point of pylons) {
      slots.setDamage(point.mast, 1 - share);
      slots.setDamage(point.foot, 1 - share);
      if (inputGate.hostile) continue; // its furnaces smoke, not its posts
      point.emitter.smoke = share < props.damage.smokeBelow ? gate.smoke.worn * (1 - share / props.damage.smokeBelow) : 0;
      point.emitter.fire = share < props.damage.fireBelow ? gate.smoke.wornFire : 0;
    }
  }

  /** Burning ruins: thick at first, a thin thread later on. */
  function smolder(age: number) {
    const left = 1 - clamp(age / gate.smoke.settle, 0, 1);
    for (const point of pylons) {
      point.emitter.smoke = lerp(gate.smoke.last, 1, left);
      point.emitter.fire = left * gate.smoke.fire;
    }
  }

  /** What its light is to be: it stands by until its line's turn, and the swarm's lives off its furnaces. */
  function power(st: GateSite, dt: number, time: number) {
    if (!st.hostile || sealed) look.power += ((sealed ? gate.standby : 1) - look.power) * approach(gate.ease, dt);
    else if (!st.dead) look.power = falter(st.lit!, st.furnaces!.length, dt, time);
  }

  /** The leaf where its door has it (`liftOf`); a giant's blow drives it in and it shudders. */
  function hang(st: GateSite, share: number, dt: number) {
    const to = liftOf(st), struck = sceneDoor.struck;
    if (held - share > struck.from) jolt = 1;
    if (!leaves || (to === up && held === share && !jolt)) return;
    [up, held] = [to, share];
    jolt = Math.max(0, jolt - dt / struck.time);
    const back = (1 - share) * struck.bent + struck.swing * jolt ** 2 * Math.cos((1 - jolt) * struck.beats * Math.PI * 2); // what is struck in stays in
    const [posX, posY] = besideGate({ x: 0, y: 0, rot: inputGate.rot }, 0, back);
    // Fully extended by the halfway wait, so the clearance for stragglers stays the same.
    const nested = Math.max(0, (to - waitingLift) / (sceneDoor.leaf.lift - waitingLift));
    for (const { mesh, lower } of leaves) {
      mesh.position.set(posX, to + (lower ? nested * (sceneDoor.leaf.split - sceneDoor.bed) : 0), posY);
      mesh.updateMatrix();
      mesh.updateMatrixWorld(true);
    }
  }

  return (st: GateSite, dt: number, time: number, emitters: Emitter[], lights: LightCandidate[]) => {
    const share = st.maxHp > 0 ? clamp(st.hp / st.maxHp, 0, 1) : 0;
    hang(st, share, dt);
    if (share <= 0 && downAt === null) {
      if (met) breakDown(time + lagOf(st as Parameters<typeof lagOf>[0]));
      else layOpen(time);
    }
    met = true;
    const standing = downAt === null || time < downAt;
    if (standing) wear(st, share);
    else smolder(time - downAt!);
    ({ sealed } = st);
    look.share += (share - look.share) * approach(gate.ease, dt);
    power(st, dt, time);
    gauges.write(look, index, standing ? 0 : time - downAt!);
    const cam = ctx.camera.position;
    for (const { emitter } of pylons) if ((emitter.smoke || emitter.fire) && Math.hypot(emitter.x - cam.x, emitter.z - cam.z) < props.damage.range) emitters.push(emitter);
    light.intensity = gate.light.intensity * look.power;
    if (standing) lights.push(light);
  };
}
