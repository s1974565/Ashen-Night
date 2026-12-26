// Strike codes from the key to the beacon: app/input.js and sim/calls.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Element, installDom } from './fixtures/dom.js';
import { CONTROLS, STRIKES, STRIKE_RULES } from '../src/config/index.js';
import { runNow } from '../src/core/tasks.js';
import { createWorld, stepWorld } from '../src/sim/world.js';
import { createHud } from '../src/ui/hud.js';

const { body, window } = installDom();
globalThis.requestAnimationFrame = () => 0;
const { createInput } = await import('../src/app/input.js');

const DT = 1 / 60, ARROWS = Object.fromEntries(Object.entries(CONTROLS.codes).map(([code, dir]) => [dir, code]));
const ENTRY = STRIKE_RULES.entry;

/** A night with nothing in it, played through the real input: press(code), hold(code), release(code), wait(seconds). */
function cockpit(mission = 2) {
  window.listeners = {}; // the last cockpit is gone
  const world = createWorld(mission, { seed: 3 }), canvas = new Element('canvas'), input = createInput(canvas), events = [];
  const root = new Element('div'), hud = createHud(root);
  body.replaceChildren(root);
  runNow(hud.prepare(world));
  hud.mount(world);
  world.events.drain();
  input.setEnabled(true);
  input.state.locked = true;
  const fire = (type, event) => window.listeners[type].forEach((f) => f(event));
  let prevented = 0;
  const step = () => {
    const sampled = input.sample(world.player, null);
    world.player.hp = world.player.maxHp;
    stepWorld(world, sampled, DT);
    for (const ev of world.events.drain()) { events.push(ev); hud.handleEvent(ev); }
    hud.update(world, sampled, () => ({ x: 0, y: 0, visible: false }));
  };
  const ui = {
    world, root, events, input,
    hold(code, more = {}) { fire('keydown', { code, preventDefault() { prevented++; }, ...more }); },
    release(code) { fire('keyup', { code }); },
    press(code) { ui.hold(code); ui.release(code); step(); },
    mouse(type, button = 0) { fire(type, { button }); },
    wait(seconds) { for (let t = 0; t < seconds - 1e-9; t += DT) step(); },
    enter(code, gap = 0.1) { for (const dir of code) { ui.press(ARROWS[dir]); ui.wait(gap); } },
    count: (type) => events.filter((e) => e.type === type).length,
    slot: (id) => root.querySelectorAll('.strike').find((el) => el.querySelector('.nm').textContent === STRIKES[id].name),
    get prevented() { return prevented; },
  };
  step();
  return ui;
}

test('no control needs or takes a key that browsers combine into shortcuts', () => {
  const codes = Object.values(CONTROLS).flatMap((v) => (typeof v === 'object' ? JSON.stringify(v).match(/"\w+"/g) : [])).join();
  assert.doesNotMatch(codes, /Control|Alt|Meta/);
});

test('arrow keys alone call a strike from the first second, while walking and shooting', () => {
  const ui = cockpit(1), { world } = ui, x = world.player.x, y = world.player.y;
  ui.hold('KeyW');
  ui.mouse('mousedown');
  ui.enter(STRIKES.barrage.code);
  assert.equal(world.call.ready, 'barrage');
  assert.ok(world.time < 1);
  assert.ok(ui.count('shot') > 1, 'the guns go on');
  assert.ok(Math.hypot(world.player.x - x, world.player.y - y) > 20, 'the legs go on');
  assert.equal(ui.count('throw'), 0, 'the held trigger does not throw the beacon');
  ui.mouse('mouseup');
  ui.mouse('mousedown');
  ui.wait(DT);
  assert.equal(ui.count('throw'), 1);
});

test('a slow code is finished; one left alone lapses', () => {
  const ui = cockpit(), { call } = ui.world;
  ui.enter(STRIKES.barrage.code, ENTRY.patience - 0.1);
  assert.equal(call.ready, 'barrage');
  ui.press('KeyX');
  assert.equal(call.ready, null);
  ui.enter(['D', 'U']);
  ui.wait(ENTRY.patience);
  assert.equal(call.entered.length, 0);
  assert.equal(ui.count('codeFail'), 0);
});

test('X drops a part-entered code', () => {
  const ui = cockpit(), { call } = ui.world;
  ui.enter(['D', 'U']);
  assert.equal(call.entered.length, 2);
  ui.press('KeyX');
  assert.equal(call.entered.length, 0);
  assert.equal(ui.count('codeCancel'), 1);
  ui.press('KeyX');
  assert.equal(ui.count('codeCancel'), 1, 'nothing left to cancel');
});

test('a wrong arrow counts as the first of the next try when typing goes on, and is forgotten after a pause', () => {
  const quick = cockpit();
  quick.enter(['D', 'U', ...STRIKES.squad.code]); // D U + U: wrong, but the squad's code begins with it
  assert.equal(quick.world.call.ready, 'squad');
  assert.equal(quick.count('codeFail'), 1);

  const slow = cockpit();
  slow.enter(['D', 'U', 'D']); // wrong; the player sees it and starts again
  slow.wait(ENTRY.retry);
  slow.enter(STRIKES.barrage.code);
  assert.equal(slow.world.call.ready, 'barrage');
  assert.equal(slow.count('codeFail'), 1);
});

test('an ejected pilot whose gauge is full sees the code of the drop', () => {
  const ui = cockpit();
  Object.assign(ui.world.player, { mode: 'pilot', recall: 1 });
  ui.wait(DT);
  assert.ok(ui.slot('mechdrop'));
  ui.enter(STRIKES.mechdrop.code);
  assert.equal(ui.world.call.ready, 'mechdrop');
});
