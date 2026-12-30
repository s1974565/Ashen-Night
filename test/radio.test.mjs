// The radio: what teaches is said once in the whole game, and what reports does not repeat itself or talk all the time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/dom.js';
import { RADIO_RATE } from '../src/config/ui.js';
import { createWorld } from '../src/sim/world.js';
import { T, TABLES } from '../src/text/index.js';
import { eventLine, firstSeenLesson, lessonAt } from '../src/story/radio.js';
import { goalEvents } from '../src/ui/hud/events/goals.js';
import { createRadio } from '../src/ui/hud/radio.js';
import { isTaught, setTaught, teachAgain } from '../src/ui/taught.js';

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

test('in the thick of it the radio is formal in Korean: only 다라, 메아리 and the signals out of the ash speak otherwise', () => {
  (function look(node) {
    if (Array.isArray(node) && typeof node[1] === 'string') {
      if (['moru', 'crane'].includes(node[0])) for (const end of node[1].matchAll(/([가-힣]+)[.!?]/g)) assert.ok(!/요$/.test(end[1]) || /군요$/.test(end[1]), node[1]);
    } else if (node && typeof node === 'object') Object.values(node).forEach(look);
  })(TABLES.ko.radio);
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

test('the first colossus and the first massif are called by their names as soon as they are seen', () => {
  for (const { enemies, radio } of Object.values(TABLES)) {
    for (const [lines, { name }] of [[radio.eventsAtNight1.giantSeen, enemies.colossus], [radio.eventsAtNight4.titanWarn, enemies.massif]]) assert.ok(lines.some(([, words]) => words.includes(name)), name);
  }
});

test('each night ends in words of its own; the sun is spoken of where a night lasts until dawn, not where it ends with its work', () => {
  const said = ({ missionId, works = null, hp = 1 }) => {
    const keys = ['dawn'], on = goalEvents({ world: { missionId, works, structures: [{ hp }] }, banner() {}, radio: { once: (key) => keys.push(key) } });
    on.dawn({});
    const lines = keys.map((key) => eventLine(missionId, key)).filter(Boolean);
    assert.ok(lines.length <= 1, `night ${missionId}: ${lines.length} lines`);
    return lines[0]?.flat()[1]; // the first of them, where more than one speaks
  };
  const until = [said({ missionId: 1 }), said({ missionId: 2 }), said({ missionId: 2, works: {} }), said({ missionId: 2, hp: 0 }), said({ missionId: 4 }), said({ missionId: 7 })];
  const done = [said({ missionId: 5 }), said({ missionId: 6 })];
  assert.equal(new Set([...until, ...done]).size, until.length + done.length);
  assert.ok(until.every((words) => /해 (뜬|떴)/.test(words)) && done.every((words) => !/해 (뜬|떴)/.test(words)));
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

test('whoever a matter belongs to speaks of it, in every language', async () => {
  const [ko, en] = (await Promise.all(['ko', 'en'].map((l) => import(`../src/text/${l}/radio.js`)))).map((m) => m.default);
  const speakers = (node) => (Array.isArray(node) && typeof node[1] === 'string' && node.length === 2 ? node[0] : node && typeof node === 'object' ? Object.fromEntries(Object.entries(node).map(([k, v]) => [k, speakers(v)])) : null);
  assert.deepEqual(speakers(en), speakers(ko));
  const stages = new Set(['lineFall', 'lineBreak', 'shieldFed']); // one line for each line or wall, or one after another from each of them, not wordings of one thing
  for (const [kind, lines] of Object.entries(ko.react)) {
    if (!Array.isArray(lines) || stages.has(kind)) continue;
    const who = new Set(lines.map(([id]) => id));
    assert.equal(who.size, 1, `${kind} is said by ${[...who]}`);
    if (kind.startsWith('strikeDenied')) assert.ok(who.has('crane'), kind);
  }
  for (const [type, [who]] of Object.entries(ko.firstSeen)) assert.equal(who, 'moru', type);
});

test('a refused strike says why and that it is called off, always in the same words; only a squad that finds no room is no strike', async () => {
  const { react } = (await import('../src/text/ko/radio.js')).default;
  for (const [kind, lines] of Object.entries(react)) if (kind.startsWith('strikeDenied') && kind !== 'strikeDeniedFull') for (const [, words] of lines) assert.match(words, /니다\. 폭격을 취소합니다\.$/, kind);
});
