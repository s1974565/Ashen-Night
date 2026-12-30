// The gates that are fought over: the flood doors of the player's side (doors.js), and those of the swarm's walls, two claws (swarmgates.js; the shield over them: effects/gatedomes.js). All of it that can fall is
// in the shared prop material, with an object slot for each piece: the claw or the hoist that comes down, the foot that stays, the rubble, the spikes along the swarm's walls, and of a door the leaf,
// the bridge and the truss. The leaf is a mesh of its own, since it goes up and down. The gauges are one more mesh (gategauge.js), whose shader reads every gate's state from uniforms.
import { DEFENCE, PROPS } from '../../config/index.js';
import { besideGate, frontOf } from '../../core/gate.js';
import { approach, clamp, lerp } from '../../core/math.js';
import { deckOf } from '../../sim/terrain.js';
import { createFalter, lagOf } from '../screens.js';
import { createBuilder, meshesFrom } from './builder.js';
import { bridge, hoist, leaf, stump, truss } from './doors.js';
import { doorClocks } from './doorclock.js';
import { gateGauges } from './gategauge.js';
import { createHalos } from './lights.js';
import { MODE, SETTLED } from './patterns.js';
import { rubbleModel } from './rubble.js';
import { clawFoot, clawMast, spikesOf, wallSpike } from './swarmgates.js';

const P = PROPS, G = P.gate, D = G.door, SIDES = [-1, 1], LAMPS = G.hostile.lamps, SLOTS_PER_GATE = 8;

export const isGate = (s) => s.half > 0;

/** Object slots the gates among `sites` take. */
export function gateSlots(map, sites) {
  const gates = sites.filter(isGate);
  return gates.reduce((n, s) => n + SLOTS_PER_GATE + spikesOf(map, gates, s).length, 0);
}

/**
 * Step generator: every gate among `sites` in one go. Returns view(site) -> its per-frame update (st, dt, time, emitters, lights),
 * the same as other structures have, and update() for what they share.
 */
export function* buildGates({ ctx, shading, slots, parent, map }, sites) {
  const gates = sites.filter(isGate);
  if (!gates.length) return null;
  const b = createBuilder(ctx), pylons = new Map(), spikes = new Map(), beams = new Map();
  for (const s of gates) {
    pylons.set(s, SIDES.map((side) => (s.hostile ? pylon : doorEnd)(b, ctx, slots, map, s, side)));
    if (!s.hostile) beams.set(s, between(b, slots, map, s, gates.indexOf(s)));
    spikes.set(s, spikesOf(map, gates, s).map((o) => spike(b, ctx, slots, o)));
    yield;
  }
  const leaves = new Map(); // site -> the meshes of its leaf, which goes up and down
  for (const m of meshesFrom(ctx, shading, yield* b.buildGeometries())) {
    parent.add(m);
    const i = /^props:leaf(\d+):/.exec(m.name)?.[1];
    if (i) leaves.set(gates[i], [...leaves.get(gates[i]) ?? [], m]);
  }
  const clocks = doorClocks(ctx, gates.filter((s) => s.door), (s) => sillOf(map, s));
  if (clocks) parent.add(clocks.mesh);
  const gauges = yield* gateGauges(ctx, gates, map);
  const halos = createHalos(ctx, b.out.halos, shading, 'gateHalos');
  parent.add(gauges.mesh, halos);
  return {
    view: (s) => createView(ctx, slots, gauges, s, gates.indexOf(s), pylons.get(s), spikes.get(s), beams.get(s), leaves.get(s)),
    clock: (run, time) => clocks?.update(run, liftOf, time),
    update() { halos.material.setScale(); },
  };
}

/** One spike of the swarm's on cliff o: its slot and where it stands. */
function spike(b, ctx, slots, o) {
  const base = ctx.heightAt(o.x, o.y), slot = slots.alloc(o.x, base, o.y, o.height + LAMPS.over);
  wallSpike(b.begin(o.x, base, o.y, 0, { pid: slot, chunk: 'gates', cast: true, seed: slot + 3 }), o.height);
  return { slot, x: o.x };
}

/** The object slots of what stands on one side of a gate, up to `foot` and `height` high, and its rubble, which waits. */
function standSlots(slots, x, base, y, height, foot) {
  const [mast, stump, rubble] = [height, foot, foot].map((h) => slots.alloc(x, base, y, h));
  slots.collapse(rubble, MODE.appear, 1e9, 0, P.collapse.appear.dur, 0);
  return { mast, foot: stump, rubble };
}

