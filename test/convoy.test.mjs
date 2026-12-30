// The evacuation (sim/director/convoy.ts): a road that is shut by heaps from the start; the column follows the player and stops well short of the next heap; the bases beside a stretch send what
// comes there; the escort goes with the column; a carrier that is lost leaves the way free, and the night is lost with the last.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONVOY, DAWN, ENEMIES, PROPS, STORY_EFFECTS, STRIKES } from '../src/config/index.ts';
import { NAV } from '../src/config/world/maps.ts';
import { killEnemy } from '../src/sim/combat.ts';
import { convoyLeft } from '../src/sim/director.ts';
import { convoyStage } from '../src/sim/director/convoy.ts';
import { onRoad } from '../src/sim/director/convoy/road.ts';
import { breakDawn } from '../src/sim/director/dawn.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { overlapsObstacle, reachable } from '../src/sim/terrain.ts';
import { createWorld } from '../src/sim/world.ts';
import { eventLine } from '../src/story/radio.ts';
import { goalEvents } from '../src/ui/hud/events/goals.ts';
import { watch } from './lib/battle.mjs';

const { drive: D } = CONVOY;

/** The night without the swarm, but for what stands on the road and beside it. */
function quiet(opts) {
  const w = createWorld(5, { seed: 3, ...opts });
  w.mods.spawnMult = 0;
  return w;
}
const kill = (w, of) => { for (const e of of) killEnemy(w, e, 'player'); };
const heaps = (w, block = w.convoy.blocks[w.convoy.index]) => block?.heaps.filter((e) => !e.dead) ?? [];
/** Watch with the player so far before the first carrier along the road, and whatever the swarm sends gone at once. */
function ride(w, seconds, see = () => {}, ahead = D.follow.far) {
  return watch(w, seconds, (ev) => {
    const { road, lead } = w.convoy, { x, y, hx, hy } = onRoad(road, Math.min(road.end, lead + ahead));
    Object.assign(w.player, { x: x - hy * 90, y: y + hx * 90, vx: 0, vy: 0, hp: w.player.maxHp });
    for (const e of w.enemies) if (!e.dead && !ENEMIES[e.type].static) killEnemy(w, e, 'env');
    return see(ev);
  });
}
const until = (w, type, most = 80) => { let got = null; ride(w, most, (ev) => { if (ev.type === type) got = ev; return !!got; }); assert.ok(got, `${type} within ${most} s`); return got; };

test('the road runs over land to the far border, shut from the start; there is a way on foot to every heap and every base', () => {
  for (const seed of [1, 2, 3]) {
    const w = createWorld(5, { seed }), { mark, cols } = reachable(w.map), { road, blocks } = w.convoy, there = ({ x, y }) => mark[Math.floor(y / NAV.cell) * cols + Math.floor(x / NAV.cell)];
    assert.ok(road.end > w.arena.w, `seed ${seed}: it winds`);
    assert.equal(blocks.length, CONVOY.blocks.length);
    for (const { heaps: lying, wrecks, name } of blocks) {
      assert.ok(lying.every((e) => !e.dead && there(e) && Math.abs(Math.hypot(e.x - onRoad(road, e.s).x, e.y - onRoad(road, e.s).y)) < 30), `seed ${seed}: ${name}`);
      assert.ok(wrecks.every((of) => of.length > 5), `seed ${seed}: ${name} has its wrecks`);
    }
    assert.equal(w.bases.length, CONVOY.bases.length);
    assert.ok(w.bases.every(there), `seed ${seed}: bases`);
    assert.deepEqual(blocks.map((b) => b.at), blocks.map((b) => b.at).toSorted((a, b) => a - b));
  }
});

test('the column drives at speed, close together, and stops outside of a barrage on the heap before it; it goes on when the last one of the block falls', () => {
  const w = quiet(), { barrage } = STRIKES;
  let fastest = 0;
  ride(w, 80, (ev) => { fastest = Math.max(fastest, w.trucks[0].v); return ev.type === 'convoyHalt'; });
  assert.ok(fastest > D.speed * 0.9 && fastest <= D.speed, `${fastest}`);
  ride(w, 17);
  const [first] = w.trucks, [heap] = heaps(w);
  assert.ok(w.trucks.every((t) => t.v < 4), 'all of them stand');
  assert.ok(heap.s - first.s >= CONVOY.halt - 2 && heap.s - first.s < CONVOY.halt + CONVOY.near && CONVOY.halt > barrage.spread + barrage.splash + PROPS.carrier.L / 2);
  assert.ok(first.s - w.trucks.at(-1).s < D.gap * w.trucks.length, 'a short column');
  for (const [i, a] of w.trucks.entries()) for (const b of w.trucks.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > PROPS.carrier.L + 20, `daylight between ${a.n} and ${b.n}`);
  kill(w, heaps(w));
  assert.equal(until(w, 'convoyGo', 2).halted, true);
  ride(w, 8);
  assert.ok(first.v > D.speed * 0.5 && w.convoy.index === 1);
});

