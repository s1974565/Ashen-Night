// The evacuation trains (world.trains, sim/director/train.js): a power car at either end and carriages between them whose windows light up one after another as they fill, its lamps look the way
// it goes. Commuter trains with every sheet of steel the yard had welded over them. One that is lost lies burnt out across its bed. Every part is modelled once and shown as often as it is needed.
import { buildModel } from './model.js';
import { PROPS as P, TRAIN } from '../../config/index.js';
import { HALF_PI, chance, pick, range } from './parts.js';

const SIDES = [-1, 1], HULL = 0xffffff, DARK = 0x2b3238, BAND = 0x1f8a90, BEAM = 520;

function bogies(b, L) {
  for (const s of SIDES) {
    b.box('metalDark', s * L * 0.33, 1, 0, 30, 8, 24, { tint: DARK });
    for (const w of [-9, 9]) for (const z of SIDES) b.add('metalDark', b.U.cyl8, s * L * 0.33 + w, 5, z * 10, 10, 3, 10, { rx: HALF_PI });
  }
  b.box('metalDark', 0, 5, 0, L * 0.36, 8, 22, { tint: DARK });
}

/** The body of a carriage: a rounded roof, a band of glass, doors, ribs, the gear on its roof. Along X. */
function carriage(b, L) {
  bogies(b, L);
  b.box('metal', 0, 10, 0, L - 5, 26, 32, { tint: HULL });
  b.box('metal', 0, 36, 0, L - 7, 5, 29, { tint: HULL });
  b.box('metal', 0, 41, 0, L - 12, 3, 22, { tint: 0x9aa2a4 });
  b.box('rubber', L / 2, 12, 0, 6, 26, 22);
  for (const z of SIDES) {
    b.box('paint', 0, 13, z * 16.3, L - 6, 5, 0.6, { tint: BAND, cast: false });
    b.box('metalDark', 0, 23, z * 16.3, L - 14, 10, 0.6, { tint: DARK, cast: false });
    for (const x of [-0.32, 0.32]) {
      b.box('metal', x * L, 11, z * 16.6, 17, 24, 0.8, { tint: 0xc9cfcd, cast: false });
      b.box('allyGlow', x * L, 36.5, z * 16.4, 14, 1, 1, { glow: 0.7, cast: false });
    }
    b.add('medical', b.U.box, 0, 17, z * 16.9, 3, 9, 0.6, { cast: false });
    b.add('medical', b.U.box, 0, 20, z * 16.9, 9, 3, 0.6, { cast: false });
  }
  for (const x of [-0.24, 0.02, 0.28]) b.box('metalDark', x * L, 44, 0, 20, 4, 16, { tint: 0x59636a });
}

/** What shines once people are in it. */
function lights(b, L) {
  for (const z of SIDES) for (const x of [-0.42, -0.19, -0.08, 0.08, 0.19, 0.42]) b.box('warmGlow', x * L, 24.5, z * 16.8, 11, 7, 0.8, { glow: 1.9, cast: false });
  b.halo(0, 28, 0, 90, 0xffc890, 0.2);
}

/** A power car, its nose toward +X: a sloping front with armour over it, a plough, the current collector raised. */
function powerCar(b, L) {
  bogies(b, L);
  b.box('metal', -10, 10, 0, L - 26, 30, 32, { tint: HULL });
  b.box('metal', -14, 40, 0, L - 40, 5, 26, { tint: 0x9aa2a4 });
  b.box('metal', L / 2 - 18, 10, 0, 26, 20, 31, { tint: HULL });
  b.box('metal', L / 2 - 21, 28, 0, 28, 10, 30, { rz: -0.42, tint: HULL });
  b.box('glass', L / 2 - 14, 28, 0, 20, 6, 25, { rz: -0.52, cast: false });
  b.box('metalDark', L / 2 - 3, 3, 0, 12, 14, 33, { rz: -0.3, tint: DARK });
  b.box('hazard', L / 2 + 2, 10, 0, 2, 4, 32, { rz: -0.3, cast: false });
  for (const z of SIDES) {
    b.box('paint', -8, 13, z * 16.3, L - 26, 5, 0.6, { tint: BAND, cast: false });
    for (let i = 0; i < 5; i++) b.box('metalDark', -L * 0.36 + i * 15, 22, z * 16.4, 10, 12, 0.8, { tint: DARK, cast: false });
  }
  b.beam('metalDark', -30, 45, 0, -12, 58, 0, 2);
  b.beam('metalDark', -12, 58, 0, -30, 72, 0, 2);
  b.box('metalLight', -30, 72, 0, 3, 1.6, 34, { cast: false });
}

