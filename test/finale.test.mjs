// The last night (sim/director/finale.ts) and the fleet that ends it (sim/fleet.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARMADA, ENEMIES, FINALE, GAME, MISSIONS, RAMPART, RINGS, STRIKES } from '../src/config/index.ts';
import { LOADOUT_STRIKES, isAllowed } from '../src/core/campaign/progress.ts';
import { availableStrikes, heldStrikes } from '../src/sim/calls.ts';
import { damageAlly, hurtPlayer } from '../src/sim/combat.ts';
import { walking } from '../src/sim/director/bosses.ts';
import { gunsLeft } from '../src/sim/director/line.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { bombard, callFleet } from '../src/sim/fleet.ts';
import { squadNow, strengthOf } from '../src/sim/squad/room.ts';
import { strikeAt } from '../src/core/campaign/arsenal.ts';
import { sendTide } from '../src/sim/tide.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { watch } from './lib/battle.mjs';

const MID = MISSIONS[7].arena[0] / 2;
const night = (opts) => createWorld(7, { seed: 3, ...opts });
/** The bosses fall by themselves, so that a stage lasts as short as it can. */
const slay = (w) => { for (const e of w.bigEnemies) if (ENEMIES[e.type].boss) e.dead = true; };
/** Plays on until a stage has begun; returns the events on the way. */
function until(w, id) {
  const seen = [];
  watch(w, 400, (ev) => {
    if (w.finale.index < 2) slay(w);
    seen.push(ev);
    return ev.type === 'stage' && ev.id === id;
  });
  assert.equal(w.finale.stage.id, id);
  return seen;
}
/** An empty field with the fleet in place. */
function withFleet(loadout = [], placed = true) {
  const w = night({ giant: false, loadout });
  w.call.ready = loadout[0] ?? null;
  w.finale.over = true;
  spawnEnemy(w, 'colossus', MID, 100).hp = 1e9; // while one stands the night goes on
  callFleet(w);
  watch(w, ARMADA.lead + (placed ? ARMADA.arrive + 0.5 : -0.1));
  assert.equal(w.fleet.firing, placed);
  return w;
}

test('strikes that bring machines stay at home, and a loadout that has one still works', () => {
  for (const id of LOADOUT_STRIKES) assert.equal(isAllowed(7, id), STRIKES[id].kind !== 'squad', id);
  assert.ok(LOADOUT_STRIKES.every((id) => isAllowed(6, id)));
  assert.deepEqual(availableStrikes(night({ loadout: ['squad', 'barrage'] })), ['barrage']);
});

test('hardly anybody comes for half a minute, then four colossi walk in and two more show behind them', () => {
  const w = night({ swarm: 1 });
  const quiet = watch(w, 60, (ev) => ev.type === 'stage' && ev.id === 'host');
  assert.ok(quiet > 29 && quiet < 31, `${quiet} s`);
  assert.ok(w.tide.came + w.stats.kills + w.enemies.length < 20 && w.tide.left < 10);
  const row = () => w.bigEnemies.filter((e) => e.type === 'colossus');
  watch(w, 10);
  assert.ok(row().length === 4 && row().every((e) => e.abroad), 'four of them first');
  assert.ok(w.tide.left > 400 && w.enemies.length < 20, 'seen long before they are here');
  for (const s of w.sentries) if (s.kind === 'siege') s.dead = true; // they fire at them all the way
  watch(w, 32);
  const [van, herd] = [false, true].map((far) => row().filter((e) => e.abroad === far));
  assert.ok(van.length >= 1 && herd.length === 2 && herd.every((e) => e.y < -400), 'two more on the skyline while those are fought');
});

