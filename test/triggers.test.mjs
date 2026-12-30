// No click on a trigger is lost: app/input.js, sim/player/triggers.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Element, installDom } from './fixtures/dom.js';
import { CONTROLS, PLAYER, STRIKES, STRIKE_RULES, WEAPONS } from '../src/config/index.js';
import { createWorld, stepWorld } from '../src/sim/world.js';

const { window } = installDom(), document = globalThis.document;
const { createInput } = await import('../src/app/input.js');
const DT = 1 / 60, LEFT = 0, RIGHT = 2;

/** A mech on a night, played with the mouse: {p, world, count(event type), wait(seconds), down, up, click (button)}. */
function seat(gun = 'scatter', night = 3) {
  window.listeners = {};
  const world = createWorld(night, { seed: 3 }), input = createInput(new Element('canvas')), n = {}, p = world.player;
  world.weapon = WEAPONS[gun];
  Object.assign(p, { mode: 'mech', rounds: world.weapon.mag ?? 0 });
  input.setEnabled(true);
  input.state.locked = true;
  const fire = (type, event) => window.listeners[type].forEach((f) => f(event));
  const ui = {
    p, world, input, fire, count: (type) => n[type] ?? 0,
    wait(seconds) {
      for (let t = 0; t < seconds - 1e-9; t += DT) {
        p.hp = p.maxHp;
        stepWorld(world, input.sample(p, null), DT);
        for (const { type } of world.events.drain()) n[type] = (n[type] ?? 0) + 1;
      }
    },
    down: (button) => fire('mousedown', { button }),
    up: (button) => fire('mouseup', { button }),
    click(button) { ui.down(button); ui.up(button); },
    arm() { for (const dir of STRIKES.barrage.code) fire('keydown', { code: Object.keys(CONTROLS.codes).find((code) => CONTROLS.codes[code] === dir), preventDefault() {} }); ui.wait(DT); assert.equal(world.call.ready, 'barrage'); },
  };
  ui.wait(DT);
  return ui;
}

test('a click that begins and ends between two steps fires one shot and one salvo', () => {
  const ui = seat();
  ui.click(LEFT);
  ui.click(RIGHT);
  ui.wait(1);
  assert.deepEqual([ui.count('shot'), ui.count('rocketSalvo')], [1, 1]);
});

test('a click just before the weapon is ready still counts, one long before does not', () => {
  for (const [early, fires] of [[PLAYER.click * 0.7, 1], [PLAYER.click * 2, 0]]) {
    const ui = seat();
    Object.assign(ui.p, { rounds: 0, reload: early, rocketCd: early });
    ui.click(LEFT);
    ui.click(RIGHT);
    ui.wait(1);
    assert.deepEqual([ui.count('shot'), ui.count('rocketSalvo')], [fires, fires], `${early} s early`);
  }
});

test('a click just before the feet are down fires as the mech is there', () => {
  const ui = seat();
  ui.p.mode = 'dropping';
  ui.click(LEFT);
  ui.click(RIGHT);
  ui.wait(PLAYER.click / 2);
  assert.equal(ui.count('shot'), 0);
  ui.p.mode = 'mech';
  ui.wait(0.5);
  assert.deepEqual([ui.count('shot'), ui.count('rocketSalvo')], [1, 1]);
});

test('a held trigger fires as often as the gun can and stops with the button', () => {
  const ui = seat('gatling'), { rate } = WEAPONS.gatling;
  ui.down(LEFT);
  ui.wait(1);
  const shots = ui.count('shot');
  assert.ok(Math.abs(shots - rate * ui.world.cannonRateMult) <= 1, `${shots} shots`);
  ui.up(LEFT);
  ui.wait(1);
  assert.equal(ui.count('shot'), shots);
});

test('the click that throws a beacon fires nothing; held on, the gun goes on, and the next click counts at once', () => {
  const short = seat();
  short.arm();
  short.down(LEFT);
  short.wait(0.12);
  short.up(LEFT);
  short.wait(0.5);
  assert.deepEqual([short.count('throw'), short.count('shot')], [1, 0]);

  const asked = seat('scatter', 2); // people stand there: the strike asks for a second throw
  asked.arm();
  asked.click(LEFT);
  asked.wait(0.5);
  assert.deepEqual([asked.world.call.ready, asked.count('throw'), asked.count('shot')], ['barrage', 0, 0]);

  const held = seat();
  held.arm();
  held.down(LEFT);
  held.wait(STRIKE_RULES.spent + 0.1);
  assert.deepEqual([held.count('throw'), held.count('shot') > 0], [1, true]);

  const quick = seat();
  quick.arm();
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
  ui.wait(0.5);
  assert.deepEqual([ui.count('shot'), ui.count('rocketSalvo')], [0, 0]);
});