function headlamps(b, L) {
  for (const z of SIDES) {
    b.box('headlight', L / 2 - 1, 20, z * 11, 3, 5, 7, { cast: false });
    b.halo(L / 2 + 3, 22, z * 11, 60, 0xf2f6ff, 0.7);
    b.coneTo(L / 2, 22, z * 11, L / 2 + BEAM, 8, z * 34, 58);
  }
}

/** What the yard had in steel, on both flanks: sheets of any size and colour askew over the windows, slits left between them, seams, struts, sandbags along the roof. The doors stay free. */
function plates(b, L) {
  const [first, last] = TRAIN.doors.map((d) => d * L), open = (x, w) => Math.abs(x - first) > w / 2 + 9 && Math.abs(x - last) > w / 2 + 9;
  for (const s of SIDES) {
    for (let x = -L / 2 + 8; x < L / 2 - 6; x += range(b, 11, 15)) {
      const w = range(b, 13, 20), [surf, tint] = pick(b, P.carrier.sheets), rz = range(b, -0.05, 0.05), h = range(b, 13, 17);
      if (!open(x, w)) continue;
      b.box(surf, x, range(b, 5, 8), s * 18.4, w, h, 1.6, { tint, rz });
      if (chance(b, 0.72)) b.box(surf, x + range(b, -3, 3), range(b, 24, 28), s * 19, w * range(b, 0.7, 1), range(b, 9, 14), 1.4, { tint: pick(b, P.carrier.sheets)[1], rz: -rz });
      for (const e of SIDES) b.box('rust', x + e * (w / 2 - 1), 8, s * 19.4, 1, h - 4, 0.5, { rz, tint: 0xc09070, cast: false });
    }
    b.beam('rust', -L / 2 + 5, 22, s * 20, L / 2 - 5, 22 + range(b, -1, 1), s * 20, 1.8, { tint: 0x9a8a78 });
    for (let x = -L / 2 + 14; x < L / 2 - 10; x += 10.5) b.add('sandbag', b.U.ball6, x, 44 + range(b, 0, 1), s * 10, 9.4, 4.6, 5.6, { ry: range(b, -0.2, 0.2) });
  }
  for (const x of [-0.12, 0.14]) b.box('rust', x * L, 43.4, 0, 28, 1.6, 23, { tint: pick(b, [0xa89a88, 0x7a7068]), ry: range(b, -0.06, 0.06) });
}

/** A blade before the nose of a power car, struts, plates over its glass with a slit to look through. */
function ram(b, L) {
  for (const s of SIDES) {
    b.box('rust', L / 2 + 11, 1, s * 9.5, 2.4, 22, 23, { ry: s * -0.55, rz: 0.2, tint: s > 0 ? 0xd8d0c4 : 0xa89888 });
    b.box('hazard', L / 2 + 12.4, 17, s * 9.5, 1, 4, 22, { ry: s * -0.55, rz: 0.2, cast: false });
    b.beam('metalDark', L / 2 - 4, 12, s * 11, L / 2 + 11, 9, s * 10, 2.8);
    for (let i = 0; i < 5; i++) {
      const [surf, tint] = pick(b, P.carrier.sheets);
      b.box(surf, -L * 0.36 + i * 17, range(b, 7, 11), s * 18.2, range(b, 15, 20), range(b, 20, 27), 1.6, { tint, rz: range(b, -0.05, 0.05) });
    }
  }
  b.box('rust', L / 2 - 8, 27, 0, 2, 5.4, 27, { rz: -0.52, tint: 0xb0a494 });
  b.box('metal', L / 2 - 15, 34, 0, 2, 7, 28, { rz: -0.52, tint: 0x7a7468 });
}

/** What is left of a carriage: its ribs, a bent floor, the plates hanging off it. */
function burnt(b, L) {
  bogies(b, L);
  b.box('charred', 0, 9, 0, L - 6, 5, 31);
  for (const s of SIDES) {
    for (let x = -L / 2 + 6; x < L / 2; x += 15) b.beam('charred', x, 12, s * 15.5, x + range(b, -4, 4), range(b, 24, 41), s * range(b, 9, 17), 2.4);
    for (let x = -L / 2 + 14; x < L / 2 - 8; x += 24) if (chance(b, 0.7)) b.box('charred', x, 8, s * 17, range(b, 14, 24), range(b, 10, 24), 1.6, { rz: range(b, -0.2, 0.2), rx: s * range(b, 0, 0.5) });
    b.box('rust', range(b, -30, 30), 0, s * 34, 22, 2, 15, { ry: range(b, 0, 3), rz: range(b, -0.2, 0.2), tint: 0x6a5a50 });
  }
  b.box('charred', range(b, -14, 14), 34, 0, L * 0.5, 2.4, 24, { rz: range(b, -0.12, 0.12) });
}