test('the fortress holds three rings: the rubble of its outer wall, its inner wall and barricades in the town, and a crew mans the first', () => {
  const w = night(), { rings } = w.finale, [mx, my] = [RINGS.middle[0] * w.arena.w, RINGS.middle[1] * w.arena.h];
  assert.deepEqual(rings.map((r) => r.guns.length > 7), [true, true, true]);
  rings.forEach(({ posts }, i) => { for (const p of posts) assert.ok(p.level || Math.abs(Math.hypot(p.x - mx, p.y - my) - RINGS.rows[i].r + RINGS.back + RINGS.deep / 2) < 60); });
  assert.ok(w.allies.length >= 12 && w.allies.every((a) => a.crew));
  assert.ok(w.map.obstacles.filter((o) => o.style === 'barricade').length > 12);
  const walls = w.map.obstacles.filter((o) => ['rampart', 'bulwark'].includes(o.style)), patched = w.map.obstacles.filter((o) => o.style === 'patch');
  assert.ok(walls.length > 16 && patched.length > 4);
  assert.ok(patched.every((o) => Math.abs(o.x - mx) < w.arena.w * 0.16), 'it broke in the north');
});

test('barricades bar the slope of rubble in the hole of the wall, light ones with gaps between them, and the road stays open', () => {
  const { map, arena } = night(), { rows } = RAMPART.wrecked.barricades, mx = RINGS.middle[0] * arena.w, my = RINGS.middle[1] * arena.h;
  const all = map.obstacles.filter((o) => o.piled && rows.some(([r]) => Math.abs(Math.hypot(o.x - mx, o.y - my) - r) < 25));
  assert.ok(all.length > 7 && all.every((o) => o.hp <= 260 && o.gnawed), all.map((o) => o.style).join(' '));
  assert.ok(all.reduce((n, o) => n + 2 * o.hw, 0) < rows.reduce((n, [r, over]) => n + 2 * r * over, 0) * 0.7);
  assert.ok(all.every((o) => Math.abs(o.x - mx) > 40));
});

/** The events of the end that come within `seconds`, with the s at which they do. */
function ending(w, seconds) {
  const said = [];
  watch(w, seconds, (ev) => { if (['lastStand', 'fleetCall', 'fleetArrive'].includes(ev.type)) said.push([ev.type, w.time]); });
  return said;
}
/** The flood, `t` s in, with nobody new coming. */
function flooded(t, opts) {
  const w = night({ giant: false, ...opts });
  until(w, 'flood');
  Object.assign(w.finale, { t, sent: FINALE.press.walk.map(() => 1e9) });
  for (const e of w.bigEnemies) e.dead = true;
  return w;
}

test('whole guns hold the line however many giants stand before it; it is lost once most of them are gone, the great ones counted for more, or giants have come through', () => {
  const { left, steps: { song: { from, through } } } = FINALE.line, y = (w, inside) => RINGS.middle[1] * w.arena.h - RINGS.rows[0].r + inside, lost = (w) => { watch(w, 0.1); return w.finale.lost !== null; };
  const w = flooded(from);
  for (let i = 0; i < 8; i++) spawnEnemy(w, 'colossus', MID + (i - 4) * 150, y(w, -900));
  assert.ok(!lost(w), 'they only stand before it');
  const [{ guns, great }] = w.finale.rings;
  for (const s of guns) s.dead = true;
  assert.ok(gunsLeft(w) > left && !lost(w), 'the great ones still fire');
  for (const s of great.slice(0, 5)) s.dead = true;
  assert.ok(lost(w));
  const v = flooded(from);
  spawnEnemy(v, 'colossus', MID, y(v, through + 60));
  assert.ok(!lost(v), 'one alone');
  spawnEnemy(v, 'colossus', MID + 300, y(v, through + 100));
  assert.ok(lost(v));
});

