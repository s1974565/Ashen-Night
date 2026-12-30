// Which labels in the world are read: what the night is about always, the player's side from near by or under the crosshair, and none over another.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TURRETS } from '../src/config/index.ts';
import { LABEL_UI } from '../src/config/presentation/ui.ts';
import { callSentry } from '../src/sim/sentries.ts';
import { createWorld } from '../src/sim/world.ts';
import { eventLine } from '../src/story/radio.ts';
import { T } from '../src/text/index.ts';
import { pickLabels } from '../src/ui/hud/labels.ts';
import { createMarkers } from '../src/ui/hud/markers.ts';
import { createTargets } from '../src/ui/hud/targets.ts';
import { installDom } from './fixtures/dom.js';
import { swarmEvents } from '../src/ui/hud/events/swarm.ts';

const W = 1600, H = 900;
const spot = (t, d, x, y = 300, more = {}) => ({ t: { label: 'gun', bar: null, icon: null, quiet: false, aimed: false, dot: false, urgent: false, strong: false, ...t }, d, x, y, foot: y + 60, off: false, seen: false, box: {}, ...more });
const read = (...spots) => { pickLabels(spots, W, H); return spots.map((s) => s.read); };
const gun = { quiet: true, bar: 1 }, far = LABEL_UI.near + 100;

test('a gun of the player\'s side is read from near by or under the crosshair, what the night is about from anywhere', () => {
  assert.deepEqual(read(spot(gun, 300, 200), spot(gun, far, 500), spot({}, 4000, 800)), [true, false, true]);
  assert.deepEqual(read(spot(gun, far, W / 2, H / 2 - 30)), [true]);
  assert.deepEqual(read(spot(gun, LABEL_UI.aimed + 1, W / 2, H / 2 - 30)), [false]);
  assert.deepEqual(read(spot({ ...gun, aimed: true }, 200, 300)), [false], 'an ally only under it');
  assert.deepEqual(read(spot(gun, far, W / 2 + 9, H / 2 - 30), spot(gun, far, W / 2 - 4, H / 2 - 30)), [false, true], 'the one it is on the most');
  assert.deepEqual(read(spot(gun, LABEL_UI.near + 10, 300, 300, { seen: true })), [true], 'one that is read stays a little longer');
});

test('of two over one another the weightier is read, then the nearer; never more than a few of the player\'s side', () => {
  assert.deepEqual(read(spot({}, 100, 400), spot({ urgent: true }, 900, 410)), [false, true]);
  assert.deepEqual(read(spot(gun, 100, 400), spot({}, 900, 410)), [false, true]);
  assert.deepEqual(read(spot({}, 500, 400), spot({}, 300, 410), spot({}, 900, 900)), [false, true, true]);
  const row = Array.from({ length: 8 }, (_, i) => spot(gun, 100 + i * 10, 100 + i * 180));
  assert.equal(read(...row).filter(Boolean).length, LABEL_UI.most);
});

test('no label lies on the lines of the gun and the rockets beside the crosshair, but the larger one of where to go', () => {
  const x = W / 2 + 140;
  assert.deepEqual(read(spot({}, 500, x, H / 2 + 30), spot({ urgent: true }, 500, W - x, H / 2 + 30), spot({}, 500, x, H / 2 - 120)), [false, false, true]);
  assert.deepEqual(read(spot({ strong: true }, 500, x, H / 2 + 30)), [true]);
});

test('on the wall of the first night every label has its words, and the shelter is read from afar', () => {
  const world = createWorld(1, { seed: 3 }), targets = createTargets(world);
  targets.update();
  const shown = targets.list.filter((t) => t.marker);
  assert.ok(shown.some((t) => t.kind === 'post' && t.quiet) && shown.some((t) => t.kind === 'ally' && t.quiet));
  assert.ok(shown.every((t) => !/undefined|NaN/.test(t.label)));
  assert.ok(shown.some((t) => t.kind === 'site' && !t.quiet));
});

test('a turret the player called is a dot from afar, and its words fade in as one comes near', () => {
  installDom();
  const world = createWorld('skirmish', { seed: 3 }), p = world.player, layer = document.createElement('div'), marks = createMarkers(layer);
  Object.assign(world, { sentries: [], allies: [], pickups: [], sides: [], bases: [], garrisons: [], enemies: [] });
  const s = callSentry(world, TURRETS.gun, p.x + far, p.y, 0), targets = createTargets(world);
  const plain = () => {
    world.time += 0.1;
    targets.update();
    marks.update(world, 0, (x, y, h) => ({ x: 400, y: 400 - h, visible: true }), W, H, targets.list.filter((t) => t.kind === 'turret'));
    const [el] = layer.childNodes;
    assert.ok(el.classList.contains('dot') && el.style.display !== 'none');
    return +el.style['--s'];
  };
  assert.equal(plain(), 0);
  s.x = p.x + LABEL_UI.near / 2;
  const seen = Array.from({ length: 4 }, plain);
  assert.ok(seen[0] > 0 && seen[0] < 1 && seen[3] === 1, seen.join());
});

test('an assault has its name, and until it breaks loose the seconds; how many come is not said', () => {
  const world = createWorld('skirmish', { seed: 3 }), targets = createTargets(world), { player: p } = world;
  const label = (phase) => {
    world.assault = { x: p.x, y: p.y - 2000, a: -Math.PI / 2, n: 1163, t: 11.4, phase, form: {} };
    world.time += 1;
    targets.update();
    return targets.list.find((t) => t.kind === 'assault').label;
  };
  assert.deepEqual([label('warn'), label('pour')], [`${T.hud.marks.pack} · ${T.hud.seconds(12)}`, T.hud.marks.pack]);
});

test('nothing says that a machine or a giant is on its way, but for the radio on the nights whose story has a giant; the waves of free play have their number', () => {
  const said = [], { wave, titanWarn } = swarmEvents({ banner: (text) => said.push(text) });
  for (const spawn of ['charger', 'colossus', 'massif']) wave({ spawn, count: 3 });
  assert.ok(!said.length && !titanWarn, said.join());
  wave({ n: 4 });
  assert.deepEqual(said, [T.hud.events.wave(4)]);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 'skirmish'].filter((id) => eventLine(id, 'titanWarn')), [4, 6, 7]);
});
