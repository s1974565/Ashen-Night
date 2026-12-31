import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONVOY, ENEMIES, HORDE, STORY_EFFECTS } from '../src/config/index.ts';
import { NAV } from '../src/config/world/maps.ts';
import { killEnemy } from '../src/sim/combat.ts';
import { convoyLeft } from '../src/sim/director.ts';
import { convoyStage, updateBlocks } from '../src/sim/director/convoy.ts';
import { updateAssault } from '../src/sim/director/assault.ts';
import { onRoad } from '../src/sim/director/convoy/road.ts';
import { startOpening } from '../src/sim/player.ts';
import { inView } from '../src/sim/sight.ts';
import { overlapsObstacle, reachable } from '../src/sim/terrain.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { dt, watch } from './lib/battle.mjs';

const { drive: D } = CONVOY;

const column = opts => createWorld(5, { seed: 3, ...opts });
const kill = (w, of) => { for (const e of of) killEnemy(w, e, 'player'); };
const heaps = (w, block = w.convoy.blocks[w.convoy.index]) => block?.heaps.filter((e) => !e.dead) ?? [];
const escorts = w => w.allies.filter(ally => !ally.dead && ally.mode === 'escort');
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
  for (const seed of [1, 3]) {
    const w = createWorld(5, { seed }), { mark, cols } = reachable(w.map), { road, blocks } = w.convoy, there = ({ x, y }) => mark[Math.floor(y / NAV.cell) * cols + Math.floor(x / NAV.cell)];
    for (const { heaps: lying, name } of blocks) {
      assert.ok(lying.every((e) => !e.dead && there(e) && Math.abs(Math.hypot(e.x - onRoad(road, e.s).x, e.y - onRoad(road, e.s).y)) < 30), `seed ${seed}: ${name}`);
    }
    assert.ok(w.bases.every(there), `seed ${seed}: bases`);
  }
});

test('the convoy enters on landing with all its escorts', () => {
  for (const mods of [{}, STORY_EFFECTS.stationLost]) {
    const w = createWorld(5, { seed: 3, mods, swarm: 0.5 }), { player, trucks } = w, [first] = trucks;
    assert.ok(trucks.every(truck => truck.gun.mount === truck && truck.gun.ammo === Infinity));
    startOpening(w, Math.atan2(first.y - player.y, first.x - player.x));
    stepWorld(w, emptyInput(), dt);
    assert.ok(trucks.every(truck => truck.x < 0 && truck.gun.x === truck.x));
    watch(w, 1, (ev) => ev.type === 'dropLand');
    assert.ok(Math.abs(first.x) < 1 && first.v > 0);
    watch(w, 1, (ev) => ev.type === 'dropFree');
    assert.equal(escorts(w).length, 4 * w.mission.trucks);
    assert.deepEqual(w.convoy.escorted.map(t => t.n), trucks.length === 6 ? [1, 2, 3, 4, 5, 6] : [1, 2, 4, 6, 8, 10]);
    assert.equal(w.relief, null);
    assert.ok(!overlapsObstacle(w.map, player.x, player.y, player.radius));
    assert.ok(inView(w, first.x, first.y, first.hull.top, first.radius));
  }
});

test('the convoy waits for a blocked road to clear', () => {
  const w = column();
  until(w, 'convoyHalt');
  const [first] = w.trucks, [heap] = heaps(w);
  assert.ok(heap.s - first.s >= CONVOY.halt - 2);
  kill(w, heaps(w));
  assert.equal(until(w, 'convoyGo', 2).halted, true);
});

test('after a partial evacuation the surviving machines take the road home', () => {
  const w = column();
  until(w, 'truck');
  const [first, ...others] = w.trucks;
  first.s = w.convoy.road.end;
  until(w, 'truckSafe', 1);
  const [escort] = escorts(w);
  Object.assign(escort, { x: w.arena.w, y: w.map.anchors.gate.y });
  for (const t of others) t.hp = 0;
  until(w, 'truckLost', 1);
  ride(w, 0.1);
  assert.equal(w.status, 'running');
  assert.ok(!w.allies.includes(escort) && w.convoy.exit.through.includes(escort));
});

test('one that a strike has driven off the road finds back to it, next to the border as well', () => {
  const w = column({ mods: { trucks: 1 } }), [t] = w.trucks, { road, blocks } = w.convoy;
  kill(w, blocks.flatMap((b) => b.heaps));
  until(w, 'truck');
  for (const [left, lat, turn] of [[30, -57, 1.2], [1500, -300, 1.2]]) {
    const { x, y, hx, hy } = onRoad(road, road.end - left, lat);
    Object.assign(t, { state: 'driving', x, y, s: road.end - left, lat, heading: Math.atan2(hy, hx) + turn, v: 0, flee: { phase: 'wait', plan: null, think: 0, stuck: 0 } });
    ride(w, 60, () => !t.flee || t.state === 'arrived');
    assert.ok(!t.flee || t.state === 'arrived', `${left} before the border, ${lat} beside the road: ${Math.round(t.s - road.end)}, ${Math.round(t.lat)}`);
  }
});

test('the flank assault clock runs through a halt and the road reopening', () => {
  const w = column(), c = w.convoy;
  Object.assign(c, { phase: 'drive', assaultT: 1 });
  updateBlocks(w, 1);
  const wave = w.assault;
  assert.equal(wave.phase, 'warn');
  c.lead = c.blocks[0].at - CONVOY.halt;
  updateBlocks(w, 1);
  assert.equal(c.phase, 'halt');
  kill(w, heaps(w));
  updateBlocks(w, 1);
  assert.equal(c.phase, 'drive');
  assert.equal(w.assault, wave);
  assert.equal(c.assaultT, CONVOY.assaultEvery - 2);
});

test('only the last heap of the final block triggers the horde, even when cleared from afar', () => {
  for (const opening of ['early', 'warn']) {
    const w = createWorld(5, { seed: 3 }), c = w.convoy, last = c.blocks.at(-1);
    kill(w, c.blocks.slice(0, -1).flatMap(b => b.heaps));
    kill(w, last.heaps.slice(0, -1));
    c.phase = 'drive';
    if (opening === 'warn') Object.assign(c, { lead: last.heaps.at(-1).s - CONVOY.halt, assaultT: 0 });
    updateBlocks(w, 0.1);
    assert.equal(w.horde, null);
    if (opening === 'warn') assert.equal(w.assault.phase, 'warn');
    kill(w, heaps(w, last));
    updateBlocks(w, 0.1);
    const { horde, assault } = w;
    assert.ok(horde && assault.form === HORDE && assault.n > 0);
    updateBlocks(w, 0.1);
    assert.equal(w.assault, assault);
    updateAssault(w, HORDE.warn);
    assert.equal(assault.phase, 'pour');
    w.musters.length = 0;
    updateAssault(w, HORDE.pour);
    updateBlocks(w, 60);
    assert.equal(w.horde, horde);
    assert.equal(w.assault, null);
    assert.equal(convoyStage(w), null);
  }
});

test('one that is lost rolls off the road and the others pass; with the last of them the night is lost', () => {
  const w = column();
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
