// By thrusters: the second jump of a mech (ABILITIES.airJump) and the leaps of a pilot on foot (PLAYER.pilot.jump), what they get over and what stops them at any height.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ABILITIES, GAME, PLAYER, RAMPART as R } from '../src/config/index.ts';
import { behindGate, besideGate } from '../src/core/world/gate.ts';
import { NORTH } from '../src/core/math.ts';
import { inFlight } from '../src/sim/player.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const DT = GAME.fixedDt, { leaps: LEAPS } = PLAYER.pilot.jump;

function night(id, seed = 3) {
  const w = createWorld(id, { seed });
  stepWorld(w, emptyInput(), DT);
  w.abilities.add('airJump');
  return w;
}
const place = (w, x, y, mode = 'mech') => Object.assign(w.player, { mode, x, y, z: 0, vx: 0, vy: 0, vz: 0, air: false, perch: null, boosted: false, jumpT: 0, dashT: 0, thrusts: LEAPS, radius: PLAYER[mode].radius, maxHp: 100, hp: 100 });
/** One step with nobody else about, on the way `to` [x, y]; returns what happened. */
function step(w, to = [0, 0], jump = false) {
  const p = w.player;
  w.enemies.length = 0;
  Object.assign(p, { hp: p.maxHp, iframes: 9 });
  stepWorld(w, { ...emptyInput(), mx: to[0], my: to[1], jump, ax: p.x + (to[0] || 1) * 500, ay: p.y + to[1] * 500 }, DT);
  return w.events.drain();
}

test('from the foot of every flood door a mech gets back up onto its bridge: a jump and the thrusters, at once, at the top or on the way down', () => {
  const w = night(4), p = w.player;
  for (const gate of w.structures.filter((s) => s.door)) {
    Object.assign(gate, { open: false, hp: 1e9 });
    const into = [-Math.sin(gate.rot), Math.cos(gate.rot)];
    for (const u of [-0.9, 0, 0.9]) for (const v of [-40, -130]) for (const at of [140, 0, -90]) {
      place(w, ...besideGate(gate, u * gate.half, v));
      step(w, into, true);
      for (let t = 0; t < 4 && p.air; t += DT) step(w, into, !p.boosted && p.vz < at);
      assert.ok(behindGate(gate, p.x, p.y) > 0, `${gate.name}, ${u} along it, ${-v} before it, at ${at} up`);
    }
  }
});

test('a pilot on foot has five leaps, from the ground or in the air, and has them all again with the feet down', () => {
  const w = night(1), p = w.player;
  for (let round = 0; round < 2; round++) {
    if (!round) place(w, p.x, p.y, 'pilot');
    p.vx = p.vy = 0;
    const { x, y } = p;
    let n = 0, top = 0;
    step(w, [0, 0], true);
    assert.ok(inFlight(p) && p.thrusts === LEAPS - 1 && Math.hypot(p.x - x, p.y - y) < 1, 'straight up, unless a way is held');
    for (let t = 0; t < 9 && p.air; t += DT) {
      n += step(w, [1, 0], p.vz < 0).filter((ev) => ev.type === 'jump').length;
      top = Math.max(top, p.z);
    }
    assert.equal(n, LEAPS - 1);
    assert.ok(!inFlight(p) && p.thrusts === LEAPS && top > 100, `${top} high`);
  }
});

test('neither gets over the outer wall of Reedwater while it is whole, or over the cliffs where the land ends', () => {
  const w = night(1, 7), p = w.player, { arena, map } = w, [mx, my] = [R.middle[0] * arena.w, R.middle[1] * arena.h];
  w.rampart.flood.length = 0;
  const cliff = map.obstacles.filter((o) => o.kind === 'cliff').reduce((a, b) => (a.height < b.height ? a : b));
  for (const mode of ['mech', 'pilot']) {
    const a = NORTH + 3 * R.outer.each;
    place(w, mx + Math.cos(a) * (R.outer.r - 60), my + Math.sin(a) * (R.outer.r - 60), mode);
    for (let t = 0; t < 7; t += DT) step(w, [Math.cos(a), Math.sin(a)], !p.air || p.vz < 20);
    assert.ok(Math.hypot(p.x - mx, p.y - my) < R.outer.r + 60, `${mode} over the wall`);
    place(w, cliff.x, cliff.y, mode);
    Object.assign(p, { z: cliff.height + 5, air: true, x: p.x + (cliff.x < arena.w / 2 ? 1 : -1) * (cliff.r + 40) });
    const into = [cliff.x < arena.w / 2 ? -1 : 1, 0];
    for (let t = 0; t < 3; t += DT) {
      step(w, into, p.vz < 20);
      assert.ok(Math.hypot(p.x - cliff.x, p.y - cliff.y) > cliff.r && p.perch !== cliff, `${mode} over a cliff`);
    }
  }
});

test('a tree snaps under a mech that comes down on it', () => {
  const w = night(1), p = w.player, tree = w.map.obstacles.find((o) => o.kind === 'tree');
  place(w, tree.x, tree.y);
  Object.assign(p, { z: tree.height + 20, air: true });
  for (let t = 0; t < 2 && p.air; t += DT) step(w);
  assert.ok(tree.dead && p.z < 30 && ABILITIES.airJump.rise > 1);
});
