import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFENCE, GAME } from '../src/config/index.ts';
import { alongGate, behindGate, besideGate } from '../src/core/world/gate.ts';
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
  return { doors, walk };
}

test('dashing from ground level cannot bypass a closed flood door', () => {
  const { doors: [door], walk } = dam();
  for (const side of [-1, 1]) {
    const from = [side * (door.half - 16), DEFENCE.barrage.deck[1] + 30];
    assert.ok(!walk(door, from, (i) => [side * (i < 45 ? 0.7 : -0.5), i % 25 === 20], 5));
  }
});

test('who jumps over the rail of the bridge is out', () => {
  const { doors: [door], walk } = dam();
  assert.ok(walk(door, [0, 60], (i) => [0, false, i % 40 < 20], 5));
});
