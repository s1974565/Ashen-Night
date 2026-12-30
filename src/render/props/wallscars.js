// A wall that shows where it was hurt (obstacle.scars, sim/terrain/destruction.js): each third of it is a body with its own slot and four parts with one each, which come off as it wears (event
// plateFalls): one half of its armour, the brow, the other half, and at last a piece out of its crest. Behind them are torn steel, black concrete and bare iron, there from the start and hidden
// until then, so nothing is built while the battle runs. What still stands chars and cracks with the harm of its own third.
import { VISUALS } from '../../config/index.js';
import { clamp, lerp } from '../../core/math.js';
import { MODE, SETTLED } from './patterns.js';
import { DEEP, PLATE, WORN, outline, run } from './wallprofile.js';
import { pick, range } from './parts.js';

const PARTS = 4, OUT = 11, LEAN = 0.385, IRON = 0x9c8578, S = VISUALS.wallScars;

/** Slots that the walls among `list` need besides their own. */
export const scarSlots = (list) => list.reduce((n, o) => n + (o.scars?.length ?? 0) * (PARTS + 1), 0);

/** The slots of a wall's thirds: [{body, parts, off (how many have come off), foot, top ([x, y, z] where it stands and where it smokes)}]. What has come off before the scene was made is gone. */
export function scarsOf(slots, o, base, H) {
  const alloc = () => slots.alloc(o.x, base, o.y, H);
  return o.off.map((off) => {
    const body = alloc(), parts = Array.from({ length: PARTS }, alloc);
    for (const s of parts.slice(0, off)) slots.collapse(s, MODE.crumble, 0, 0, SETTLED, 0);
    return { body, parts, off, foot: null, top: null };
  });
}

/** What the plates hide at x, w wide: iron up and across the slope of the body, burnt patches on it. face(y): how far out the body is at that height; the plates lie closer to it the higher up. */
function innards(b, x, w, H, face) {
  const under = (v) => face(H * v) - lerp(3, -0.4, v / 0.58);
  for (const u of [-0.4, -0.15, 0.12, 0.38]) b.beam('rust', x + u * w, 2, under(0.01), x + (u + range(b, -0.05, 0.05)) * w, H * 0.58, under(0.58), 3, { cast: false, tint: IRON });
  for (const v of [0.16, 0.33, 0.49]) b.beam('rust', x - w * 0.47, H * (v + range(b, -0.03, 0.03)), under(v) + 0.4, x + w * 0.47, H * (v + range(b, -0.03, 0.03)), under(v) + 0.4, 2.4, { cast: false, tint: IRON });
  for (let i = 0; i < 3; i++) {
    const v = range(b, 0.14, 0.4), s = w * range(b, 0.25, 0.42);
    b.box('charred', x + range(b, -0.25, 0.25) * w, H * v - s / 2, face(H * v) - 0.2, s, s, 1, { rx: LEAN, cast: false });
  }
}

/** The core of the wall under its crest from y0 to y1, w wide with its face at z: black concrete, broken casts in it, and bars that stick out of them. */
function bite(b, x, w, y0, y1, z) {
  b.box('panel', x, y0, z + 1, w, y1 - y0, 2, { tint: 0x5e5850 });
  for (let i = 0; i < 7; i++) {
    const s = range(b, 9, 19);
    b.box('panel', x + ((i + 0.5) / 7 - 0.5) * w * 0.92, y1 - s - range(b, 0, 20), z + 2, s * 1.4, s, 11, { rx: range(b, -0.25, 0.25), rz: range(b, -0.4, 0.4), tint: pick(b, WORN), cast: false });
  }
  for (let i = 0; i < 7; i++) {
    const u = x + range(b, -0.44, 0.44) * w, y = range(b, y1 - 30, y1 - 8);
    b.beam('rust', u, y0 + range(b, 2, 12), z - 0.6, u + range(b, -7, 7), y, z - range(b, 1, 6), 1.8, { cast: false, tint: IRON });
  }
}

/**
 * One third at x, w wide, in its slots, `OUT` before the ground that the wall holds up. grow, up: of a rib (outline), whose armour is in one plate; lamps: draws what goes with its brow.
 */
export const clad = (b, third, x, w, T, H, foot, o) => b.sub(0, 0, -OUT, 0, () => cladThird(b, third, x, w, T, H, foot, o));