test('nobody is told to go back: the radio says that there is nowhere to go, and a little while after that the fleet comes; whoever is on the line stays there and every gun goes on firing', () => {
  const { song, stand, fleet } = FINALE.line.steps, w = flooded(song.from), { rally, finale: { rings } } = w, places = () => new Map(w.allies.filter((a) => !a.dead && !a.crew).map((a) => [a, a.ai.stand]));
  const fell = (i) => { for (const s of [...rings[i].guns, ...rings[i].great.slice(0, 5)]) s.dead = true; }, before = places();
  watch(w, 1);
  fell(0);
  assert.deepEqual(ending(w, stand.from + 10), [], 'more has to go first');
  assert.ok(w.finale.lost !== null);
  for (const s of rings[1].great) s.dead = true;
  fell(1);
  assert.deepEqual(ending(w, 1).map(([type]) => type), ['lastStand']);
  assert.deepEqual(ending(w, fleet.from + 10), [], 'it fights on');
  assert.ok(rings[2].guns.some((s) => !s.dead), 'what stands farther in fires as well');
  fell(2);
  assert.deepEqual(ending(w, 1 + ARMADA.lead + ARMADA.arrive).map(([type]) => type), ['fleetCall', 'fleetArrive']);
  const now = places();
  assert.ok(now.size && [...now].every(([a, at]) => before.get(a) === at));
  assert.deepEqual([w.rally, rings[0].great[5].end ?? null], [rally, null]);
});

test('for somebody who holds everything the fleet comes all the same, at the latest so many seconds into the flood, and no machine joins the player\'s side whoever falls', () => {
  const { song, stand, fleet } = FINALE.line.steps, w = flooded(song.latest - 3), f = w.finale, came = [], pass = (s) => watch(w, s, (ev) => { if (ev.type === 'allySpawn') came.push(ev); });
  for (const a of w.allies.slice(0, 30)) damageAlly(w, a, 1e6);
  [song, stand, fleet].forEach(({ latest }, i) => {
    if (i) f.held = latest - 3;
    pass(2);
    assert.equal(f.step, i, 'not yet');
    pass(1.5);
    assert.equal(f.step, i + 1);
  });
  assert.deepEqual(came, []);
  watch(w, ARMADA.lead + ARMADA.arrive + 0.2);
  assert.equal(w.finale.stage.id, 'relief');
  assert.ok(availableStrikes(w).includes('armada'));
});

test('from the flood on the last mech of the reserve calls the fleet, and the night is not lost', () => {
  const w = flooded(1), { steps: { fleet: { spent } }, host: { giants: host } } = FINALE.line, giants = () => walking(w);
  w.reinforce = 0;
  watch(w, 0.1);
  const there = new Set(giants());
  const said = ending(w, spent + 0.5).map(([type]) => type), fresh = giants().filter((e) => !there.has(e) && Math.hypot(e.x - w.player.x, e.y - w.player.y) > 3500);
  assert.deepEqual(said, ['fleetCall']);
  assert.ok(fresh.length >= host.reduce((n, { count }) => n + count, 0), 'before the call the horizon is full of giants');
  Object.assign(w.player, { mode: 'pilot', hp: 1, iframes: 0 });
  hurtPlayer(w, 1e4);
  assert.equal(w.status, 'running');
  assert.ok(w.respawn && w.reinforce === 0);
});

test('once the fleet is there nothing else can be thrown until it has been called, only a new mech', () => {
  const own = ['barrage', 'airstrike'], w = withFleet(own), { call, player: p } = w, armada = STRIKES.armada.code, press = (input = {}) => stepWorld(w, { ...emptyInput(), ax: p.x, ay: p.y - 600, ...input }, GAME.fixedDt);
  assert.deepEqual([availableStrikes(w), heldStrikes(w)], [['armada'], [...own, 'armada']]);
  assert.ok(!call.ready && !('barrage' in call.cooldowns), 'what was in hand is put away and has not to wait');
  for (const dir of STRIKES.barrage.code) press({ codes: [dir] });
  assert.ok(!call.ready);
  Object.assign(p, { mode: 'pilot' });
  assert.deepEqual(availableStrikes(w), ['mechdrop', 'armada'], 'nobody is stuck on foot');
  Object.assign(p, { mode: 'mech' });
  for (const dir of armada) press({ codes: [dir] });
  assert.equal(call.ready, 'armada');
  press({ throwPressed: true });
  assert.ok(w.fleet.called && w.beacons.some((b) => b.id === 'armada'));
  assert.deepEqual([availableStrikes(w), heldStrikes(w)], [own, own], 'it is thrown once, and the others are open again');
  assert.ok(watch(w, STRIKES.armada.delay + 6, (ev) => ev.type === 'bombard') < STRIKES.armada.delay + 6);
});

