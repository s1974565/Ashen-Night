// The gates of a walled pass, the defence's and the swarm's: pylons with a curtain of light between them. All pylons are one mesh in the
// shared prop material (an object slot each for the mast that breaks off, the foot that stays and the rubble), with the spikes along the
// swarm's walls (swarmgates.js); all curtains with their glow on the ground and the gauges on the pylons are a second one, whose shader
// reads every gate's state from uniforms.
import { PROPS } from '../../config/index.js';
import { approach, clamp, lerp } from '../../core/math.js';
import { createFalter, lagOf } from '../screens.js';
import { createBuilder, meshesFrom } from './builder.js';
import { gateCurtain } from './gatecurtain.js';
import { createHalos } from './lights.js';
import { MODE } from './patterns.js';
import { rubbleModel } from './rubble.js';
import { clawFoot, clawMast, spikesOf, wallSpike } from './swarmgates.js';

const P = PROPS, G = P.gate, SIDES = [-1, 1], LAMPS = G.hostile.lamps, SLOTS_PER_GATE = 6;
const SETTLED = 0.05; // s a collapse takes that nobody is to see

export const isGate = (s) => s.half > 0;

/** Object slots the gates among `sites` take. */
export function gateSlots(map, sites) {
  const gates = sites.filter(isGate);
  return gates.reduce((n, s) => n + SLOTS_PER_GATE + spikesOf(map, gates, s).length, 0);
}

/**
 * Step generator: every gate among `sites` in one go. Returns view(site) -> its per-frame update (st, dt, time, emitters, lights),
 * the same as other structures have, touch(ev) for whoever leans on a curtain, and update() for what they share.
 */
export function* buildGates({ ctx, shading, slots, parent, map }, sites) {
  const gates = sites.filter(isGate);
  if (!gates.length) return null;
  const b = createBuilder(ctx), pylons = new Map(), spikes = new Map();
  for (const s of gates) {
    pylons.set(s, SIDES.map((side) => pylon(b, ctx, slots, s, side)));
    spikes.set(s, spikesOf(map, gates, s).map((o) => spike(b, ctx, slots, o)));
    yield;
  }
  for (const m of meshesFrom(ctx, shading, yield* b.buildGeometries())) parent.add(m);
  const curtain = yield* gateCurtain(ctx, gates);
  const halos = createHalos(ctx, b.out.halos, shading, 'gateHalos');
  parent.add(curtain.mesh, halos);
  return {
    view: (s) => createView(ctx, slots, curtain, s, gates.indexOf(s), pylons.get(s), spikes.get(s)),
    touch({ x, y }) {
      const i = gates.findIndex((s) => s.hostile && !s.dead && Math.abs(x - s.x) <= s.half && Math.abs(y - s.y) < G.hostile.touch);
      if (i >= 0) curtain.strike(curtain.states[i], x - gates[i].x);
    },
    update() { halos.material.setScale(); },
  };
}

/** One spike of the swarm's on cliff o: its slot and where it stands. */
function spike(b, ctx, slots, o) {
  const base = ctx.heightAt(o.x, o.y), slot = slots.alloc(o.x, base, o.y, o.height + LAMPS.over);
  wallSpike(b.begin(o.x, base, o.y, 0, { pid: slot, chunk: 'gates', cast: true, seed: slot + 3 }), o.height);
  return { slot, x: o.x };
}

/** One pylon, its front to the opening, and what is left of it later. */
function pylon(b, ctx, slots, s, side) {
  const x = s.x + side * (s.half + G.pylon.outside), base = ctx.heightAt(x, s.y) - 2, turn = side > 0 ? Math.PI : 0;
  const [mast, foot, rubble] = [G.pylon.height, G.pylon.foot, G.pylon.foot].map((h) => slots.alloc(x, base, s.y, h));
  slots.collapse(rubble, MODE.appear, 1e9, 0, P.collapse.appear.dur, 0);
  const frame = (pid, ry = turn) => b.begin(x, base, s.y, ry, { pid, chunk: 'gates', cast: true, seed: pid + 3 });
  (s.hostile ? clawFoot : footModel)(frame(foot));
  (s.hostile ? clawMast : mastModel)(frame(mast));
  rubbleModel(frame(rubble, 0), { kind: 'building', style: s.hostile ? 'metal' : 'concrete', ...G.pylon.rubble }, null);
  return { mast, foot, rubble, side, emitter: { x, y: base, z: s.y, h: G.pylon.height, spread: G.pylon.spread, smoke: 0, fire: 0 } };
}

/** What stands to the end: a concrete block with the lower projector. */
function footModel(b) {
  b.add('concreteDark', b.U.taper, -4, 10, 0, 78, 36, 84);
  b.box('concrete', -4, 20, 0, 48, 18, 54);
  b.box('hazard', -4, 33, 0, 49, 4, 55, { cast: false });
  b.box('metalDark', 26, -4, 0, 24, 14, 22);
  for (const s of SIDES) {
    b.beam('metalDark', -34, 6, s * 26, -14, 62, s * 12, 7);
    b.box('metal', 10, 0, s * 34, 26, 22, 10, { tint: 0x8a94a0 });
  }
}