function cladThird(b, third, x, w, T, H, foot, { grow = 0, up = 0, tint, lamps } = {}) {
  const { body, parts } = third, { body: core, brow, glacis, sill } = outline(T, H, foot, grow, up), top = H + up, edge = sill - 3, face = (y) => -T - foot + ((foot - 12) * (y + 16)) / (edge + 16);
  const wide = w + (grow ? -3 : 0.5), low = H * 0.58, z = -T - 13;
  b.as(body, () => {
    run(b, 'metalDark', core, x, wide, { tint: DEEP });
    innards(b, x, w, H, face);
    bite(b, x, wide, low, top - 7, z);
  });
  b.as(parts[3], () => b.box('metalDark', x, low - 4, z - 3, wide, top - 42 - low, 3, { tint: DEEP }));
  const plate = (part, at, wideOf) => b.as(part, () => run(b, 'armour', glacis, at, wideOf, { tint: tint ?? pick(b, PLATE) }));
  if (grow) plate(parts[2], x, w);
  else for (const s of [-1, 1]) plate(parts[1 + s], x + (s * w) / 4, w / 2 - 2);
  b.as(parts[1], () => {
    run(b, 'armour', brow, x, w + (grow ? 4 : -2), { tint: pick(b, PLATE) });
    if (lamps) return lamps();
    b.box('coolGlow', x, sill + 4, z - 6, w - 10, 1.8, 3, { glow: 1.2, cast: false });
    b.box('warmGlow', x, sill - 3, z - 5.4, w * 0.34, 4.5, 2, { glow: 1.4, cast: false });
  });
  stand(b, third, x, T, H, foot);
}

const stand = (b, third, x, T, H, foot) => Object.assign(third, { foot: b.toWorld(x, -4, -T - foot), top: b.toWorld(x, H * S.smoke, -T - 14) });

/** The double door of steel between the ribs of a gate, `gate` half its width: ledges on either leaf, the beam over them, and the upper part of the leaves. */
export function cladGate(b, third, gate, T, H, foot) {
  const { body, parts } = third, step = H * 0.58;
  b.as(body, () => {
    for (const s of [-1, 1]) {
      b.box('metal', (s * gate) / 2, -12, -14, gate - 1.5, step + 12, 30, { tint: PLATE[2] });
      b.box('charred', s * gate * 0.5, H * range(b, 0.1, 0.3), -29.4, gate * 0.6, H * 0.24, 1, { cast: false });
    }
    bite(b, 0, 2 * gate - 4, step - 4, H - 24, -28);
  });
  b.as(parts[3], () => { for (const s of [-1, 1]) b.box('metal', (s * gate) / 2, step, -16, gate - 1.5, H - 22 - step, 32, { tint: PLATE[2] }); });
  for (const s of [-1, 1]) {
    b.as(parts[1 + s], () => {
      b.box('metal', (s * gate) / 2, -10, -31, gate - 6, H * 0.8, 4, { tint: PLATE[1] });
      for (const y of [0.12, 0.36, 0.6]) b.box('metalDark', (s * gate) / 2, H * y, -35, gate - 8, 14, 6, { tint: DEEP, cast: false });
      for (const u of [-0.3, 0.3]) b.box('metalDark', (s * gate) / 2 + u * gate, 0, -36, 7, H - 34, 5, { tint: DEEP, cast: false });
      b.box('allyGlow', s * 5, 26, -39, 2, H * 0.5, 1, { cast: false });
    });
  }
  b.as(parts[1], () => {
    run(b, 'metal', outline(T, H, foot, 2).brow, 0, 2 * gate + 4, { tint: PLATE[0] });
    b.box('hazard', 0, H - 34, -T - 27, 2 * gate, 7, 2, { cast: false });
    b.box('coolGlow', 0, H - 40, -T - 18, 2 * gate - 12, 2, 2, { glow: 1.1, cast: false });
  });
  stand(b, third, 0, T, H, foot);
}

/** Runs fn(slot) for all that is left of a record: its own slot and, on such a wall, that of every part still on it. */
export function eachSlot({ slot, thirds }, fn) {
  fn(slot);
  for (const { body, parts, off } of thirds ?? []) for (const s of [body, ...parts.slice(off)]) fn(s);
}

/** Chars and cracks each third by its own harm. */
export function showScars({ o, thirds }, slots, time) {
  thirds.forEach((third, i) => {
    const d = clamp(o.scars[i] * S.char, 0, 1), was = third.shown ?? 0;
    if (d - was < S.step) return;
    third.shown = d;
    for (const s of [third.body, ...third.parts.slice(third.off)]) {
      slots.setDamage(s, d);
      slots.hit(s, time, Math.min(1, (d - was) * S.flash));
    }
  });
}

/** A part comes off (event plateFalls): armour tips over outward and lies at the foot for a while, what was higher up comes down in pieces. */
export function shed({ thirds, down }, slots, { third, part, aim }, time) {
  const t = thirds?.[third];
  if (!t || down || part < t.off) return;
  const slot = t.parts[part], { tip, crumble } = S;
  t.off = part + 1;
  if (part % 2) return slots.collapse(slot, MODE.crumble, time, aim, crumble.dur, crumble.tilt);
  slots.pivot(slot, ...t.foot);
  slots.collapse(slot, MODE.topple, time, aim, tip.dur, 0, tip.lies);
}

/** Where it smokes: from its worst third. */
export function wound({ o, thirds }) {
  const [x, y, z] = thirds[o.scars.indexOf(Math.max(...o.scars))].top;
  return { x, y, z };
}