/** The signal, thrown ahead of the player. */
const signal = (w) => bombard(w, w.player.x, w.player.y - 400, 0, -1);
/** Those who only stand there, so that there is somebody to fire at. */
const crowd = (w, n, y, more = {}) => Array.from({ length: n }, (_, i) => Object.assign(spawnEnemy(w, 'mite', 700 + (i % 80) * 50, y + Math.floor(i / 80) * 60), more));

test('until the beacon is thrown the fleet neither shells nor fires the gun of the ark but asks for it, nobody can be lost meanwhile, and it can be thrown once', () => {
  const w = night({ swarm: 0.3 }), seen = {};
  until(w, 'flood');
  callFleet(w);
  watch(w, ARMADA.lead + ARMADA.arrive + 0.2);
  assert.equal(w.finale.stage.id, 'relief');
  watch(w, 60, (ev) => { seen[ev.type] = (seen[ev.type] ?? 0) + 1; });
  for (const type of ['fleetWave', 'arkShot', 'bombard']) assert.ok(!seen[type], type);
  assert.equal(seen.fleetWaits, 3);
  assert.ok(seen.planeRun > 10, 'the planes save them at once');
  assert.ok(w.finale.t <= 0, 'they go on coming, and the night waits');
  w.reinforce = 0;
  Object.assign(w.player, { mode: 'pilot', hp: 1, iframes: 0 });
  hurtPlayer(w, 1e4);
  assert.ok(w.status === 'running' && w.respawn, 'a pilot who falls gets another mech');
  signal(w);
  const { call } = w.fleet;
  signal(w);
  assert.ok(call && w.fleet.call === call && !availableStrikes(w).includes('armada'));
  watch(w, 1);
  assert.ok(w.finale.t > 0, 'from now on it has an end');
});

test('first all planes come in a wide V, twice, and lay a carpet across the front from its middle outward, then flights of three, much faster than a bomber, and nobody flies where the shells fall', () => {
  const w = withFleet([], false), p = w.player, { bands, wing, focus } = ARMADA, runs = [], shells = [], bombs = [];
  crowd(w, 400, p.y - 2000, { hp: 1e8 });
  const note = (ev) => {
    if (ev.type === 'wingRun' || ev.type === 'planeRun') runs.push({ ...ev, t: w.fleet.t, focus: ev.type === 'planeRun' && w.fleet.focus });
    if (ev.type === 'explosion' && ev.source === 'fleet') shells.push({ ahead: w.fleet.line - ev.y, t: w.fleet.t });
    if (ev.type === 'explosion' && ev.source === 'fleetBomb') bombs.push({ ...ev, mode: p.mode, t: w.fleet.t, off: Math.hypot(ev.x - p.x, ev.y - p.y) });
  };
  watch(w, 15, note);
  assert.equal(shells.length, 0);
  signal(w);
  watch(w, 60, note);
  const [first, again, ...rest] = runs, { line } = w.fleet, ahead = (y) => line - y;
  assert.deepEqual([first.type, again.type], ['wingRun', 'wingRun']);
  assert.ok(again.t - first.t > 2 && again.t - first.t < 5, 'one right behind the other');
  assert.ok(first.n * first.apart > 4500 && first.dirY === -1 && p.y - first.y > 300 && p.y - first.y < 700, 'right before the player');
  const carpet = bombs.filter((b) => b.t < wing.passes[0].first + 2);
  assert.ok(carpet.length > 60 && Math.max(...carpet.map((b) => b.x)) - Math.min(...carpet.map((b) => b.x)) > 4000, `${carpet.length} bombs`);
  const strikes = (sort) => { const own = first.bombs.map((b) => [Math.abs(b.side), b.at]).sort(sort); return own[0]; };
  assert.ok(strikes((a, b) => a[1] - b[1])[0] <= first.apart * 2 && strikes((a, b) => b[1] - a[1])[0] >= first.apart * 4, 'the middle first, the tips last');
  assert.ok(carpet.at(-1).t < Math.min(...shells.map((s) => s.t)) && rest.every((r) => r.t > first.t + first.lead), 'the wing alone at first');
  assert.ok(rest.length > 20 && rest.every((r) => r.n === 3 && r.length > 4000 && r.length / r.dur > 1770));
  for (const r of rest) if (r.focus) assert.ok(Math.abs(r.y + r.dirY * r.length / 2 - r.focus.y) > focus.deep / 2 + 200, 'no plane down a lane on which shells fall');
  assert.ok(rest.some((r) => r.dirX > 0) && rest.some((r) => r.dirX < 0), 'from either side');
  const near = rest.filter((r) => ahead(r.y) < bands.beyond[0] - 300).map((r) => r.t);
  assert.ok(near.length > 15 && near.slice(1).every((t, i) => t - near[i] > 1.6 && t - near[i] < 2.8), 'one after another');
  const close = bombs.filter((b) => b.off <= ARMADA.keep.bombs * 0.9);
  assert.equal(close.length, 0, `none on the player: ${close.map((b) => [b.off, b.t, b.mode])}`);
});

