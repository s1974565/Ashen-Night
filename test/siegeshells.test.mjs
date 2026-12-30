// How the shells of the great guns are drawn (effects/siegeshells.js): along the barrel that fired them, on one arc, to the very place where the simulation has them burst.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFENCE, ENEMIES, FX } from '../src/config/index.js';
import { addSentry } from '../src/sim/sentries.js';
import { heightAt } from '../src/sim/terrain.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { createWorld } from '../src/sim/world.js';
import { createSiegeShells, lob, muzzleOf } from '../src/render/effects/siegeshells.js';
import { dt, watch } from './lib/battle.mjs';

/** A great gun on the plain fires at a large machine `far` off that stays where it is: {ev: its first shot, burst: where that comes down, and how long after}. */
function shot(far) {
  const w = createWorld(7, { seed: 5, giant: false }), type = 'charger';
  w.finale.over = w.gunsAwake = true;
  w.allies.length = w.sentries.length = w.enemies.length = 0;
  Object.assign(w.player, { x: 300, y: 7000 });
  addSentry(w, { ...DEFENCE.turrets.siege, hp: 8000 }, 2700, 3000, { aim: -Math.PI / 2, town: true });
  const e = Object.assign(spawnEnemy(w, type, 2800, 3000 - far), { hp: 1e9, maxHp: 1e9 }), found = { w };
  assert.ok(ENEMIES[type].mass >= DEFENCE.turrets.siege.heavy);
  for (let t = 0; t < 30 && !found.burst; t += dt) {
    Object.assign(e, { x: 2800, y: 3000 - far, vx: 0, vy: 0 });
    watch(w, dt / 2, (ev) => {
      if (ev.type === 'sentryShot' && !found.ev) Object.assign(found, { ev, at: w.time });
      if (ev.type === 'explosion' && ev.source === 'siege') found.burst ??= { x: ev.x, y: ev.y, after: w.time - found.at };
    });
  }
  return found;
}

test('a shell leaves along its barrel, falls evenly all the way, and is there when and where it bursts', () => {
  for (const far of [1400, 2400]) {
    const { w, ev, burst } = shot(far), ground = (x, y) => heightAt(w.map, x, y), from = muzzleOf(ev, ground(ev.x, ev.y)), out = {};
    const at = lob(from, { x: ev.tx, y: ground(ev.tx, ev.ty) + ev.high, z: ev.ty }, ev.delay);
    at(0, out);
    assert.deepEqual([out.x, out.y, out.z], [from.x, from.y, from.z]);
    assert.ok(Math.abs(Math.atan2(out.dy, Math.hypot(out.dx, out.dz)) - ev.pitch) < 0.03, `${out.dy} at ${ev.pitch}`);
    assert.ok(Math.abs(Math.atan2(out.dz, out.dx) - ev.aim) < 0.05);
    at(1, out);
    assert.ok(Math.hypot(out.x - burst.x, out.z - burst.y) < 1e-6 && Math.abs(burst.after - ev.delay) < 2 * dt);
  }
});

test('a shell is drawn for as long as it is on its way, whatever other guns fire', () => {
  let drawn = 0;
  const tracers = { add: () => { drawn++; }, glow: () => { drawn++; } }, world = { time: 10 }, shells = createSiegeShells({ ground: () => 0, camPos: { x: 0, y: 0, z: 0 }, tracers, world });
  const look = (time) => { drawn = 0; shells.draw(Object.assign(world, { time })); return drawn; }, ev = { kind: 'siege', side: 1, x: 0, y: 0, up: 50, aim: 0, pitch: 0.1, tx: 4600, ty: 0, high: 0, delay: 2 };
  shells.handlers.sentryShot({ ...ev, kind: 'turret' });
  assert.equal(look(10.5), 0);
  shells.handlers.sentryShot(ev);
  assert.ok(look(10.6) > 0 && look(12.4) > 0);
  assert.equal(look(12.6), 0);
});

test('a shell that flies low over the player does not fill the sky', () => {
  let head = 0;
  const tracers = { add() {}, glow: (x, y, z, size) => { head = Math.max(head, size); } }, world = { time: 0 }, camPos = { x: 2300, y: 0, z: 0 };
  const shells = createSiegeShells({ ground: () => 0, camPos, tracers, world }), { shell, most } = FX.siege;
  shells.handlers.sentryShot({ kind: 'siege', side: 1, x: 0, y: 0, up: 50, aim: 0, pitch: 0.05, tx: 4600, ty: 0, high: 0, delay: 2 });
  shells.draw(Object.assign(world, { time: 1 }));
  assert.ok(head > 0 && head < shell.head / 2 && head < 400 * most, `${head}`);
  shells.draw(Object.assign(world, { time: 1.9 }));
  assert.equal(head, shell.head);
});
