// No click on a trigger is lost: app/input.ts, sim/player/guns.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Element, installDom } from './fixtures/dom.js';
import { WEAPONS } from '../src/config/index.ts';
import { createWorld, stepWorld } from '../src/sim/world.ts';

const { window } = installDom(), document = globalThis.document;
const { createInput } = await import('../src/app/input.ts');
const DT = 1 / 60, LEFT = 0, RIGHT = 2;

function seat() {
  window.listeners = {};
  const world = createWorld(3, { seed: 3 }), input = createInput(new Element('canvas')), n = {}, p = world.player;
  world.weapon = WEAPONS.scatter;
  Object.assign(p, { mode: 'mech', rounds: world.weapon.mag ?? 0 });
  input.setEnabled(true);
  input.state.locked = true;
  const fire = (type, event) => window.listeners[type].forEach((f) => f(event));
  const ui = {
    world, input, fire, count: (type) => n[type] ?? 0,
    wait(seconds) {
      for (let t = 0; t < seconds - 1e-9; t += DT) {
        stepWorld(world, input.sample(p, null), DT);
        for (const { type } of world.events.drain()) n[type] = (n[type] ?? 0) + 1;
      }
    },
    down: (button) => fire('mousedown', { button }),
    up: (button) => fire('mouseup', { button }),
    click(button) { ui.down(button); ui.up(button); },
  };
  ui.wait(DT);
  return ui;
}

test('a click that begins and ends between two steps fires one shot and one salvo', () => {
  const ui = seat();
  ui.click(LEFT);
  ui.click(RIGHT);
  ui.wait(2 * DT);
  assert.deepEqual([ui.count('shot'), ui.count('rocketSalvo')], [1, 1]);
});

test('the throw consumes exactly one click', () => {
  const quick = seat();
  quick.world.call.ready = 'barrage';
  quick.click(LEFT);
  quick.wait(DT);
  quick.click(LEFT);
  quick.wait(DT);
  assert.deepEqual([quick.count('throw'), quick.count('shot')], [1, 1]);
});

test('a click is forgotten with the pointer: nothing fires as the seat is taken again', () => {
  const ui = seat();
  ui.down(LEFT);
  ui.down(RIGHT);
  document.pointerLockElement = null;
  (document.listeners?.pointerlockchange ?? window.listeners.pointerlockchange ?? []).forEach((f) => f());
  ui.fire('blur');
  ui.input.state.locked = true;
  ui.wait(2 * DT);
  assert.deepEqual([ui.count('shot'), ui.count('rocketSalvo')], [0, 0]);
});