test('the two new ships shell without a pause as long as anybody lives, and our own takes no part', () => {
  const w = withFleet(), fired = [], landed = [];
  crowd(w, 1, 300, { hp: 1e12 });
  const [last] = w.enemies.filter((e) => e.hp === 1e12), { x, y } = last;
  signal(w);
  watch(w, 90, (ev) => {
    Object.assign(last, { x, y }); // or it would walk in among our own, where no shell falls
    if (ev.type === 'fleetSalvo') fired.push(ev);
    if (ev.type === 'explosion' && ev.source === 'fleet') landed.push(w.fleet.call.t);
  });
  assert.deepEqual(new Set(fired.map((s) => s.ship)), new Set([1, 2]));
  assert.ok(landed.length > 500 && landed.slice(1).every((t, i) => t - landed[i] < 1.6), 'without a pause');
  w.tide.sends.length = 0;
  for (const e of w.enemies) e.dead = true;
  watch(w, 1);
  let more = 0;
  watch(w, 8, (ev) => { more += ['fleetSalvo', 'planeRun'].includes(ev.type) ? 1 : 0; });
  assert.deepEqual([more, w.enemies.length, w.tide.left], [0, 0, 0], 'nobody is left to fire at');
});

test('the bands go along with the player, and never over the town', () => {
  const w = withFleet(), { town, forth } = ARMADA.bands, { plateau } = w.map;
  crowd(w, 1, 300, { hp: 1e12 });
  signal(w);
  assert.ok(w.fleet.line <= plateau.y - town);
  w.player.y = plateau.y - town;
  watch(w, 12);
  const from = w.fleet.line;
  w.player.y -= 600;
  watch(w, 3);
  assert.ok(from - w.fleet.line > 200 && from - w.fleet.line < 300, 'slowly');
  w.player.y = 1000;
  watch(w, 12);
  assert.ok(Math.abs(w.fleet.line - (plateau.y - town - forth)) < 1, 'no farther ahead than where those who wait on the plain are shelled');
  w.player.y = w.arena.h - 100;
  watch(w, 40);
  assert.ok(Math.abs(w.fleet.line - (plateau.y - town)) < 1);
});

test('the rail guns of the two ships fire the volley of the one the player calls, again and again: one at the greatest giant, the other at the greatest that a volley brings down', () => {
  const { every, might } = ARMADA.rail, { shots: n, gap, size } = STRIKES.railgun, damage = STRIKES.railgun.damage * might, w = withFleet([], false), shots = [], blasts = [];
  const massif = spawnEnemy(w, 'massif', MID, 900), whole = spawnEnemy(w, 'colossus', MID + 900, 900), worn = spawnEnemy(w, 'colossus', MID - 900, 900);
  worn.hp = n * damage * 0.8;
  watch(w, ARMADA.rail.first[1] + 2 * every, (ev) => {
    if (ev.type === 'fleetSalvo' && ev.kind === 'rail') shots.push({ ship: ev.ship, x: ev.x, t: w.fleet.t });
    if (ev.type === 'explosion' && ev.source === 'fleetRail') blasts.push(ev.radius);
    for (const e of [massif, whole]) e.vx = e.vy = 0;
  });
  const [first, second] = [1, 2].map((ship) => shots.filter((s) => s.ship === ship));
  assert.ok(first.slice(0, n).every((s) => Math.abs(s.x - massif.x) < 200) && second.slice(0, 2).every((s) => Math.abs(s.x - worn.x) < 200));
  assert.ok(worn.dead && massif.hp < ENEMIES.massif.hp - n * damage * 0.9 && !whole.dead);
  assert.ok(blasts.length && blasts.every((r) => r === size));
  first.slice(1).forEach((s, i) => assert.ok(Math.abs(s.t - first[i].t - ((i + 1) % n ? gap : every - (n - 1) * gap)) < 0.05, `shot ${i + 1}`));
  assert.ok(first[n - 1].t < ARMADA.arrive + 1, 'at once, to save them');
});