test('it keeps its distance behind the player: at speed while they are far ahead, a crawl beside them, hardly any behind, but never quite still', () => {
  const speed = (ahead) => {
    const w = quiet();
    kill(w, w.convoy.blocks.flatMap((b) => b.heaps));
    ride(w, 45);
    ride(w, 10, undefined, ahead);
    return w.trucks[0].v / D.speed;
  };
  const [far, beside, behind] = [D.follow.far, 0, -2600].map(speed);
  assert.ok(far > 0.75 && beside < D.follow.home + 0.05 && beside > 0.5, `${far} ${beside}`);
  assert.ok(behind > 0 && behind < beside, `${behind}`);
});

test('blocks can be broken in any order, before the column is there: then it drives through without a halt, and has its help all the same', () => {
  const w = quiet(), { blocks } = w.convoy, seen = [];
  kill(w, heaps(w, blocks[1]));
  ride(w, 1, (ev) => { if (ev.type === 'convoyGo') seen.push(ev); });
  assert.deepEqual(seen.map((ev) => [ev.index, ev.halted, ev.left]), [[1, false, CONVOY.blocks.length - 1]]);
  assert.equal(w.convoy.index, 0);
  kill(w, heaps(w));
  ride(w, 45, (ev) => { if (ev.type === 'convoyHalt') seen.push(ev); });
  assert.equal(seen.length, 1, 'no halt at the first two');
  assert.ok(w.convoy.index === 2 && blocks.slice(0, 2).every((b) => b.relieved));
});

test('past the last block they drive out one by one, and the night is won', () => {
  const w = quiet(), safe = [];
  const expected = w.trucks.map((_, index) => index + 1);
  ride(w, 420, (ev) => {
    if (w.convoy.phase === 'halt') kill(w, heaps(w));
    if (ev.type === 'truckSafe') safe.push(ev.n);
    return !!w.dawn;
  });
  assert.deepEqual(safe, expected);
  assert.ok(w.dawn && w.convoy.index === CONVOY.blocks.length);
});

test('with some of them through and the last one lost, the escort goes on with the player', () => {
  const w = quiet(), escort = () => w.allies.filter((a) => a.mode === 'escort' && !a.dead).length;
  until(w, 'truck');
  const [first, ...others] = w.trucks;
  first.s = w.convoy.road.end;
  until(w, 'truckSafe', 1);
  assert.ok(escort() > 0);
  for (const t of others) t.hp = 0;
  until(w, 'truckLost', 1);
  ride(w, 0.1);
  assert.equal(w.status, 'running');
  assert.equal(escort(), 0);
});

test('one that a strike has driven off the road finds back to it, next to the border as well', () => {
  const w = quiet({ mods: { trucks: 1 } }), [t] = w.trucks, { road, blocks } = w.convoy;
  kill(w, blocks.flatMap((b) => b.heaps));
  until(w, 'truck');
  for (const [left, lat, turn] of [[30, -57, 1.2], [60, 150, 0], [120, 300, -1.2], [1500, -300, 1.2]]) {
    const { x, y, hx, hy } = onRoad(road, road.end - left, lat);
    Object.assign(t, { state: 'driving', x, y, s: road.end - left, lat, heading: Math.atan2(hy, hx) + turn, v: 0, flee: { phase: 'wait', plan: null, think: 0, stuck: 0 } });
    ride(w, 60, () => !t.flee || t.state === 'arrived');
    assert.ok(!t.flee || t.state === 'arrived', `${left} before the border, ${lat} beside the road: ${Math.round(t.s - road.end)}, ${Math.round(t.lat)}`);
  }
});

