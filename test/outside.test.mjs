// Nobody gets out through a line of flood doors on foot (sim/sites.ts heldAtDoor, sim/worldgen/doors.ts, sim/player/slope.ts): from rock to rock, however they rub and dash along it; over the rail one jumps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME } from '../src/config/index.ts';
import { alongGate, behindGate, besideGate } from '../src/core/world/gate.ts';
import { createRng } from '../src/core/rng.ts';
import { deckOf, heightAt } from '../src/sim/terrain.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

/** The dam with nobody about, its doors down for good; walk(door, from [u, v, z], way(i): [rad off straight ahead, dash, jump], s): does the player get out there? */
function dam() {
  const w = createWorld(4, { seed: 7 }), p = w.player, doors = w.structures.filter((s) => s.door);
  for (const s of doors) deckOf(w.map, s).whole = true;
  const walk = (s, from, way, seconds) => {
    const [x, y] = besideGate(s, from[0], from[1]), top = deckOf(w.map, s).top;
    Object.assign(p, { x, y, vx: 0, vy: 0, vz: 0, z: from[2] ?? 0, air: !!from[2], mode: 'mech', dashT: 0, dashCd: 0, perch: null });
    for (let i = 0; i < seconds / GAME.fixedDt; i++) {
      const [off, dash, jump] = way(i), a = s.rot - Math.PI / 2 + off, mx = Math.cos(a), my = Math.sin(a);
      p.hp = p.maxHp;
      for (const d of doors) Object.assign(d, { hp: d.maxHp, open: false });
      w.enemies.length = w.hazards.length = 0;
      w.held += GAME.fixedDt;
      stepWorld(w, { ...emptyInput(), mx, my, ax: p.x + mx * 300, ay: p.y + my * 300, dash: !!dash, jump: !!jump }, GAME.fixedDt);
      w.events.drain();
      const v = behindGate(s, p.x, p.y);
      if (v < -40 && v > -400 && Math.abs(alongGate(s, p.x, p.y)) < s.half + 300 && heightAt(w.map, p.x, p.y) < top - 130) return true;
    }
    return false;
  };
  return { doors, walk, isGully: (s, u, v) => heightAt(w.map, ...besideGate(s, u, v)) < deckOf(w.map, s).top };
}

test('rubbing and dashing along a line of doors from the inside gets nobody out, not over the bridge, the abutments, the hills or the rock beside them', () => {
  const { doors, walk } = dam(), rng = createRng(11);
  for (const s of doors) for (let n = 0; n < 40; n++) {
    let off = 0, dashes = false;
    const from = [(rng.chance(0.5) ? 1 : -1) * (s.half + rng.range(-30, 90)), rng.range(25, 85)];
    assert.ok(!walk(s, from, (i) => {
      if (i % 40 === 0) { off = rng.chance(0.45) ? Math.PI + rng.range(-1.2, 1.2) : rng.range(-1.5, 1.5); dashes = rng.chance(0.5); }
      return [off, dashes && i % 20 === 0];
    }, 12), `${s.name} from ${from.map(Math.round)}`);
  }
});

test('who has come down on the abutment behind the bridge is no higher over the bridge than anybody else there', () => {
  const { doors, walk } = dam();
  for (const s of doors) for (const side of [-1, 1]) for (const turn of [30, 45, 60]) {
    assert.ok(!walk(s, [side * (s.half - 16), 101, 160], (i) => [side * (i < turn ? 0.7 : -0.5), i % 25 === 20], 5), `${s.name} ${side} ${turn}`);
  }
});

test('from the gully between the hill and the rock before it there is no way round the end of the wing wall', () => {
  const { doors, walk, isGully } = dam();
  for (const s of doors) for (const side of [-1, 1]) for (const [u, v] of [[215, -45], [230, -40], [165, -45], [185, -48]]) {
    if (isGully(s, side * (s.half + u), v)) assert.ok(!walk(s, [side * (s.half + u), v, 70], (i) => [i < 100 ? -side * (Math.PI / 2 + (i % 50 < 25 ? 0.3 : -0.3)) : 0, i % 25 === 0], 4), `${s.name} ${side} ${u}`);
  }
});

test('no dash gets anybody up a face that is too steep to walk', () => {
  const { doors, walk } = dam(), last = doors.at(-1);
  for (const off of [0.1, 0.35, 0.6]) assert.ok(!walk(last, [-452, 202], (i) => [off, i % 60 === 2], 12));
});

test('who jumps over the rail of the bridge is out', () => {
  const { doors, walk } = dam();
  assert.ok(doors.every((s) => walk(s, [0, 60], (i) => [0, false, i % 40 < 20], 5)));
});