test('while a giant stands before the player or the town both ships fire their rail guns every two seconds, at those alone; once there is none they go back to their pace', () => {
  const { every, rush } = ARMADA.rail, w = withFleet([], false), p = w.player, shots = [];
  w.tide.sends.length = 0;
  const near = [-700, 200, 900].map((x) => Object.assign(spawnEnemy(w, 'colossus', p.x + x, p.y - 900), { hp: 1e9, maxHp: 1e9 })), far = Object.assign(spawnEnemy(w, 'massif', MID, 600), { hp: 1e9, maxHp: 1e9 }), pins = [...near, far].map((e) => [e, e.x, e.y]);
  const pass = (s) => { shots.length = 0; watch(w, s, (ev) => {
    if (ev.type === 'fleetSalvo' && ev.kind === 'rail') shots.push({ ship: ev.ship, x: ev.x, y: ev.y });
    for (const [e, x, y] of pins) Object.assign(e, { x, y, vx: 0, vy: 0 });
  }); return [1, 2].map((ship) => shots.filter((s) => s.ship === ship).length / STRIKES.railgun.shots); };
  assert.ok(Math.hypot(far.x - p.x, far.y - p.y) > rush.near);
  pass(ARMADA.rail.first[1]);
  assert.ok(pass(12).every((n) => Math.abs(n - 12 / rush.every) <= 1), 'fast');
  assert.ok(shots.every((s) => Math.abs(s.y - near[0].y) < 100), 'and at what is near');
  const at = (e) => new Set(shots.filter((s) => Math.abs(s.x - e.x) < 100).map((s) => s.ship)).size;
  assert.deepEqual([at(near[1]) > 0, at(near[0]) > 0, at(near[2])], [true, true, 0], 'the two nearest first, each ship at one');
  for (const e of near) e.dead = true;
  pass(2);
  assert.ok(pass(every * 3).every((n) => Math.abs(n - 3) <= 1), 'then slowly');
});

