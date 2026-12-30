// The gauges of the main gun and the rockets beside the crosshair (ui/hud/loads.js): when they show, and what they say.
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Element, installDom } from './fixtures/dom.js';
import { LOAD_UI, WEAPONS } from '../src/config/index.js';
import { runNow } from '../src/core/tasks.js';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';
import { isQuiet } from '../src/sim/director.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { createHud } from '../src/ui/hud.js';
import { createTutorial } from '../src/ui/hud/tutorial.js';
import { isTaught, setTaught, teachAgain } from '../src/ui/taught.js';
import { T } from '../src/text/index.js';

installDom();
const DT = 1 / 60;

/** A night with this gun: {p, world, step(seconds, input), look(side)} */
function seat(gun) {
  const world = createWorld(2, { seed: 3 }), root = new Element('div'), hud = createHud(root), p = world.player;
  world.weapon = WEAPONS[gun];
  Object.assign(p, { rounds: world.weapon.mag ?? 0, reload: 0, rocketCd: 0 });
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
  const { mag, rate, reload } = WEAPONS.scatter, { p, step, look } = seat('scatter');
  assert.deepEqual(look('left'), ['ready', 100], 'nothing flashes at the start');
  step(2.5 / rate, { fire: true });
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

test('nothing stands there for a gun without a magazine, a pilot or a battle that is over', () => {
  const both = ({ look }) => [look('left')[0], look('right')[0]];
  assert.equal(both(seat('gatling'))[0], 'off');
  const cockpit = seat('scatter'), { p, world, step } = cockpit;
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

test('how to fire the rockets is told when the first large one is near, before the other lessons of the first night, until the first salvo and never again', () => {
  const world = createWorld(1, { seed: 3 }), p = world.player, rocket = T.radio.rocketHint, words = (html) => html.replace(/<[^>]*>/g, ''), tick = (hints) => { world.time += 1; hints.update(emptyInput(), p.aim); };
  p.mode = 'mech';
  let hints = createTutorial(world);
  tick(hints);
  assert.equal(hints.el.textContent, words(T.radio.tutorial[0]));
  spawnEnemy(world, 'mite', p.x, p.y - 400);
  tick(hints);
  assert.notEqual(hints.el.textContent, words(rocket));
  spawnEnemy(world, 'beetle', p.x, p.y - 900);
  tick(hints);
  assert.equal(hints.el.textContent, words(rocket));
  hints.handleEvent({ type: 'rocketSalvo' });
  tick(hints);
  assert.equal(hints.el.textContent, words(T.radio.tutorial[0]));
  hints = createTutorial(world);
  tick(hints);
  assert.notEqual(hints.el.textContent, words(rocket));
});

test('a hint that comes late is there long enough to be read, and only then counts as told', () => {
  teachAgain();
  setTaught('rockets');
  const world = createWorld(1, { seed: 3 }), p = world.player, hints = createTutorial(world), words = (html) => html.replace(/<[^>]*>/g, ''), said = () => hints.el.textContent;
  const tick = (t, input = emptyInput(), yaw = p.aim) => { world.time = t; hints.update(input, yaw); };
  p.mode = 'mech';
  for (const t of [1, 40]) tick(t);
  assert.equal(said(), words(T.radio.tutorial[0]), 'whoever has not moved yet is still told how');
  hints.handleEvent({ type: 'shot' });
  tick(41, { ...emptyInput(), mx: 1 }, p.aim + 1);
  for (const t of [42, 45]) tick(t);
  assert.equal(said(), words(T.radio.tutorial[1]));
  assert.ok(!isTaught('tutorial.1'));
  tick(48);
  assert.equal(said(), words(T.radio.tutorial[2]));
  assert.ok(isTaught('tutorial.1'));
});

test('both gauges stay while one waits for the carrier in the quiet, for the gun and the rockets still fire', () => {
  const { world, step, look } = seat('scatter');
  world.after = { at: world.time, still: 1e6, calm: true };
  step(DT);
  assert.ok(isQuiet(world));
  assert.notEqual(look('left')[0], 'off');
  assert.notEqual(look('right')[0], 'off');
  const [, stepsBack] = /#hud\.rest :is\(([^)]*)\) \{ opacity: 0; \}/.exec(fs.readFileSync(new URL('../src/ui/page.html', import.meta.url), 'utf8'));
  assert.doesNotMatch(stepsBack, /hud-loads|hud-xhair/);
});