/** Its per-frame update (trains, lights, emitters); `haloed` adds the halos of a model to it. */
export function* buildTrains(env, haloed, trains) {
  const { ctx, slots, parent } = env, L = TRAIN.car, n = TRAIN.cars + 2, slot = slots.alloc(0, 0, 0, 30);
  const make = function* (fn) { return haloed(yield* buildModel(env, 0, slot, (b) => fn(b, L))); };
  const parts = { car: yield* make((b) => { carriage(b, L); plates(b, L); }), lit: yield* make(lights), power: yield* make((b) => { powerCar(b, L); ram(b, L); }), lamps: yield* make(headlamps), burnt: yield* make(burnt) };
  const views = [];
  for (const t of trains) {
    views.push(view(ctx, parent, parts, t, L, n));
    yield;
  }
  return (list, lightList, emitters) => views.forEach((show, i) => show(list[i], lightList, emitters));
}

function view(ctx, parent, parts, train, L, n) {
  const cars = Array.from({ length: n }, (_, i) => {
    const root = new ctx.THREE.Group(), end = i === 0 || i === n - 1, whole = parts[end ? 'power' : 'car'].clone(), shine = parts[end ? 'lamps' : 'lit'].clone(), wreck = parts.burnt.clone();
    root.add(whole, shine, wreck);
    root.rotation.order = 'YXZ';
    root.visible = wreck.visible = false;
    parent.add(root);
    const fire = { x: train.x, y: 0, z: 0, h: 36, spread: 40, smoke: i % 2 ? 1 : 0.6, fire: i % 3 ? 1 : 0 };
    return { root, whole, shine, wreck, fire, i, turn: i === 0 ? HALF_PI : -HALF_PI };
  });
  const lamp = { x: train.x, y: 0, z: 0, color: 0xf2f6ff, intensity: 1.6, distance: 1.8 }, blaze = { x: train.x, y: 0, z: 0, color: P.wreck.fireLight, intensity: 1.8, distance: 1.9, flicker: true };
  const hurt = { x: train.x, y: 0, z: 0, h: 46, spread: 26, smoke: 0, fire: 0 };
  return (t, lightList, emitters) => {
    const there = t.state !== 'away', lost = t.state === 'wreck', nose = t.y - t.half, full = (t.aboard / TRAIN.seats) * TRAIN.cars, leaving = t.state === 'out' || t.stood > TRAIN.stand * 0.6;
    for (const { root, whole, shine, wreck, fire, i, turn } of cars) {
      root.visible = there;
      if (!there) continue;
      const z = nose + (i + 0.5) * L, front = ctx.heightAt(t.x, z - L * 0.35), back = ctx.heightAt(t.x, z + L * 0.35), rise = Math.atan2(front - back, L * 0.7);
      const off = lost ? Math.sin(i * 2.7 + t.line) : 0;
      root.position.set(t.x + off * 5, (front + back) / 2 + (lost ? 0 : 3), z);
      root.rotation.set(off * 0.16, turn + off * 0.07, turn > 0 ? rise : -rise);
      whole.visible = !lost;
      wreck.visible = lost;
      shine.visible = !lost && (i === 0 ? !leaving : i === n - 1 ? leaving : full >= i - 0.4);
      if (lost) emitters.push(Object.assign(fire, { y: front, z }));
    }
    if (!there) return;
    if (lost) {
      lightList.push(Object.assign(blaze, { y: ctx.heightAt(t.x, t.y) + 40, z: t.y - t.half * 0.4 }));
      return;
    }
    const worn = 1 - t.hp / t.maxHp;
    if (worn > 0.35) emitters.push(Object.assign(hurt, { y: ctx.heightAt(t.x, t.y), z: t.y - t.half * 0.3, smoke: worn, fire: worn > 0.7 ? 1 : 0 }));
    lamp.z = leaving ? nose + n * L + 90 : nose - 90;
    lamp.y = ctx.heightAt(t.x, lamp.z) + 30;
    lightList.push(lamp);
  };
}