test('the first shells fall where most of the enemy stand, giants counted for many, near the player rather than far off; then the field moves on after them, no faster than it may, into the town too', () => {
  const { focus, shells } = ARMADA, w = withFleet(), { player: p, map: { plateau } } = w, waves = [];
  w.tide.sends.length = 0;
  w.fleet.squads = Infinity; // the shells keep off the squads
  p.y = plateau.y + 700; // driven back to the very end
  const herd = (x, y, n, type) => Array.from({ length: n }, (_, i) => Object.assign(spawnEnemy(w, type, x + (i % 10) * 40, y - Math.floor(i / 10) * 40), { hp: 1e9, maxHp: 1e9 }));
  const giants = [...herd(p.x - 600, p.y - 1300, 3, 'massif'), ...herd(p.x + 100, p.y - 1500, 6, 'colossus')], small = herd(p.x + 3000, p.y - 5500, 300, 'mite');
  const pins = [...giants, ...small].map((e) => [e, e.x, e.y]), pass = (s) => watch(w, s, (ev) => {
    if (ev.type === 'fleetWave') waves.push({ ...w.fleet.focus });
    for (const o of pins) Object.assign(o[0], { x: o[1], y: o[2], vx: 0, vy: 0 });
  });
  const over = ({ x, y }, e) => Math.abs(e.x - x) < focus.wide / 2 && Math.abs(e.y - y) < focus.deep / 2;
  signal(w);
  pass(shells.first + 0.5);
  assert.ok(waves.length === 1 && giants.filter((e) => over(waves[0], e)).length >= 8, JSON.stringify(waves));
  pass(shells.roll * 2);
  assert.ok(Math.hypot(waves.at(-1).x - waves[0].x, waves.at(-1).y - waves[0].y) < 300, 'and stays while they do');
  assert.ok(giants.every((e) => e.hp < 1e9) && giants.filter((e) => 1e9 - e.hp > ENEMIES[e.type].hp * 0.6).length >= 6, `most of them would have fallen: ${giants.map((e) => [e.type, Math.round(1e9 - e.hp)])}`);
  for (const o of pins.slice(0, giants.length)) o[1] += 4500;
  const from = waves.length;
  pass(shells.roll * 5);
  const ways = waves.slice(from).map((f, i) => Math.hypot(f.x - waves[from + i - 1].x, f.y - waves[from + i - 1].y));
  assert.ok(ways.every((d) => d <= focus.step + 1) && ways.some((d) => d > focus.step * 0.9), ways.map(Math.round).join(' '));
  assert.ok(giants.filter((e) => over(waves.at(-1), e)).length >= 6, 'it has caught up with them');
});

test('the ark fires twice a minute, kilometres beyond the horizon, each time at another part of it; its front takes the far ones and nobody near', () => {
  const w = withFleet(), { ark } = ARMADA, p = w.player, shots = [], near = crowd(w, 200, p.y - 3000, { hp: 1e8 });
  sendTide(w, { n: 3000, over: 8, mix: { mite: 1 }, from: -0.5, to: 0.5 });
  signal(w);
  let before = null;
  watch(w, ark.first + 3 * ark.every + 1, (ev) => {
    if (ev.type === 'arkShot') shots.push({ ...ev, t: w.fleet.call.t });
    if (ev.type === 'explosion' && ev.source === 'ark') before ??= w.tide.left;
  });
  assert.deepEqual(shots.map((s) => [Math.round(s.t), s.first]), [0, 1, 2, 3].map((i) => [ark.first + i * ark.every, !i]));
  assert.ok(shots.every((s) => Math.hypot(p.x - s.x, p.y - s.y) - s.r > 15000), 'far off');
  const at = shots.map((s) => Math.atan2(s.x - p.x, p.y - s.y)).sort((a, b) => a - b);
  assert.ok(at.slice(1).every((a, i) => a - at[i] > 0.16), `${at}`);
  assert.ok(before > 300 && w.tide.left < before * 0.6, `${before} on the way, then ${w.tide.left}`);
  assert.ok(near.every((e) => !e.dead) && p.hp === p.maxHp);
});

test('when day breaks nobody new sets out and nobody turns back: the fleet sweeps up all who are left, and only then is the night won and the carrier called; nothing can be lost any more', () => {
  const w = night({ swarm: 0.4 }), giants = () => w.bigEnemies.filter((e) => !e.dead && ENEMIES[e.type].boss), told = [];
  until(w, 'flood');
  callFleet(w);
  watch(w, ARMADA.lead + ARMADA.arrive + 1);
  signal(w);
  const { ends, press } = w.finale.stage, last = watch(w, ends + 20, (ev) => ev.type === 'dawn');
  assert.ok(last < ends + 15, `day after ${last} s, whoever still comes`);
  const { left } = w.dawn, alive = () => w.enemies.filter((e) => !e.dead).length, there = alive(), known = new Set(giants());
  assert.ok(left > 1000 && known.size > 0 && known.size <= press.atOnce + 2, `${left} left, ${known.size} giants`);
  watch(w, 1);
  assert.ok(w.dawn.left > left * 0.7 && !w.tide.home && alive() > there * 0.5, 'nobody turns round or withers');
  assert.ok(w.fleet.rounds.every((r) => Number.isFinite(r.x + r.y)) && w.enemies.every((e) => Number.isFinite(e.hp)));
  let shells = 0, before = w.dawn.left;
  watch(w, 130, (ev) => {
    if (ev.type === 'fleetSalvo' && ev.kind === 'shell') shells++;
    if (['nightWon', 'liftCall'].includes(ev.type)) told.push([ev.type, w.enemies.filter((e) => !e.dead && !ENEMIES[e.type].static).length + w.tide.left]);
    assert.ok(w.dawn.left <= before + 100, 'fewer and fewer');
    before = Math.min(before, w.dawn.left);
    return ev.type === 'liftCall';
  });
  assert.deepEqual(told, [['nightWon', 0], ['liftCall', 0]]);
  assert.ok(shells > 100 && giants().every((e) => known.has(e)));
  Object.assign(w.player, { mode: 'pilot', hp: 1, iframes: 0 });
  hurtPlayer(w, 1e4);
  assert.ok(w.status === 'running' && w.after);
});

