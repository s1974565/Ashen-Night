// The radio: what teaches is said once in the whole game, and what reports does not repeat itself or talk all the time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/dom.js';
import { RADIO_RATE } from '../src/config/presentation/ui.ts';
import { createWorld } from '../src/sim/world.ts';
import { T, TABLES } from '../src/text/index.ts';
import { RADIO_TIMES, SPEAKERS, eventLine, firstSeenLesson, lessonAt } from '../src/story/radio.ts';
import { goalEvents } from '../src/ui/hud/events/goals.ts';
import { createRadio } from '../src/ui/hud/radio.ts';
import { isTaught, setTaught, teachAgain } from '../src/ui/taught.ts';

installDom();

/** A radio on a night of its own, whose clock the test moves: {radio, world, heard: every line so far, wait(s)}. */
function listen(night = 2) {
  const world = createWorld(night, { seed: 3 }), heard = [];
  world.opening = null;
  world.time = 40; // past the first timed lines
  const radio = createRadio(world), known = new Set(), look = () => {
    for (const el of radio.el.querySelectorAll('.msg')) if (!known.has(el)) { known.add(el); heard.push(el.querySelector('b').nextSibling?.textContent ?? el.childNodes[1].textContent); }
  };
  const wait = (s) => { for (let t = 0; t < s; t += 0.5) { world.time += 0.5; radio.update([]); look(); } };
  wait(30);
  heard.length = 0;
  return { radio, world, heard, wait, look };
}

test('a lesson is said once, whatever is played after it, until the settings bring it back', () => {
  teachAgain();
  const words = T.radio.events.allySpawn[1], count = ({ radio, heard, wait }) => {
    radio.once('allySpawn');
    radio.once('allySpawn');
    wait(8);
    return heard.filter((line) => line === words).length;
  };
  assert.equal(count(listen()), 1);
  assert.equal(count(listen()), 0, 'on the next night');
  assert.equal(count(listen(5)), 0, 'on another one');
  teachAgain();
  assert.equal(count(listen()), 1);
});

test('a lesson that was given up before it was said is not learnt', () => {
  teachAgain();
  const { radio, world } = listen();
  radio.once('evacDone'); // the radio is taken
  radio.once('emp');
  assert.ok(!isTaught('emp'));
  world.time += RADIO_RATE.read.patience + 10;
  radio.update([]);
  assert.ok(!isTaught('emp'), 'it waited too long');
});

test('the enemies are introduced once', () => {
  teachAgain();
  setTaught(firstSeenLesson('beetle'));
  const { radio, heard, wait } = listen();
  radio.firstSeen('beetle');
  radio.firstSeen('charger');
  wait(10);
  assert.deepEqual(heard, [T.radio.firstSeen.charger[1]]);
});

test('a reaction is said once a night, and what answers the player takes turns', () => {
  teachAgain();
  const { radio, world, heard, wait } = listen(6), at = { x: world.player.x, y: world.player.y };
  for (let i = 0; i < 6; i++) {
    radio.react('shieldDown', at);
    wait(120);
  }
  assert.equal(heard.filter((text) => text === T.radio.react.shieldDown[0][1]).length, 1);
  for (const { radio: { react } } of Object.values(TABLES)) {
    for (const [type, rate] of Object.entries(RADIO_RATE)) if (rate.atOnce === true) assert.ok(react[type].length > 1, type);
  }
});

test('of what the own fire hits the radio speaks once a night, whomever it was', () => {
  const { radio, world, wait } = listen(), at = { x: world.player.x, y: world.player.y };
  const said = ['ownSelf', 'strikeHitPeople', 'ownSite', 'strikeHitCrew', 'ownSelf'].filter((type) => {
    wait(60);
    return radio.react(type, at, { vars: { name: '' } });
  });
  assert.deepEqual(said, ['ownSelf']);
});

