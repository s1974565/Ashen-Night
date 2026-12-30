// Strike codes from the key to the beacon: app/input.ts and sim/calls.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Element, installDom } from './fixtures/dom.js';
import { CONTROLS, STRIKES, STRIKE_RULES } from '../src/config/index.ts';
import { runNow } from '../src/core/tasks.ts';
import { createWorld, stepWorld } from '../src/sim/world.ts';
import { createHud } from '../src/ui/hud.ts';

const { body, window } = installDom();
globalThis.requestAnimationFrame = () => 0;
const { createInput } = await import('../src/app/input.ts');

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
    release(code, more = {}) { fire('keyup', { code, ...more }); },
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

test('movement follows physical keys through IME composition and an input language change', () => {
  const ui = cockpit(1);
  const movement = () => {
    const { mx, my } = ui.input.sample(ui.world.player, null);
    return [mx, my];
  };
  ui.hold('KeyW', { key: 'Process', keyCode: 229, isComposing: true });
  assert.deepEqual(movement(), [1, 0]);
  ui.hold('KeyD', { key: 'ㅇ', keyCode: 229, isComposing: true });
  const [forward, right] = movement();
  assert.ok(forward === right && forward > 0.7);
  ui.release('KeyW', { key: 'w' });
  assert.deepEqual(movement(), [0, 1]);
  ui.release('KeyD', { key: 'в' });
  assert.deepEqual(movement(), [0, 0]);
  ui.hold('KeyZ', { key: 'w' });
  assert.deepEqual(movement(), [0, 0], 'the printed letter must not override the physical key');
});

test('missing physical codes can still move and stop on Korean and legacy keyboard events', () => {
  const ui = cockpit(1);
  for (const [key, axis, direction, code] of [
    ['ㅈ', 'mx', 1, 'KeyW'], ['ㅁ', 'my', -1, 'KeyA'], ['ㄴ', 'mx', -1, 'KeyS'], ['ㅇ', 'my', 1, 'KeyD'],
  ]) {
    ui.hold('Unidentified', { key, keyCode: 229, isComposing: true });
    assert.equal(ui.input.sample(ui.world.player, null)[axis], direction);
    ui.release(code);
    assert.equal(ui.input.sample(ui.world.player, null)[axis], 0);
  }
  ui.hold('', { key: 'Process', keyCode: 87 });
  assert.equal(ui.input.sample(ui.world.player, null).mx, 1);
  ui.release('', { key: 'W' });
  assert.equal(ui.input.sample(ui.world.player, null).mx, 0);
  ui.hold('KeyW', { key: 'Process', keyCode: 229, repeat: true });
  assert.equal(ui.input.sample(ui.world.player, null).mx, 1);
  ui.release('Unidentified', { keyCode: 87 });
  assert.equal(ui.input.sample(ui.world.player, null).mx, 0);
  ui.hold('', { key: 'Process', keyCode: 229 });
  assert.equal(ui.input.sample(ui.world.player, null).mx, 0, 'a composition marker alone identifies no physical key');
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

test('right click leaves the beacon armed and X cancels it while an IME is active', () => {
  const ui = cockpit(1);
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
  assert.equal(ui.count('codeCancel'), 2);
  assert.equal(ui.count('throw'), 0);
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

test('a pilot without a mech is told to call one, large and with its arrows, until it is thrown; the next loss as well', () => {
  const ui = cockpit(), { world } = ui, { player: p } = world, told = () => [ui.root.querySelector('.hud-tray').classList.contains('mech'), ui.root.querySelector('.mech-call').classList.contains('on')];
  ui.wait(DT);
  assert.deepEqual([...told(), !!ui.slot('mechdrop')], [false, false, false]);
  for (let loss = 1; loss <= 3; loss++) {
    Object.assign(p, { mode: 'pilot' });
    ui.wait(2 * DT);
    assert.ok(ui.slot('mechdrop'), `loss ${loss}: at once`);
    assert.deepEqual(told(), [true, true]);
    ui.enter(STRIKES.mechdrop.code);
    assert.equal(world.call.ready, 'mechdrop');
    assert.deepEqual(told(), [true, false], 'the caption of the throw stands there now');
    ui.mouse('mousedown');
    ui.wait(2 * DT);
    ui.mouse('mouseup');
    assert.ok(world.mechPending);
    assert.deepEqual([...told(), !!ui.slot('mechdrop')], [false, false, false]);
    Object.assign(p, { mode: 'mech' }); // aboard again
    world.beacons.length = 0;
    world.mechPending = false;
  }
});