/** The mast: a dark core in bolted armour, the rail the light hangs from and the upper projector. */
function mastModel(b) {
  const H = G.pylon.height;
  b.box('metalDark', -4, 30, 0, 24, H - 38, 28);
  b.box('metalLight', 10, 34, 0, 5, H - 46, 10);
  for (const s of SIDES) {
    for (let i = 0; i < 3; i++) b.box('metal', -4, 42 + i * 33, s * 15.5, 27 - i * 2, 28, 5, { tint: 0x8f9cab });
    b.beam('metalLight', 13, 36, s * 9, 13, H - 14, s * 9, 2.5, { cast: false });
    b.beam('rubber', -18, 34, s * 8, -18, H - 20, s * 6, 3, { cast: false });
  }
  for (let y = 38; y < H - 16; y += 33) b.box('metalDark', -4, y, 0, 31, 4, 40);
  for (let i = 0; i < 4; i++) b.box('steel', -20, 52 + i * 9, 0, 8, 4, 22, { cast: false });
  b.add('metal', b.U.taper, -4, H - 2, 0, 40, 14, 46, { tint: 0x7c8794 });
  b.box('metalDark', 20, H - 22, 0, 26, 13, 20);
  b.box('metalLight', 32, H - 24, 0, 6, 17, 14);
  b.beam('metalDark', -10, H, 10, -10, H + 26, 10, 1.6);
  b.add('beacon', b.U.ball6, -10, H + 27, 10, 3.5, 3.5, 3.5, { cast: false });
}

/** Follows one gate: wear, blows, the wait for its line, and its end. */
function createView(ctx, slots, curtain, s, index, pylons, spikes) {
  const look = curtain.states[index], falter = createFalter(index);
  const light = { x: s.x, y: ctx.heightAt(s.x, s.y) + G.light.height, z: s.y, color: look.color, intensity: 0, distance: G.light.distance };
  let sealed = s.sealed, downAt = null, met = false; // downAt: when it falls, met: seen for the first time

  /** It goes down at `at`, and the spikes of its stretch of wall one after another. */
  function breakDown(at) {
    const { crumble, appear } = P.collapse;
    downAt = at;
    for (const p of pylons) {
      slots.collapse(p.mast, MODE.crumble, at + G.fall.masts[p.side > 0 ? 1 : 0], p.side > 0 ? 0 : Math.PI, G.fall.dur, crumble.tilt);
      slots.collapse(p.rubble, MODE.appear, at + G.fall.dur * appear.crumbleDelay, 0, appear.dur, 0);
    }
    for (const { slot, x } of spikes) slots.collapse(slot, MODE.crumble, at + Math.abs(x - s.x) / LAMPS.speed, x > s.x ? 0 : Math.PI, LAMPS.dur, LAMPS.tilt);
    ruin();
  }

  /** One that lay open before anybody saw it: no fall, only what is left. */
  function layOpen(time) {
    downAt = time - G.smoke.settle;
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
      p.emitter.h = G.pylon.foot;
    }
  }

  function wear(st, share) {
    for (const p of pylons) {
      slots.setDamage(p.mast, 1 - share);
      slots.setDamage(p.foot, 1 - share);
      if (s.hostile) continue; // its furnaces smoke, not its posts
      p.emitter.smoke = share < P.damage.smokeBelow ? G.smoke.worn * (1 - share / P.damage.smokeBelow) : 0;
      p.emitter.fire = share < P.damage.fireBelow ? G.smoke.wornFire : 0;
    }
    if (st.flash > 0 && look.ripple > G.curtain.ripple.every) curtain.strike(look, (Math.random() * 2 - 1) * s.half);
  }

  /** Burning ruins: thick at first, a thin thread later on. */
  function smolder(age) {
    const left = 1 - clamp(age / G.smoke.settle, 0, 1);
    for (const p of pylons) {
      p.emitter.smoke = lerp(G.smoke.last, 1, left);
      p.emitter.fire = left * G.smoke.fire;
    }
  }

  /** What its light and its sheet are to be: the defence's stands by until its turn, the swarm's is shut tight and then lives off its furnaces. */
  function power(st, dt, time) {
    const ease = approach(G.curtain.ease, dt);
    if (!st.hostile) look.power += ((sealed ? G.curtain.standby : 1) - look.power) * ease;
    else if (!st.dead) look.power = falter(st.lit, st.furnaces.length, dt, time);
    look.cover += ((sealed && st.hostile ? G.hostile.sealed.cover : 0) - look.cover) * ease;
  }

  return (st, dt, time, emitters, lights) => {
    const share = st.maxHp > 0 ? clamp(st.hp / st.maxHp, 0, 1) : 0;
    if (share <= 0 && downAt === null) {
      if (met) breakDown(time + lagOf(st));
      else layOpen(time);
    }
    met = true;
    const standing = downAt === null || time < downAt;
    if (sealed && !st.sealed) curtain.strike(look, 0); // its line is in the fight: the light comes up in a wave
    if (standing) wear(st, share);
    else smolder(time - downAt);
    ({ sealed } = st);
    look.share += (share - look.share) * approach(G.curtain.ease, dt);
    power(st, dt, time);
    curtain.write(look, index, dt, time, standing ? 0 : time - downAt);
    const cam = ctx.camera.position;
    for (const { emitter: e } of pylons) if ((e.smoke || e.fire) && Math.hypot(e.x - cam.x, e.z - cam.z) < P.damage.range) emitters.push(e);
    light.intensity = G.light.intensity * look.power;
    if (standing) lights.push(light);
  };
}