/** One claw of the swarm's, its front to the opening, and what is left of it later. */
function pylon(b, ctx, slots, map, s, side) {
  const x = s.x + side * (s.half + G.pylon.outside), base = ctx.heightAt(x, s.y) - 2, turn = side > 0 ? Math.PI : 0;
  const { mast, foot, rubble } = standSlots(slots, x, base, s.y, G.pylon.height, G.pylon.foot);
  const frame = (pid, ry = turn) => b.begin(x, base, s.y, ry, { pid, chunk: 'gates', cast: true, seed: pid + 3 });
  clawFoot(frame(foot));
  clawMast(frame(mast));
  rubbleModel(frame(rubble, 0), { kind: 'building', style: 'metal', ...G.pylon.rubble }, null);
  return { mast, foot, rubble, side, high: G.pylon.foot, emitter: { x, y: base, z: s.y, h: G.pylon.height, spread: G.pylon.spread, smoke: 0, fire: 0 } };
}

/** The ground behind a flood door: what stands there is measured from it. */
const sillOf = (map, s) => deckOf(map, s).top - DEFENCE.barrage.over;

/** How far the leaf of a door is drawn up: all the way, down, or on its way, faster and faster. */
const liftOf = (s) => (s.open ? 1 - (s.shut ?? 0) ** 1.6 : 0) * D.leaf.lift;

/** The end of a flood door's truss at one side of the opening, and what is left there of its bridge later. */
function doorEnd(b, ctx, slots, map, s, side) {
  const [x, y] = besideGate(s, side * s.half), base = sillOf(map, s);
  const { mast, foot, rubble } = standSlots(slots, x, base, y, D.tower.high, DEFENCE.barrage.over);
  const frame = (pid, h = base) => b.begin(x, h, y, -frontOf(s), { pid, chunk: 'gates', cast: true, seed: pid + 3 });
  stump(frame(foot), -side);
  hoist(frame(mast), -side);
  rubbleModel(frame(rubble, base + D.bed), { kind: 'building', style: 'metal', ...G.pylon.rubble }, null);
  return { mast, foot, rubble, side, high: DEFENCE.barrage.over, emitter: { x, y: base, z: y, h: D.tower.high, spread: D.spread, smoke: 0, fire: 0 } };
}

/** What spans the opening: the leaf, a mesh of its own, the bridge behind it and the truss over them. Their slots. */
function between(b, slots, map, s, index) {
  const base = sillOf(map, s), parts = { leaf: slots.alloc(s.x, base + D.bed, s.y, D.leaf.top - D.bed), bridge: slots.alloc(s.x, base, s.y, DEFENCE.barrage.over), truss: slots.alloc(s.x, base, s.y, D.truss.from + D.truss.high) };
  const frame = (pid, chunk = 'gates') => b.begin(s.x, base, s.y, -frontOf(s), { pid, chunk, cast: true, seed: pid + 3 });
  leaf(frame(parts.leaf, `leaf${index}`), s.half, s.line + 1);
  bridge(frame(parts.bridge), s.half);
  truss(frame(parts.truss), s.half);
  return parts;
}