test('what may break in is said, however much the radio had to say', () => {
  teachAgain();
  const { radio, world, heard, look } = listen(), at = { x: world.player.x, y: world.player.y };
  for (let i = 0; i < 4; i++) {
    assert.ok(radio.react('strikeOff', at));
    world.time += 5;
    look();
  }
  assert.equal(heard.length, 4);
});

test('while Echo sings nobody speaks but who answers the player or has something that cannot wait, and what waited before is dropped', () => {
  teachAgain();
  const { radio, world, heard, wait } = listen(7), at = { x: world.player.x, y: world.player.y }, { lastStand, lullaby, lullabyCharge, lullabyEnd, stillComing } = T.radio.eventsAtLast;
  radio.once('lastStand');
  radio.once('lullaby');
  radio.rest(40);
  for (let i = 0; i < 12; i++) {
    assert.ok(!radio.react('plantHit', at));
    wait(1);
  }
  assert.ok(radio.react('strikeOff', at));
  wait(6);
  radio.once('lullabyCharge');
  radio.once('stillComing');
  wait(20);
  assert.deepEqual([heard[0], heard[1], ...heard.slice(3)], [lastStand[0][1], lullaby[1], ...lullabyCharge.map(([, words]) => words)]);
  radio.once('lullabyEnd');
  wait(30);
  assert.deepEqual(heard.slice(5), lullabyEnd.map(([, words]) => words), `${stillComing[0][1]} was out of date`);
});

test('every lesson stands at a line that both languages have', () => {
  for (const { radio } of Object.values(TABLES)) {
    for (const key of ['events.bounce', 'events.colossusBounce', 'events.rocketBounce', 'timed.6.1', 'timed.breach.1', 'react.zone.city']) {
      assert.ok(lessonAt(key), key);
      assert.ok(key.split('.').reduce((node, part) => node?.[part], radio), key);
    }
  }
  assert.equal(lessonAt('events.dawn'), undefined);
});

test('dawn selects at most one message for the mission outcome', () => {
  const said = ({ missionId, works = null, hp = 1 }) => {
    const keys = ['dawn'], on = goalEvents({ world: { missionId, works, structures: [{ hp }] }, banner() {}, radio: { once: (key) => keys.push(key) } });
    on.dawn({});
    const lines = keys.map((key) => eventLine(missionId, key)).filter(Boolean);
    assert.ok(lines.length <= 1, `night ${missionId}: ${lines.length} lines`);
    return lines[0]?.flat()[1]; // the first of them, where more than one speaks
  };
  const until = [said({ missionId: 1 }), said({ missionId: 2 }), said({ missionId: 2, works: {} }), said({ missionId: 2, hp: 0 }), said({ missionId: 4 }), said({ missionId: 7 })];
  const done = [said({ missionId: 5 }), said({ missionId: 6 })];
  assert.ok([...until, ...done].every(Boolean));
  assert.notEqual(until[1], until[2]);
  assert.equal(said({ missionId: 2, works: {}, hp: 0 }), said({ missionId: 2, hp: 0 }));
  assert.equal(said({ missionId: 3 }), undefined);
});

test('each further tank for the breakthrough is news again, two at once are one', () => {
  const { radio, heard, wait } = listen(6), [[, words]] = T.radio.react.allyTank;
  for (let i = 0; i < 3; i++) {
    radio.react('allyTank', {});
    radio.react('allyTank', {});
    wait(60);
  }
  assert.equal(heard.filter((line) => line === words).length, 3);
});

test('localized radio lines have valid speakers, matching roles and scheduled cues', () => {
  function speakers(node) {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node) && typeof node[1] === 'string' && node.length === 2) {
      const [speaker, words] = node;
      assert.ok(Object.hasOwn(SPEAKERS, speaker) && words.trim(), speaker);
      return speaker;
    }
    return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, speakers(value)]));
  }
  const expected = speakers(T.radio);
  for (const { radio } of Object.values(TABLES)) {
    assert.deepEqual(speakers(radio), expected);
    for (const [night, times] of Object.entries(RADIO_TIMES)) assert.equal(radio.timed[night].length, times.length, night);
  }
});
