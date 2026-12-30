// The convoy's carriers (sim/director/convoy.js): the buses and lorries people had, with whatever plate they found welded on: no two sheets
// alike, mesh over the windows, sandbags round the gun on the roof, a stove-in blade for a bumper and a number painted on by hand. The outer
// sheets sit in object slots of their own, so they come off one lot after another as the hull goes down, and the bus shows underneath.
// Everything is modelled while loading and waits hidden. Frame: +X ahead, the middle of the wheelbase on the ground at the origin.
import { CONVOY, PROPS } from '../../config/index.js';
import { angleDiff, approach, clamp } from '../../core/math.js';
import { MODE } from './patterns.js';
import { HALF_PI, chance, pick, range } from './parts.js';
import { buildModel } from './model.js';
import { wheels } from './vehicles.js';

const P = PROPS, C = P.carrier, { L, W, H, floor } = C;

/** Two bodies by turns: a town bus, and a lorry with a box. */
const BODIES = [bus, lorry];

function bus(b, tint) {
  const T = W * 2;
  b.box('paint', 0, floor, 0, L, H - floor, T, { tint });
  for (const s of [-1, 1]) {
    b.add('glass', b.U.plane, -2, 23, s * (W + 0.3), L - 14, 11, 1, { ry: s > 0 ? 0 : Math.PI });
    for (let x = -L / 2 + 10; x < L / 2 - 6; x += 13) b.box('paint', x, 17, s * (W + 0.2), 1.8, 12, 0.8, { tint, cast: false });
    b.box('chain', -2, 17, s * (W + 1.6), L - 14, 12.5, 0.3, { cast: false });
  }
  b.box('metalDark', -L / 2 + 12, H, 0, 18, 4, 16);
}

function lorry(b, tint) {
  const T = W * 2, cab = 24, box = L - cab - 3;
  b.box('metalDark', 0, floor, 0, L - 4, 4, T - 4);
  b.box('paint', L / 2 - cab / 2, floor, 0, cab, 27 - floor + 4, T - 1, { tint });
  for (const s of [-1, 1]) {
    b.add('glass', b.U.plane, L / 2 - 9, 24, s * (W - 0.1), 12, 8, 1, { ry: s > 0 ? 0 : Math.PI });
    b.box('chain', L / 2 - 9, 19, s * (W + 0.8), 14, 10, 0.3, { cast: false });
  }
  b.box('corrugated', -L / 2 + box / 2, floor + 4, 0, box, H - floor - 4, T, { tint: 0xb0a890 });
  for (const s of [-1, 1]) for (const x of [-L / 2 + 2, -L / 2 + box / 2, -L / 2 + box - 2]) b.box('rust', x, floor + 2, s * (W + 0.4), 2.4, H - floor - 1, 1.4, { cast: false });
}

/** A sheet of whatever there was, welded on a little askew; along the side s = ±1. */
function sheet(b, x, y, s, w, h, out) {
  const [surf, tint] = pick(b, C.sheets), rz = range(b, -0.05, 0.05);
  b.box(surf, x, y, s * (W + out), w, h, 1.5, { tint, rz });
  for (const e of [-1, 1]) b.box('rust', x + e * (w / 2 - 1), y + 1, s * (W + out + 0.9), 1, h - 2, 0.5, { cast: false, rz, tint: 0xc09070 }); // the seams
}

/** The sheets of one lot (0..lots): every so many-th place along both sides, low ones over the wheels, higher ones with a slit left open under the roof. */
function sheets(b, lot) {
  const { lots, along } = C, step = (L - 6) / along;
  for (const s of [-1, 1]) {
    for (let i = 0; i < along; i++) {
      const x = -L / 2 + 3 + step * (i + 0.5);
      if ((i + (s > 0 ? 1 : 0)) % lots === lot) sheet(b, x, range(b, 4, 6), s, step * range(b, 1.02, 1.22), range(b, 14, 17), 2.6 + (i % 2) * 0.9);
      if ((i * 2 + (s > 0 ? 0 : 1)) % lots === lot) sheet(b, x + range(b, -2, 2), range(b, 19, 21), s, step * range(b, 0.7, 1.05), range(b, 9, 14), 3.4 + (i % 2) * 0.8);
    }
  }
}

const SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
const STROKE = { a: [0, 2, 1, 0], b: [0.5, 1.5, 0, 1], c: [0.5, 0.5, 0, 1], d: [0, 0, 1, 0], e: [-0.5, 0.5, 0, 1], f: [-0.5, 1.5, 0, 1], g: [0, 1, 1, 0] };

/** A digit in house paint, `size` high, at the origin of a frame that looks along +Z. */
function digit(b, n, size) {
  const u = size / 2, t = size * 0.17;
  for (const k of SEGMENTS[n]) {
    const [x, y, wide, tall] = STROKE[k];
    b.box('paint', x * u * 1.1, y * u - (tall ? u / 2 : t / 2), 0, wide ? u * 1.1 + t : t, tall ? u : t, 0.4, { tint: C.number, cast: false, rz: range(b, -0.05, 0.05) });
  }
}