/** Follows one gate: wear, blows, the wait for its line, and its end. */
function createView(ctx, slots, gauges, s, index, pylons, spikes, door, leaves) {
  const look = gauges.states[index], falter = createFalter(index);
  const light = { x: s.x, y: ctx.heightAt(s.x, s.y) + G.light.height, z: s.y, color: look.color, intensity: 0, distance: G.light.distance };
  let sealed = s.sealed, downAt = null, met = false, up = null, held = 1, jolt = 0; // downAt: when it falls, met: seen for the first time, up: how far its leaf is drawn up, held: share of its hull at the last look, jolt: 1 as a giant strikes it, then less

  /** It goes down at `at`, and the spikes of its stretch of wall one after another. */
  function breakDown(at) {
    const { crumble, appear } = P.collapse;
    downAt = at;
    if (door) { // the leaf is thrown out over the swarm
      slots.collapse(door.truss, MODE.crumble, at + D.fall.truss, frontOf(s), D.fall.dur, crumble.tilt);
      slots.collapse(door.bridge, MODE.crumble, at + D.fall.bridge, frontOf(s), D.fall.dur, crumble.tilt);
      slots.collapse(door.leaf, MODE.topple, at + D.fall.leaf, frontOf(s), D.fall.dur, 0, D.fall.linger);
    }
    for (const p of pylons) {
      const k = p.side > 0 ? 1 : 0;
      if (s.hostile) slots.collapse(p.mast, MODE.crumble, at + G.fall.masts[k], p.side > 0 ? 0 : Math.PI, G.fall.dur, crumble.tilt);
      else slots.collapse(p.mast, MODE.topple, at + D.fall.leaves[k], frontOf(s), D.fall.dur, 0, D.fall.linger);
      slots.collapse(p.rubble, MODE.appear, at + G.fall.dur * appear.crumbleDelay, 0, appear.dur, 0);
    }
    for (const { slot, x } of spikes) slots.collapse(slot, MODE.crumble, at + Math.abs(x - s.x) / LAMPS.speed, x > s.x ? 0 : Math.PI, LAMPS.dur, LAMPS.tilt);
    ruin();
  }

  /** One that lay open before anybody saw it: no fall, only what is left. */
  function layOpen(time) {
    downAt = time - G.smoke.settle;
    if (door) for (const slot of Object.values(door)) slots.collapse(slot, MODE.crumble, 0, 0, SETTLED, 0);
    for (const p of pylons) {
      slots.collapse(p.mast, MODE.crumble, 0, 0, SETTLED, 0);
      slots.collapse(p.rubble, MODE.appear, 0, 0, SETTLED, 0);
    }
    for (const { slot } of spikes) slots.collapse(slot, MODE.crumble, 0, 0, SETTLED, 0);
    ruin();
  }

  function ruin() {
    for (const p of pylons) {
      slots.setDamage(p.foot, 1);
      p.emitter.h = p.high;
    }
  }

  function wear(st, share) {
    if (door) for (const slot of Object.values(door)) slots.setDamage(slot, 1 - share);
    for (const p of pylons) {
      slots.setDamage(p.mast, 1 - share);
      slots.setDamage(p.foot, 1 - share);
      if (s.hostile) continue; // its furnaces smoke, not its posts
      p.emitter.smoke = share < P.damage.smokeBelow ? G.smoke.worn * (1 - share / P.damage.smokeBelow) : 0;
      p.emitter.fire = share < P.damage.fireBelow ? G.smoke.wornFire : 0;
    }
  }

  /** Burning ruins: thick at first, a thin thread later on. */
  function smolder(age) {
    const left = 1 - clamp(age / G.smoke.settle, 0, 1);
    for (const p of pylons) {
      p.emitter.smoke = lerp(G.smoke.last, 1, left);
      p.emitter.fire = left * G.smoke.fire;
    }
  }

  /** What its light is to be: it stands by until its line's turn, and the swarm's lives off its furnaces. */
  function power(st, dt, time) {
    if (!st.hostile || sealed) look.power += ((sealed ? G.standby : 1) - look.power) * approach(G.ease, dt);
    else if (!st.dead) look.power = falter(st.lit, st.furnaces.length, dt, time);
  }

  /** The leaf where its door has it (`liftOf`); a giant's blow drives it in and it shudders. */
  function hang(st, share, dt) {
    const to = liftOf(st), S = D.struck;
    if (held - share > S.from) jolt = 1;
    if (!leaves || (to === up && held === share && !jolt)) return;
    [up, held] = [to, share];
    jolt = Math.max(0, jolt - dt / S.time);
    const back = (1 - share) * S.bent + S.swing * jolt ** 2 * Math.cos((1 - jolt) * S.beats * Math.PI * 2); // what is struck in stays in
    const [x, y] = besideGate({ x: 0, y: 0, rot: s.rot }, 0, back);
    for (const m of leaves) {
      m.position.set(x, to, y);
      m.updateMatrix();
      m.updateMatrixWorld(true);
    }
  }

  return (st, dt, time, emitters, lights) => {
    const share = st.maxHp > 0 ? clamp(st.hp / st.maxHp, 0, 1) : 0;
    hang(st, share, dt);
    if (share <= 0 && downAt === null) {
      if (met) breakDown(time + lagOf(st));
      else layOpen(time);
    }
    met = true;
    const standing = downAt === null || time < downAt;
    if (standing) wear(st, share);
    else smolder(time - downAt);
    ({ sealed } = st);
    look.share += (share - look.share) * approach(G.ease, dt);
    power(st, dt, time);
    gauges.write(look, index, standing ? 0 : time - downAt);
    const cam = ctx.camera.position;
    for (const { emitter: e } of pylons) if ((e.smoke || e.fire) && Math.hypot(e.x - cam.x, e.z - cam.z) < P.damage.range) emitters.push(e);
    light.intensity = G.light.intensity * look.power;
    if (standing) lights.push(light);
  };
}