test('a heap that goes up takes the swarm and everything that lay around it along, and nobody on our side; nothing is left in the way of the carriers', () => {
  const w = quiet(), [block] = w.convoy.blocks, [heap] = block.heaps, wrecks = [...block.wrecks[0]], crowd = [];
  ride(w, 1);
  for (let i = 0; i < 5; i++) crowd.push(spawnEnemy(w, 'mite', heap.x + 120, heap.y + i * 24, { walked: true }));
  watch(w, 0.05);
  const ally = w.allies[0];
  Object.assign(ally, { x: heap.x - 130, y: heap.y });
  const { hp } = ally;
  kill(w, [heap]);
  watch(w, 0.05);
  assert.ok(wrecks.length > 5 && wrecks.every((o) => o.dead));
  const rubble = w.map.rubble.filter((r) => wrecks.some((o) => o.x === r.x && o.y === r.y)), aside = ({ x, y }) => Math.abs((y - heap.y) * Math.cos(heap.facing) - (x - heap.x) * Math.sin(heap.facing));
  assert.ok(rubble.some((r) => r.swept) && rubble.every((r) => r.swept || aside(r) > PROPS.carrier.W * 2), 'no map and no picture shows rubble on the road');
  assert.ok(crowd.every((e) => e.dead));
  assert.ok(ally.hp >= hp - 40);
  for (let s = heap.s - 300; s <= heap.s + 300; s += 10) {
    const { x, y } = onRoad(w.convoy.road, s);
    assert.ok(!overlapsObstacle(w.map, x, y, PROPS.carrier.W), `${Math.round(s - heap.s)} from its middle`);
  }
});

test('however soon a block falls, as many assaults come as belong to it: those it has not seen follow on the road', () => {
  for (const early of [true, false]) {
    const w = createWorld(5, { seed: 3 }), [block] = w.convoy.blocks, { waves } = CONVOY.stages[0].halt;
    if (early) kill(w, block.heaps);
    let sent = 0;
    ride(w, 75, (ev) => {
      if (ev.type === 'assault' && ev.phase === 'pour') sent++;
      if (ev.type === 'convoyHalt') return kill(w, block.heaps); // the moment they stand
    });
    assert.ok(sent >= waves, `${sent}`);
    assert.deepEqual(w.convoy.owed, []);
  }
});

test('what comes at a stretch climbs out at the bases beside it; with the last of them it is far less, nothing large, and told once', () => {
  const w = createWorld(5, { seed: 3 }), at = (leg) => w.bases.filter((_, i) => CONVOY.bases[i].feeds.includes(leg)), seen = [], from = [];
  const see = (ev) => { if (ev.type === 'legQuiet' || ev.type === 'roadBase') seen.push(ev.type); if (ev.type === 'pack') from.push(ev); };
  ride(w, 30, see, 0);
  const full = convoyStage(w), near = (p) => at(0).some((b) => Math.hypot(b.x - p.x, b.y - p.y) < 60);
  assert.deepEqual(seen, ['roadBase']);
  assert.ok(from.filter(near).length >= from.length * 0.4, `${from.filter(near).length} of ${from.length}`);
  assert.ok(full.assault || full.rate > 20);
  kill(w, at(0).map((b) => b.core));
  from.length = 0;
  ride(w, 12, see, 0);
  const alone = convoyStage(w);
  assert.ok(Math.abs(alone.rate / full.rate - CONVOY.alone) < 0.01 && !alone.assault && !alone.big);
  assert.deepEqual(seen, ['roadBase', 'legQuiet']);
  assert.ok(!from.some(near));
});

test('one that is lost rolls off the road and the others pass; with the last of them the night is lost', () => {
  const w = quiet();
  until(w, 'truck');
  ride(w, 6);
  const [first, second] = w.trucks;
  first.hp = 0;
  until(w, 'truckLost', 1);
  ride(w, 5);
  assert.ok(first.state === 'lost' && Math.abs(first.lat) > 40 && first.gun.dead);
  assert.ok(second.s > first.s && w.status === 'running');
  assert.equal(convoyLeft(w).length, 5);
  for (const t of w.trucks) t.hp = 0;
  watch(w, 1);
  assert.equal(w.status, 'lost');
});