test('until the fleet is called giants go on coming, never more than the press allows at once, and nobody appears because of the call', () => {
  const w = night({ swarm: 1 }), giants = () => w.bigEnemies.filter((e) => !e.dead && ENEMIES[e.type].boss), seen = new Map(), { atOnce } = FINALE.press;
  until(w, 'flood');
  for (let s = 0; s < 240 && !w.fleet; s++) {
    watch(w, 1);
    const all = giants();
    for (const e of all) if (!seen.has(e)) seen.set(e, s);
    if (!w.finale.filled) assert.ok(all.length <= atOnce, `${all.length} at once`); // then the horizon fills (FINALE.line.host)
    if (s % 12 === 11 && all.length) all[0].dead = true;
  }
  const times = [...seen.values()], kinds = [...seen.keys()].map((e) => e.type);
  assert.ok(times.every((t, i) => !i || t - times[i - 1] < 45), `without an end: ${times}`);
  assert.ok(kinds.filter((type) => type === 'massif').length >= 3, 'later one of the largest from time to time');
  if (!w.fleet) callFleet(w);
  const before = giants().length;
  watch(w, 0.2);
  assert.ok(giants().length <= before + 1);
});

test('the radio says that there is nowhere to go only once the line is lost, and once', () => {
  const w = night({ giant: false }), said = [], hear = (ev) => { if (ev.type === 'lastStand') said.push(ev); };
  w.lullaby = null; // nobody sings
  Object.assign(w.finale, { index: FINALE.stages.findIndex((o) => o.id === 'flood'), sent: FINALE.press.walk.map(() => 1e9), t: FINALE.line.steps.song.from });
  w.finale.stage = { ...FINALE.stages[w.finale.index], events: [] };
  watch(w, 10, hear);
  assert.deepEqual(said, [], 'the line holds');
  for (const s of w.sentries) s.dead = true;
  watch(w, FINALE.line.steps.stand.from + 1, hear);
  assert.equal(said.length, 1);
  watch(w, 5, hear);
  assert.equal(said.length, 1);
});

test('each of the new ships drops two squads, fully upgraded, beside the player as it gets there, and they stay with the player', () => {
  const w = withFleet([], false), { ships, squads: { each, level } } = ARMADA, told = [];
  Object.assign(w.player, { iframes: 1e9 });
  const guards = () => w.allies.filter((a) => a.guard), full = ships * each * strengthOf(squadNow(w, strikeAt('squad', level)).force);
  assert.equal(guards().length, 0);
  let most = 0;
  watch(w, ARMADA.arrive + 9, (ev) => { if (ev.type === 'allyDrop') told.push(ev.n); most = Math.max(most, guards().length); });
  assert.deepEqual(told, [full]);
  assert.ok(most >= full * 0.9, `${most} of ${full}`);
  const near = guards().filter((a) => !a.dead && Math.hypot(a.x - w.player.x, a.y - w.player.y) < 1100);
  assert.ok(guards().every((a) => a.mode === 'follow' && !a.ai.stand));
  assert.ok(near.length > guards().length * 0.8, `${near.length} of ${guards().length} are near`);
});
