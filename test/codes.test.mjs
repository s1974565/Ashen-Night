// Strike codes from the key to the beacon: app/input.ts and sim/calls.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Element, installDom } from './fixtures/dom.js';
import { CONTROLS, STRIKES } from '../src/config/index.ts';
import { createWorld, stepWorld } from '../src/sim/world.ts';

const { window } = installDom();
const { createInput } = await import('../src/app/input.ts');

const DT = 1 / 60, ARROWS = Object.fromEntries(Object.entries(CONTROLS.codes).map(([code, dir]) => [dir, code]));

function cockpit() {
  window.listeners = {}; // the last cockpit is gone
  const world = createWorld(1, { seed: 3 }), canvas = new Element('canvas'), input = createInput(canvas), events = [];
  world.events.drain();
  input.setEnabled(true);
  input.state.locked = true;
  const fire = (type, event) => window.listeners[type].forEach((f) => f(event));
  const step = () => {
    const sampled = input.sample(world.player, null);
    stepWorld(world, sampled, DT);
    events.push(...world.events.drain());
  };
  const ui = {
    world, input,
    hold(code, more = {}) { fire('keydown', { code, preventDefault() {}, ...more }); },
    release(code, more = {}) { fire('keyup', { code, ...more }); },
    press(code) { ui.hold(code); ui.release(code); step(); },
    mouse(type, button = 0) { fire(type, { button }); },
    wait(seconds) { for (let t = 0; t < seconds - 1e-9; t += DT) step(); },
    enter(code) { for (const dir of code) { ui.press(ARROWS[dir]); ui.wait(0.1); } },
    count: (type) => events.filter((e) => e.type === type).length,
  };
  step();
  return ui;
}

test('movement starts and stops during IME composition with physical keys or Korean fallback keys', () => {
  const ui = cockpit();
  const movement = () => {
    const { mx, my } = ui.input.sample(ui.world.player, null);
    return [mx, my];
  };
  ui.hold('KeyW', { key: 'Process', keyCode: 229, isComposing: true });
  assert.deepEqual(movement(), [1, 0]);
  ui.release('KeyW', { key: 'w' });
  assert.deepEqual(movement(), [0, 0]);
  ui.hold('Unidentified', { key: 'ㅈ', keyCode: 229, isComposing: true });
  assert.deepEqual(movement(), [1, 0]);
  ui.release('KeyW');
  assert.deepEqual(movement(), [0, 0]);
  ui.hold('', { key: 'Process', keyCode: 87 });
  assert.equal(ui.input.sample(ui.world.player, null).mx, 1);
  ui.release('', { key: 'W' });
  assert.equal(ui.input.sample(ui.world.player, null).mx, 0);
  ui.hold('', { key: 'Process', keyCode: 229 });
  assert.equal(ui.input.sample(ui.world.player, null).mx, 0, 'a composition marker alone identifies no physical key');
});

test('a held trigger keeps shooting through a strike code without throwing the beacon', () => {
  const ui = cockpit(), { world } = ui, x = world.player.x, y = world.player.y;
  ui.hold('KeyW');
  ui.mouse('mousedown');
  ui.enter(STRIKES.barrage.code);
  assert.equal(world.call.ready, 'barrage');
  assert.ok(ui.count('shot') > 1, 'the guns go on');
  assert.ok(Math.hypot(world.player.x - x, world.player.y - y) > 0, 'the legs go on');
  assert.equal(ui.count('throw'), 0, 'the held trigger does not throw the beacon');
  ui.mouse('mouseup');
  ui.mouse('mousedown');
  ui.wait(DT);
  assert.equal(ui.count('throw'), 1);
});

test('right click leaves the beacon armed and X cancels it while an IME is active', () => {
  const ui = cockpit();
  for (const keyEvent of [
    { code: 'KeyX', key: 'Process', keyCode: 229, isComposing: true },
    { code: 'Unidentified', key: 'ㅌ', keyCode: 229, isComposing: true },
  ]) {
    ui.enter(STRIKES.barrage.code);
    ui.mouse('mousedown', 2);
    ui.mouse('mouseup', 2);
    ui.wait(DT);
    assert.equal(ui.world.call.ready, 'barrage');
    ui.hold(keyEvent.code, keyEvent);
    ui.release('KeyX');
    ui.wait(DT);
    assert.equal(ui.world.call.ready, null);
  }
  assert.equal(ui.count('throw'), 0);
});