test('the escort keeps to the column, more of it at every halt; it stays with them', () => {
  const w = quiet(), companions = () => w.allies.filter((a) => a.mode === 'escort' && !a.dead);
  const before = companions().length;
  assert.ok(before >= 10, `${before}`);
  until(w, 'convoyHalt');
  ride(w, 6);
  assert.ok(companions().length > before);
  kill(w, heaps(w));
  ride(w, 9);
  const { mid } = w.convoy, near = companions().filter((a) => Math.hypot(a.x - mid.x, a.y - mid.y) < 760).length;
  assert.ok(mid.v > D.speed * 0.5 && near > companions().length * 0.7, `${near} of ${companions().length}`);
});

test('no supply station comes with a block, held up before it or not: that is a strike of the player\'s own', () => {
  const w = quiet(), given = () => w.pickups.length;
  until(w, 'convoyHalt');
  ride(w, 6);
  assert.equal(given(), 0);
  kill(w, heaps(w));
  kill(w, w.convoy.blocks[1].heaps);
  ride(w, 6);
  assert.equal(given(), 0);
});

test('as the day breaks nobody has to walk back over the map: what is left far behind withers', () => {
  const w = quiet(), { mid } = w.convoy;
  Object.assign(w.player, { x: mid.x, y: mid.y });
  const near = spawnEnemy(w, 'mite', mid.x + 700, mid.y), far = spawnEnemy(w, 'mite', mid.x + DAWN.reach + 300, mid.y);
  breakDawn(w);
  assert.deepEqual([near.dead, far.dead], [false, true]);
});

test('a longer column: more swarm in proportion, daylight between all of them on every bend, pressed and escorted from end to end', () => {
  const usual = createWorld(5, { seed: 3 }), w = createWorld(5, { seed: 3, mods: { trucks: STORY_EFFECTS.stationLost.trucks } }), { trucks, convoy } = w;
  assert.ok(trucks.length > usual.trucks.length && w.spawnMult > usual.spawnMult && w.spawnMult < 1.3);
  assert.ok(trucks.every((t) => t.s > 0 && t.x > 0) && trucks[0].s < convoy.blocks[0].at - CONVOY.halt, 'all of them on the map, before the first heap');
  let nearest = Infinity, longest = 0, steps = 0, covered = 0;
  const packs = [];
  watch(w, 45, (ev) => {
    const { mid } = convoy;
    Object.assign(w.player, { x: mid.x - mid.hy * 90, y: mid.y + mid.hx * 90, vx: 0, vy: 0 });
    for (const [i, t] of trucks.entries()) if (i && t.state === 'driving') nearest = Math.min(nearest, Math.hypot(t.x - trucks[i - 1].x, t.y - trucks[i - 1].y));
    longest = Math.max(longest, convoy.length);
    if (ev.type === 'pack') packs.push(ev);
    const along = w.allies.filter((a) => a.mode === 'escort' && !a.dead).map((a) => (a.x - mid.x) * mid.hx + (a.y - mid.y) * mid.hy);
    steps++;
    if (Math.max(...along) > convoy.length * 0.25 && Math.min(...along) < -convoy.length * 0.25) covered++;
  });
  assert.ok(nearest > PROPS.carrier.L + 20, `${nearest}`);
  assert.ok(longest < (trucks.length - 1) * (D.gap + D.headway * D.speed) * D.close[1], `${longest}`);
  assert.ok(new Set(packs.map((p) => Math.round(p.x / 300))).size > 2, 'not all of them at the player');
  assert.ok(covered / steps > 0.7, `${covered / steps}: the escort at both ends`);
});

test('the radio speaks of the first carrier that comes in and of the first three that are lost, as long as others are on the road', () => {
  const told = (...events) => {
    const world = { trucks: Array.from({ length: 6 }, (_, s) => ({ s, state: 'driving' })) }, keys = [];
    const on = goalEvents({ world, notice() {}, radio: { once: (key) => { if (eventLine(5, key) && !keys.includes(key)) keys.push(key); } } });
    events.forEach((type, i) => { world.trucks[i].state = type === safe ? 'arrived' : 'lost'; on[type]({}); });
    return keys;
  }, safe = 'truckSafe', lost = 'truckLost';
  assert.deepEqual(told(safe, safe, safe), ['carrierIn']);
  assert.deepEqual(told(lost, lost, safe, lost, lost), ['carrierLost1', 'carrierLost2', 'carrierIn', 'carrierLost3']);
  assert.deepEqual(told(lost, lost, lost, lost, lost, safe), ['carrierLost1', 'carrierLost2', 'carrierLost3'], 'the end of the night speaks of the last one');
});