/** A number with its middle at the origin of such a frame. */
function number(b, n, size) {
  const digits = [...String(n)].map(Number), step = size * 0.86;
  digits.forEach((d, i) => b.sub((i - (digits.length - 1) / 2) * step, 0, 0, 0, () => digit(b, d, size)));
}

/** What stays on to the end: the blade, the nose with its slit, the roof with its sandbags, the pipes, the lamps and the number. */
function dress(b, n) {
  const T = W * 2, nose = L / 2;
  for (const s of [-1, 1]) { // the blade: two halves of a dozer or a hopper, stove in by what they met, on struts
    b.box('rust', nose + 8.5, 2, s * 8, 2, 15, 19, { ry: s * -0.5, rz: 0.2, tint: s > 0 ? 0xffffff : 0xb8a898 });
    b.box('hazard', nose + 9.4, 13.5, s * 8, 1, 3.4, 18, { ry: s * -0.5, rz: 0.2, cast: false });
    b.box('metalDark', nose + 11, 3 + (s > 0 ? 3 : 0), s * 11, 1.2, 7, 7, { ry: s * -0.8, rz: 0.34 });
    b.beam('metalDark', nose - 3, 9, s * 9, nose + 9, 7, s * 9, 2.4);
    b.box('metal', nose + 1.2, 17, s * 6.7, 1.6, 6, 13, { tint: s > 0 ? 0x8f8a7c : 0x7a6a58, rx: s * 0.03 });
    b.box('metalLight', nose + 1.4, 26.4, s * 6.6, 1.8, 8, 12.6, { tint: s > 0 ? 0x807a70 : 0x9a8f80, rx: s * -0.03 });
    b.add('headlight', b.U.box, nose + 2.6, 15.4, s * (W - 3.4), 1.2, 3.4, 4.6, { cast: false });
    b.box('metalDark', nose + 2.4, 13.4, s * (W - 3.4), 2.6, 1, 6.4);
    b.add('tail', b.U.box, -nose - 0.6, 10, s * (W - 3), 1, 3, 3.4, { cast: false });
    b.cyl('rust', -nose + 5, 8, s * (W + 1.5), 1.7, H - 1, { tint: 0x8a8078 });
  }
  b.box('glass', nose + 0.3, 22, 0, 0.8, 5, T - 3, { cast: false });
  b.box('rust', -nose - 0.8, 6, 0, 1.4, 25, T - 5, { tint: 0xc8b8a8 });
  // the roof: a parapet of bags round the gun, what people would not leave behind on the rest
  const top = H + 1.6;
  b.box('metal', 0, H, 0, L - 5, 1.6, T - 2, { tint: 0x6a665e });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    for (const y of [0, 4]) b.add('sandbag', b.U.ball6, Math.cos(a + y * 0.09) * 10.5, top + 2.2 + y, Math.sin(a + y * 0.09) * 9.5, 5, 5, 8.4, { ry: -a - y * 0.09 });
  }
  b.cyl('metalDark', 0, H, 0, 1.6, CONVOY.gun.height - H - 3);
  for (const x of [-nose + 26, nose - 22]) {
    b.box('canvas', x, top, range(b, -3, 3), range(b, 12, 17), range(b, 4, 7), T - 9, { tint: pick(b, C.bundles), ry: range(b, -0.1, 0.1) });
    b.box('wood', x + range(b, -3, 3), top + 5, range(b, -6, 6), 8, 3.6, 7, { ry: range(b, 0, 1) });
  }
  if (chance(b, 0.6)) b.add('rubber', b.U.torus, nose - 36, top + 2, W - 8, 11, 11, 7, { rx: HALF_PI });
  b.sub(nose * 0.36, 7, W + 5.4, 0, () => number(b, n, 13));
  b.sub(-nose * 0.36, 7, -W - 5.4, Math.PI, () => number(b, n, 13));
  b.sub(-nose - 2.1, 14.5, 0, -HALF_PI, () => number(b, n, n > 9 ? 11 : 14));
}

/** How far a sheet's lot holds on: the share of the hull below which it comes off. */
const comesOff = (lot) => (lot + 1) / (C.lots + 1);

