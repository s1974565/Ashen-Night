// The gauges of the main gun and the rockets beside the crosshair (ui/hud/loads.js): when they show, and what they say.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Element, installDom } from './fixtures/dom.js';
import { LOAD_UI, WEAPONS } from '../src/config/index.js';
import { runNow } from '../src/core/tasks.js';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';
import { createHud } from '../src/ui/hud.js';

installDom();
const DT = 1 / 60;

/** A night with this gun, the rockets or none: {p, world, step(seconds, input), look(side)} */
function seat(gun, rockets = true) {
  const world = createWorld(2, { seed: 3 }), root = new Element('div'), hud = createHud(root), p = world.player;
  world.weapon = WEAPONS[gun];
  Object.assign(p, { rounds: world.weapon.mag ?? 0, reload: 0, rocketCd: 0 });
  world.abilities[rockets ? 'add' : 'delete']('rockets');
  runNow(hud.prepare(world));
  hud.mount(world);
  const step = (seconds, input = {}) => {
    for (let t = 0; t < seconds - 1e-9; t += DT) {
      p.hp = p.maxHp;
      stepWorld(world, Object.assign(emptyInput(), { yaw: p.aim, ax: p.x, ay: p.y - 500 }, input), DT);
      world.events.drain();
      hud.update(world, { yaw: p.aim, pitch: 0 }, null);
    }
  };
  /** 'off', 'loading', 'fresh' or 'ready', and how much of the line is drawn (%). */
  const look = (side) => {
    const el = root.querySelector(`.load.${side}`), has = (c) => el.classList.contains(c);
    return [!has('on') ? 'off' : has('loads') ? 'loading' : has('fresh') ? 'fresh' : 'ready', parseFloat(el.querySelector('.fill').style.strokeDasharray)];
  };
  step(DT);
  return { p, world, step, look };
}

test('the main gun: its line shortens with the rounds, grows as it loads, is clear for a moment once loaded, then faint', () => {
  const { mag, rate, reload } = WEAPONS.autocannon, { p, step, look } = seat('autocannon');
  assert.deepEqual(look('left'), ['ready', 100], 'nothing flashes at the start');
  step(3.5 / rate, { fire: true });
  assert.deepEqual(look('left'), ['ready', Math.round((p.rounds / mag) * LOAD_UI.steps) * (100 / LOAD_UI.steps)]);
  while (!(p.reload > 0)) step(DT, { fire: true });
  assert.deepEqual(look('left'), ['loading', 0]);
  step(reload / 2);
  assert.deepEqual(look('left'), ['loading', 50]);
  while (p.reload > 0) step(DT);
  assert.deepEqual(look('left'), ['fresh', 100]);
  step(LOAD_UI.fresh + 0.1);
  assert.deepEqual(look('left'), ['ready', 100]);
});

test('the rockets are shown in the same way, by the time they take in this battle', () => {
  const { world, step, look } = seat('gatling'), cooldown = 4; // as after their last upgrade
  world.rocketCooldown = cooldown;
  assert.deepEqual(look('right'), ['ready', 100]);
  step(DT, { alt: true });
  assert.deepEqual(look('right'), ['loading', 0]);
  step(cooldown / 2);
  assert.deepEqual(look('right'), ['loading', 50]);
  step(cooldown / 2 + 0.1);
  assert.deepEqual(look('right'), ['fresh', 100]);
});

test('nothing stands there for a gun without a magazine, a mech without rockets, a pilot or a battle that is over', () => {
  const both = ({ look }) => [look('left')[0], look('right')[0]];
  assert.deepEqual(both(seat('gatling', false)), ['off', 'off']);
  const cockpit = seat('autocannon'), { p, world, step } = cockpit;
  p.mode = 'pilot';
  step(DT);
  assert.deepEqual(both(cockpit), ['off', 'off']);
  p.mode = 'mech';
  step(DT);
  assert.deepEqual(both(cockpit), ['ready', 'ready'], 'back in a mech: no flash');
  world.status = 'won';
  step(DT);
  assert.deepEqual(both(cockpit), ['off', 'off']);
});
