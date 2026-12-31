// By thrusters: the second jump of a mech (ABILITIES.airJump) and the leaps of a pilot on foot (PLAYER.pilot.jump), what they get over and what stops them at any height.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME, PLAYER, RAMPART as R } from '../src/config/index.ts';
import { NORTH } from '../src/core/math.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const DT = GAME.fixedDt, { leaps: LEAPS } = PLAYER.pilot.jump;

function night(id, seed = 3) {
  const w = createWorld(id, { seed, abilities: ['airJump'] });
  stepWorld(w, emptyInput(), DT);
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

test('air boost enables exactly one midair jump', () => {
  for (const enabled of [false, true]) {
    const world = createWorld(1, { seed: 3, abilities: enabled ? ['airJump'] : [] });
    step(world);
    const jump = () => step(world, [0, 0], true).find(event => event.type === 'jump');
    assert.equal(jump().boost, false);
    assert.equal(jump()?.boost, enabled ? true : undefined);
    assert.equal(jump(), undefined);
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