/** The n-th carrier, hidden; its per-frame update shows it from the first call on. Object slots: 1 + PROPS.carrier.lots. */
export function* buildCarrier(env, n) {
  const { ctx, slots, parent } = env;
  const slot = slots.alloc(0, 0, 0, H), lots = Array.from({ length: C.lots }, () => slots.alloc(0, 0, 0, H));
  const { group: root } = yield* buildModel(env, 0, slot, (b) => {
    BODIES[n % BODIES.length](b, C.paints[n % C.paints.length]);
    wheels(b, [L * 0.33, -L * 0.2, -L * 0.34], W - 2, 5.6, 3.6, W * 2);
    dress(b, n + 1);
    lots.forEach((pid, k) => { b.begin(0, 0, 0, 0, { pid, chunk: 'dyn', cast: true, seed: slot + 7 }); sheets(b, k); });
  });
  const beams = new ctx.THREE.Group();
  for (const s of [-1, 1]) {
    const cone = new ctx.THREE.Mesh(new ctx.THREE.ConeGeometry(C.beam[1], C.beam[0], 12, 1, true), ctx.materials.beam);
    cone.rotation.z = HALF_PI;
    cone.position.set(L / 2 + C.beam[0] / 2, 15, s * (W - 3.4));
    beams.add(cone);
  }
  root.add(beams);
  root.rotation.order = 'YXZ';
  root.visible = false;
  parent.add(root);
  const fire = { x: 0, y: 0, z: 0, h: H, spread: 18, smoke: 0, fire: 0 }, pipe = { x: 0, y: 0, z: 0, h: H, spread: 3, smoke: 0, fire: 0 };
  const light = { x: 0, y: 0, z: 0, color: C.headlight, intensity: 1.4, distance: 1.1 }, blaze = { x: 0, y: 0, z: 0, color: P.wreck.fireLight, intensity: 1.3, distance: 1.1, flicker: true };
  const at = { x: 0, y: 0, heading: 0 };
  let lastHp = null, fallen = 0, out = 0, sag = 0, pace = 0; // out: how far it is past the border, pace: how fast it goes there

  /** Sheets come off lot by lot as the hull goes down, all of them with the carrier; they do not come back with repairs. */
  function shed(frac, time) {
    while (fallen < C.lots && frac <= 1 - comesOff(fallen)) {
      slots.pivot(lots[fallen], root.position.x, root.position.y, root.position.z);
      slots.collapse(lots[fallen++], MODE.crumble, time, at.heading, C.shed.dur, C.shed.tilt);
    }
  }

  return (t, dt, time, emitters, lights) => {
    if (lastHp === null) { root.visible = true; Object.assign(at, { x: t.x, y: t.y, heading: t.heading }); lastHp = t.hp; }
    const arrived = t.state === 'arrived', lost = t.state === 'lost', frac = clamp(t.hp / (t.maxHp || 1), 0, 1);
    if (arrived) { // over the border: nothing holds it any more, and it drives in by the gate and on out of sight
      pace = Math.max(pace, t.v) + (CONVOY.drive.speed - Math.max(pace, t.v)) * approach(0.6, dt);
      out += pace * dt;
      root.visible = out < C.driveOut;
      if (!root.visible) return;
      at.x += Math.cos(at.heading) * pace * dt; at.y += Math.sin(at.heading) * pace * dt;
    } else {
      at.heading += angleDiff(at.heading, t.heading) * approach(6, dt);
      at.x = t.x; at.y = t.y;
    }
    const c = Math.cos(at.heading), s = Math.sin(at.heading), ground = (k) => ctx.heightAt(at.x + c * L * k, at.y + s * L * k), hf = ground(0.4), hb = ground(-0.4);
    sag += ((lost ? 1 : 0) - sag) * approach(2, dt);
    const shake = lost ? 0 : C.shudder * (0.35 + Math.min(1, t.v / CONVOY.drive.speed)); // the engine makes everything rattle
    root.position.set(at.x, (hf + hb) / 2 - sag * 3 + Math.sin(time * 31 + n * 2) * shake * 0.4, at.y);
    root.rotation.set(sag * C.sag * (n % 2 ? 1 : -1) + Math.sin(time * 23 + n) * shake * 0.012, -at.heading, Math.atan2(hf - hb, L * 0.8));
    beams.visible = !lost;
    if (t.hp < lastHp - 1e-3) for (const p of [slot, ...lots]) slots.hit(p, time, P.flash.structure);
    lastHp = t.hp;
    slots.setDamage(slot, lost ? 1 : 1 - frac);
    for (const p of lots) slots.setDamage(p, 1 - frac);
    shed(lost ? 0 : frac, time);
    fire.x = at.x; fire.y = root.position.y; fire.z = at.y;
    fire.smoke = lost ? 0.8 : frac < P.damage.smokeBelow ? 0.4 : 0;
    fire.fire = lost ? 0.8 : frac < P.damage.fireBelow ? 0.4 : 0;
    if (fire.smoke) emitters.push(fire);
    if (lost) { blaze.x = at.x; blaze.y = root.position.y + H; blaze.z = at.y; lights.push(blaze); return; }
    pipe.x = at.x - c * L * 0.44; pipe.y = root.position.y; pipe.z = at.y - s * L * 0.44;
    pipe.smoke = t.v > 1 ? C.exhaust : C.exhaust * 0.3;
    emitters.push(pipe);
    light.x = at.x + c * (L * 0.5 + 60); light.y = root.position.y + 20; light.z = at.y + s * (L * 0.5 + 60);
    lights.push(light);
  };
}

/** How many of them a world can show, and the object slots they need. */
export const carriersOf = (world) => Math.max(world.convoy?.total ?? 0, world.trucks?.length ?? 0);
export const carrierSlots = (world) => carriersOf(world) * (1 + C.lots);
