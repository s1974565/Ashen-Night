// The breakthrough (sim/director/breach.ts): open ways to all that has to be broken, how the field moves on with every wall, and gates that
// outlast a bombardment.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { underRoof } from '../src/sim/roof.ts';
import { createWorld } from '../src/sim/world.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { launchStrike } from '../src/sim/calls.ts';
import { damageAlly, explode, killEnemy } from '../src/sim/combat.ts';
import { strengthOf } from '../src/sim/squad/room.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { giveStation } from '../src/sim/supply.ts';
import { fieldBases } from '../src/sim/director.ts';
import { landingPlace } from '../src/sim/director/camps.ts';
import { sendColossi } from '../src/sim/director/press.ts';
import { wearShield } from '../src/sim/shields.ts';
import { reachable } from '../src/sim/terrain.ts';
import { BREACH, DOME_HULL, ENEMIES, GIANT, MISSIONS, RESERVES } from '../src/config/index.ts';
import { NAV } from '../src/config/world/maps.ts';
import { CARRIER } from '../src/config/fleet/carrier.ts';
import { dt, watch } from './lib/battle.mjs';

/** A siege nobody comes to, except for what stands guard. */
function quiet(opts) {
  const w = createWorld('breach', { seed: 1, ...opts });
  const nobody = { rate: 0, mix: { mite: 1 }, size: [1, 1], assault: { every: Infinity, count: 0 }, big: { every: Infinity, groups: [['mite', 1]] }, surge: { high: Infinity, low: 0, rest: 0 } };
  w.mission = { ...w.mission, stages: w.mission.stages.map(() => nobody) };
  Object.assign(w.breach, { assaultT: Infinity, bigT: Infinity, colossusT: Infinity });
  return w;
}

/** Is it where machines come down at the camp of a gate: behind it, or beside that under open sky? */
const behind = (w, gate, [x, y]) => (underRoof(w, gate.x, gate.y + BREACH.rally) ? !underRoof(w, x, y) : Math.hypot(x - gate.x, y - gate.y - BREACH.rally) < 100);

test('every gate and base of the siege can be walked to', () => {
  for (const seed of [1, 2, 3]) {
    const { map, breach, bases } = createWorld('breach', { seed }), { mark, cols } = reachable(map);
    for (const { x, y, r = 0, name } of [...breach.lines.flatMap((l) => l.gates), ...bases]) {
      const near = [0, 1, 2, 3].some((k) => mark[Math.floor((y + Math.sin(k * Math.PI / 2) * r) / NAV.cell) * cols + Math.floor((x + Math.cos(k * Math.PI / 2) * r) / NAV.cell)]);
      assert.ok(near, `seed ${seed}: ${name}`);
    }
  }
});

test('colossi come from the first wall on, the first two together and now and then again, no more at once than the level allows, and none while a massif is about', () => {
  const { begin, every, most, late } = BREACH.colossi;
  const colossi = (w) => w.bigEnemies.filter((e) => e.type === 'colossus' && !e.dead).length;
  const w = quiet();
  w.breach.colossusT = begin;
  watch(w, begin - 1);
  assert.equal(colossi(w), 0);
  watch(w, 2);
  assert.deepEqual([colossi(w), w.breach.index], [2, 0], 'the outer wall stands still');
  for (const difficulty in most) {
    const full = createWorld('breach', { seed: 1, difficulty }), due = { colossusT: 0, colossi: 0 };
    for (let i = 0; i < 8; i++) sendColossi(full, due, BREACH.colossi, every);
    assert.equal(colossi(full), most[difficulty], difficulty);
  }
  const field = createWorld('breach', { seed: 1 }), clocks = { colossusT: 0, colossi: 0 }, came = [];
  for (let t = 0; t < 6 * every; t++) {
    sendColossi(field, clocks, BREACH.colossi, 1);
    const now = field.bigEnemies.filter((e) => e.type === 'colossus' && !e.dead);
    if (now.length) came.push([t, now.length]);
    if (now.length === 2) assert.ok(Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y) > 600, 'from two sides');
    for (const e of now) killEnemy(field, e, 'player');
  }
  assert.deepEqual(came.map(([, n]) => n), [2, 1, 1, 2, 1, 1]);
  assert.equal(came[3][0] - came[0][0], 3 * every, 'after two no longer than after one');
  for (const e of [...w.bigEnemies]) if (e.type === 'colossus') killEnemy(w, e, 'player');
  const mountain = spawnEnemy(w, 'massif', w.arena.w / 2, 600);
  mountain.stun = Infinity;
  watch(w, 1);
  assert.equal(colossi(w), BREACH.colossi.escort, 'beside it, as none was left');
  for (const e of [...w.bigEnemies]) if (e.type === 'colossus') killEnemy(w, e, 'player');
  watch(w, every + 5);
  assert.equal(colossi(w), 0, 'none while a massif is about');
  killEnemy(w, mountain, 'player');
  watch(w, late.begin - 1);
  assert.equal(colossi(w), 0);
  watch(w, 2);
  assert.equal(colossi(w), late.turns[0], 'and then the clock starts anew, with more of them');
  watch(w, late.every);
  assert.equal(w.breach.colossi, 2, 'and sooner than before');
  const last = createWorld('breach', { seed: 1 }), more = { colossusT: 0, colossi: 0 };
  for (let i = 0; i < 6; i++) sendColossi(last, more, late, late.every);
  assert.equal(colossi(last), late.most.normal);
  for (const { big } of MISSIONS.breach.stages) assert.ok(big.groups.every(([type]) => !ENEMIES[type].boss), 'the clock alone sends them');
});

test('with each wall the next bases wake up, allies drop farther in, and the giant comes after the last', () => {
  const w = quiet();
  assert.equal(MISSIONS.breach.stages.length, BREACH.lines.length + 1);
  for (const [i, line] of w.breach.lines.entries()) {
    assert.deepEqual(fieldBases(w), line.bases);
    assert.ok(line.bases.every((b) => b.raidT < Infinity) && w.breach.base.raidT === Infinity, `wall ${i + 1}: only its own bases send raids`);
    assert.equal(w.giant.t, Infinity, `wall ${i + 1}: the giant waits`);
    for (const f of line.gates[0].furnaces) killEnemy(w, f, 'player');
    let drop = null;
    watch(w, BREACH.roof.fall.cracks + BREACH.roof.fall.lands + 1);
    for (const a of w.allies) if (a.mode === 'push') a.dead = true;
    Object.assign(w.breach, { opening: 0, dropT: 0 });
    w.relief.charges = 1;
    watch(w, 3, (ev) => { if (ev.type === 'squadFill') drop = ev; return !!drop; });
    assert.equal(w.breach.index, i + 1);
    assert.ok(behind(w, line.gates[0], [drop.x, drop.y]));
    watch(w, BREACH.lull + 12);
  }
  assert.deepEqual(fieldBases(w), [w.breach.base]);
  assert.ok(w.breach.base.raidT < Infinity);
  assert.ok(w.giant.t < Infinity, 'with the last one it is on its way');
});

test('each gate opens by itself: the first breaks the wall, the others hold until their own furnaces are out', () => {
  const w = quiet(), [first, second] = w.breach.lines[0].gates, p = w.player, seen = [];
  for (const f of first.furnaces) killEnemy(w, f, 'player');
  watch(w, 1, (ev) => { if (ev.type === 'lineBreak') seen.push(ev); });
  assert.deepEqual([first.dead, second.dead, second.lit, seen[0].left], [true, false, 2, 2]);
  assert.ok(!first.shield && second.shield.hp === second.shield.maxHp && second.furnaces.every((f) => !f.dead && f.sheltered));
  for (const side of [1, -1]) { // from the south and from the north
    const { x, y, r } = second.shield;
    Object.assign(p, { x, y: y + side * (r - 30), vx: 0, vy: 0 });
    w.enemies.forEach((e) => { e.stun = 9; });
    watch(w, 0.1);
    assert.ok((p.y - y) * side >= r - 1, `held on side ${side}`);
  }
  Object.assign(p, { x: first.x, y: first.y, vx: 0, vy: 0 });
  watch(w, 0.1);
  assert.ok(Math.abs(p.y - first.y) < second.radius, 'nothing holds anybody in the open one');
  let opened = null;
  for (const f of second.furnaces) killEnemy(w, f, 'player');
  watch(w, 1, (ev) => { if (ev.type === 'gateOpen') opened = ev; });
  assert.deepEqual([second.dead, opened?.name, w.breach.index], [true, second.name, 1]);
});

test('two tanks come down beside the player at the start, one to each side, and stay with them, however far the push has gone', () => {
  const w = quiet(), { player: p } = w, { after, beside } = BREACH.tankAtStart, own = () => w.allies.filter((a) => a.type === 'tank' && a.mode === 'follow');
  w.breach.dropT = Infinity;
  let called = 0;
  watch(w, after + CARRIER.arrive + Math.max(...CARRIER.apart) + 1, (ev) => { if (ev.type === 'allyTank') called++; });
  assert.deepEqual([called, own().length], [0, 2], 'they come without the word that announces a further one');
  const [a, b] = own();
  for (const t of [a, b]) assert.ok(Math.hypot(t.x - p.x, t.y - p.y) < Math.abs(beside[0]) + CARRIER.search.reach);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 200, 'well apart');
  watch(w, 25);
  for (const t of [a, b]) assert.ok(t.y > p.y - 160, 'they do not go for the first gate by themselves');
  Object.assign(p, { x: p.x - 300, y: p.y - 350 });
  watch(w, 22);
  for (const t of [a, b]) assert.ok(Math.hypot(t.x - p.x, t.y - p.y) < 330, 'they go where the player goes');
});

test('every gate that opens gets a camp of its line, supplies and a tank; the reinforcements stay with the first of a wall', () => {
  const { fall } = BREACH.roof;
  for (const later of [false, true]) { // the side gates right after the first, or once every wall is broken
    const w = quiet(), { lines } = w.breach, seen = { campUp: [], allyTank: [] }, tanks = [];
    const step = (s) => watch(w, s, (ev) => { seen[ev.type]?.push(ev.x); if (ev.type === 'allySpawn' && ev.allyType === 'tank') tanks.push(ev.x); });
    Object.assign(w.breach, { tankT: 0, dropT: Infinity }); // without the player's own, and those that come with squads
    w.events.drain(); // the first camp's own
    const open = (gate, first) => {
      const { turrets, crew } = BREACH.camps[gate.line + 1], crews = () => w.allies.filter((a) => a.crew), before = crews(), guns = w.sentries.length, { rally } = w;
      const stations = [...w.pickups];
      for (const f of gate.furnaces) killEnemy(w, f, 'player');
      for (let t = 0; t < fall.cracks + fall.lands + 2 && w.sentries.length - guns < turrets.length; t += 0.5) step(0.5); // some stand under a roof that comes down first
      const fresh = crews().filter((a) => !before.includes(a));
      assert.equal(w.sentries.length - guns, turrets.length, gate.name);
      assert.equal(w.pickups.filter((p) => !stations.includes(p)).length, 1, gate.name);
      if (first) assert.ok(behind(w, gate, w.rally));
      else {
        assert.equal(w.rally, rally);
        assert.deepEqual(fresh.map((a) => a.type), crew.map(([type]) => type), gate.name);
        assert.ok(fresh.every((a) => Math.hypot(a.x - gate.x, a.y - gate.y) < 300), 'they come in at that gate');
      }
    };
    for (const { gates } of lines) {
      open(gates[0], true);
      if (!later) gates.slice(1).forEach((g) => open(g, false));
      step(BREACH.lull + 1);
    }
    if (later) for (const { gates } of lines) gates.slice(1).forEach((g) => open(g, false));
    step(20);
    const all = lines.flatMap((l) => l.gates.map((g) => g.x)).sort();
    assert.equal(all.length, 6);
    assert.deepEqual([seen.campUp.sort(), seen.allyTank.length, tanks.length], [all, 6, 7]);
    assert.equal(w.map.stowed.length, 0, 'every barricade is up');
  }
});

test('allies in front of a gate that is still shut find the open one of its wall', () => {
  const w = quiet(), [first, second] = w.breach.lines[0].gates;
  for (const f of first.furnaces) killEnemy(w, f, 'player');
  watch(w, 0.5);
  w.allies.length = 0;
  w.breach.dropT = Infinity;
  const off = w.garrisons.flatMap((g) => g.members);
  const a = spawnAlly(w, 'trooper', second.x, second.y + 200, { mode: 'follow' });
  let through = false;
  for (let t = 0; t < 40 && !through; t += dt) {
    for (const e of off) e.stun = 9;
    Object.assign(w.player, { x: second.x, y: second.y - 330, vx: 0, vy: 0 });
    a.hp = a.maxHp;
    watch(w, dt / 2);
    through = a.y < second.y - 60;
  }
  assert.ok(through, `it stands at ${Math.round(a.x)}, ${Math.round(a.y)}`);
});

test('the shield over a gate keeps out whoever comes and all fire; once it is shot down the way in is free and the furnaces can be hit, at that gate alone', () => {
  const w = quiet(), [first, second] = w.breach.lines[0].gates, p = w.player, whole = (g) => g.furnaces.every((f) => f.hp === f.maxHp);
  const bomb = () => { for (const { x, y } of [...first.furnaces]) explode(w, x, y, 120, 4000, { friendly: true }); watch(w, dt * 2); };
  const goIn = () => {
    Object.assign(p, { x: first.x, y: first.y - 60, vx: 0, vy: 0, hp: p.maxHp });
    w.enemies.forEach((e) => { e.stun = 9; });
    watch(w, 0.1);
    return Math.hypot(p.x - first.x, p.y - first.y + 60) < 40;
  };
  watch(w, dt * 2);
  bomb();
  assert.ok(first.shield.hp < first.shield.maxHp && whole(first), 'it takes the blow for them');
  assert.ok(!goIn(), 'nobody gets in');
  wearShield(w, first, Infinity, first.x, first.y, 0);
  watch(w, dt * 2);
  assert.ok(!first.shield && second.shield.hp === second.shield.maxHp && w.breach.index === 0, 'gone, and that one alone');
  assert.ok(goIn(), 'the way in is free');
  bomb();
  assert.ok(!whole(first) && whole(second));
  watch(w, DOME_HULL.rest + 5);
  assert.equal(first.shield, null, 'it never comes back');
  assert.equal(w.frontier, w.breach.lines[1].y + BREACH.gate.thick, 'as far as the next wall');
  assert.ok(w.breach.lines[1].gates.every((g) => g.shield.locked));
});

test('one fully upgraded airstrike or barrage alone does not open a gate whose shield is gone', () => {
  for (const id of ['airstrike', 'barrage']) {
    const w = quiet({ loadout: [id], strikeLevels: { [id]: 3 } }), [gate] = w.breach.lines[0].gates, [a, b] = gate.furnaces;
    w.allies.length = 0;
    w.breach.dropT = Infinity;
    wearShield(w, gate, Infinity, gate.x, gate.y, 0);
    w.roof = null;
    launchStrike(w, id, (a.x + b.x) / 2, a.y, 1, 0);
    watch(w, 15);
    assert.ok(gate.hp < gate.maxHp && !gate.dead && gate.hp > gate.maxHp * 0.2, `${id}: ${Math.round(gate.hp)} of ${gate.maxHp}`);
  }
});

test('strikes burst on the roof over the first wall and behind it, and reach what is under it once a gate is down', () => {
  const w = quiet(), roof = w.breach.lines[0].y - BREACH.roof.behind;
  assert.equal(w.roof.south, w.breach.lines[0].y + BREACH.roof.ahead);
  const strike = (id, y = roof - 300) => {
    const hits = { roof: 0 };
    const e = spawnEnemy(w, 'colossus', w.arena.w / 2, y), hp = e.hp;
    e.stun = Infinity;
    launchStrike(w, id, e.x, e.y, 1, 0);
    watch(w, 12, (ev) => { if (ev.type === 'roofHit') hits.roof++; });
    hits.lost = hp - Math.max(0, e.hp);
    if (!e.dead) killEnemy(w, e, 'player');
    return hits;
  };
  for (const id of ['airstrike', 'sunlance']) {
    const { roof: burst, lost } = strike(id, roof - 1100);
    assert.ok(burst > 0 && lost === 0, `${id} on the roof: ${burst}, ${lost}`);
  }
  const fell = [];
  for (const f of w.breach.lines[0].gates[1].furnaces) killEnemy(w, f, 'player');
  watch(w, BREACH.roof.fall.cracks + 1, (ev) => { if (ev.type === 'roofFall') fell.push(ev); });
  assert.deepEqual([fell.length, fell[0].panel, fell[0].x], [1, 1, w.breach.lines[0].gates[1].x]);
  assert.ok(strike('airstrike').lost > 0, 'open ground now');
});

test('when the large base has fallen something cries out, others answer, and the last horde waits for it', () => {
  const w = quiet(), heard = {};
  w.breach.base.state = 'done';
  const before = w.held;
  watch(w, BREACH.scream.answer + 1, (ev) => { heard[ev.type] ??= w.time; });
  assert.ok(heard.screamAnswer - heard.scream > 8 && !(heard.assault < heard.screamAnswer - 4), JSON.stringify(heard));
  assert.ok(w.held >= before + BREACH.scream.hold);
});

test('once the last horde is all out and all of it has fallen the night is won there and then, however long its clock would still run; while one of them stands it goes on', () => {
  const w = quiet(), b = w.breach;
  Object.assign(b, { index: b.lines.length });
  b.base.state = 'done';
  w.giant.state = 'gone';
  let dawn = null;
  const see = (ev) => { if (ev.type === 'dawn') dawn = w.time; };
  for (let i = 0; i < 120 && !w.horde; i++) watch(w, 1, see);
  assert.ok(w.horde && dawn === null);
  const at = w.time;
  w.horde.sent = w.horde.n;
  w.assault = null;
  w.queue.n = 0;
  const last = spawnEnemy(w, 'mite', 2100, 400);
  last.stun = Infinity;
  for (const e of w.enemies) if (e !== last) e.dead = true;
  watch(w, 5, see);
  assert.equal(dawn, null, 'one is left');
  killEnemy(w, last, 'player');
  watch(w, 1, see);
  assert.ok(dawn !== null && dawn - at < 8 && w.status === 'won', `${dawn - at} s`);
});

test('the guns of the camps never run dry until the large base has fallen; from then on they have so many rounds, stand dark without any, and a station fills them again', () => {
  const w = quiet(), { base } = w.breach, near = () => w.sentries.filter((s) => s.town);
  watch(w, 1);
  assert.ok(near().length >= 3 && near().every((s) => s.ammo === Infinity));
  base.state = 'done';
  watch(w, 0.1);
  const [gun] = near();
  assert.ok(near().every((s) => Math.abs(s.maxAmmo - s.def.rate * BREACH.lastRounds) <= 1 && s.ammo <= s.maxAmmo));
  gun.ammo = 0;
  watch(w, 0.1);
  assert.ok(gun.empty && !gun.dead);
  giveStation(w, {}, gun.x, gun.y);
  watch(w, 5);
  assert.ok(!gun.empty && gun.ammo > gun.maxAmmo * 0.2);
});

test('the guns of the last camp stand apart, on open ground, on both sides of the way to the base', () => {
  const { turrets } = BREACH.camps[3], [{ x, y }] = [{ x: BREACH.lines[2].gates[0].x, y: BREACH.lines[2].y }], w = createWorld('breach', { seed: 1 });
  assert.equal(turrets.length, 14);
  turrets.forEach(([kind, u, v], i) => {
    for (const [other, a, b] of turrets.slice(0, i)) assert.ok(Math.hypot(u - a, v - b) > 45, `${kind} beside ${other}`);
    assert.ok(!w.map.obstacles.some((o) => o.r && !o.down && Math.hypot(o.x - x - u, o.y - y - v) < o.r + 14 && o.kind !== 'gate'), `${kind} ${u}, ${v}`);
  });
});

test('four squads open the night, a fifth may come with the first gate that opens; each time as many as one holds are missing the next follows at once while the reserve lasts, and later once it is empty', () => {
  const { squad, first, refill, charges: { normal: charges } } = BREACH.squads, w = quiet({ strikeLevels: { squad: 3 } }), { relief: r } = w, size = strengthOf(squad.force), told = [], gates = w.breach.lines.flatMap((l) => l.gates);
  const nobody = () => { w.enemies = w.enemies.filter((e) => e.type === 'furnace'); w.hazards.length = w.enemyShots.length = 0; for (const a of w.allies) a.hp = 1e5; };
  const see = (ev) => { nobody(); if (/^squad(Fill|Out|Ready)$/.test(ev.type)) told.push(`${ev.type} ${ev.left ?? '-'}`); }, pushing = () => w.allies.filter((a) => !a.dead && a.mode === 'push' && a.type !== BREACH.tank);
  const fall = (n) => { for (const a of pushing().slice(0, n)) damageAlly(w, a, 1e6); }, open = (gate) => { for (const f of gate.furnaces) killEnemy(w, f, 'player'); };
  assert.equal(gates.length, 6);
  nobody();
  watch(w, first + 10, see); // one lands every two seconds
  assert.deepEqual([pushing().length, r.charges, told], [4 * size, charges, []], 'whatever the player has made of theirs');
  for (const [type, n] of Object.entries(squad.force)) assert.equal(pushing().filter((a) => a.type === type).length, 4 * n);
  fall(size - 1);
  for (const a of w.allies) if (a.crew) damageAlly(w, a, 1e6);
  watch(w, 3, see);
  assert.deepEqual(told, [], 'not a whole squad yet, and a crew is none of theirs');
  fall(1);
  watch(w, 5, see);
  assert.deepEqual([told, pushing().length], [[`squadFill ${charges - 1}`], 4 * size]);
  for (const [k, most] of [[1, 5], [2, 5], [3, 5], [4, 5]]) {
    r.charges = charges;
    open(gates[k - 1]);
    watch(w, 8, nobody);
    assert.deepEqual([k, pushing().length, r.charges], [k, most * size, charges - (k === 1)], 'the reserve pays for the new one, and nothing else comes with a gate');
  }
  told.length = 0;
  Object.assign(r, { charges: 1, t: 0 });
  fall(2 * size);
  watch(w, RESERVES.gap * 2, see);
  assert.deepEqual(told, ['squadFill 0', 'squadOut -']);
  watch(w, refill, see);
  assert.deepEqual(told.slice(2), ['squadReady 0'], 'what was owed comes as soon as one is ready');
  const full = quiet();
  full.relief.charges = charges - 2;
  watch(full, first + 8 + refill);
  assert.equal(full.relief.charges, charges - 1, 'one comes back every so often while any is missing, not only once all are gone');
});

test('a squad from the reserve brings the tanks along that are missing, out of a stock of their own: up to three while two walls stand, then up to five', () => {
  const { tanks: T, first } = BREACH.squads, w = quiet(), size = strengthOf(BREACH.squads.squad.force), stock = w.breach.spare;
  const step = (s) => { const had = stock.charges; watch(w, s); return had - stock.charges; };
  const next = () => { // a squad falls
    w.enemies.length = 0;
    Object.assign(w.relief, { charges: 3, t: 0 });
    for (const a of w.allies.filter((o) => !o.dead && o.mode === 'push' && o.type !== BREACH.tank).slice(0, size)) damageAlly(w, a, 1e6);
    return step(RESERVES.gap + 1);
  };
  w.breach.tankT = 0; // without the player's own
  step(first + 10);
  assert.deepEqual([stock.charges, next(), next(), next()], [T.charges, 2, 1, 0], 'those on their way count');
  w.breach.index = 2;
  assert.deepEqual([next(), stock.charges], [1, 0], 'the stock is empty');
  Object.assign(stock, { charges: 0, t: 0 });
  step(T.refill + 1);
  assert.equal(stock.charges, 1, 'one more every so often');
  assert.deepEqual([next(), next()], [1, 0], 'five stand');
});

test('a camp full of the swarm sends the next squad and its tanks back a line, never behind the first wall, until it has been clear for a while; of the camps of a line one is drawn', () => {
  const w = quiet(), { hold, squads, roof: { fall } } = BREACH, [first, second] = w.breach.lines, fallen = fall.cracks + fall.lands + 6;
  const clear = () => { w.enemies = w.enemies.filter((e) => e.type === 'furnace'); w.enemyShots.length = w.hazards.length = 0; for (const a of w.allies) a.hp = 1e5; };
  const open = (gate) => { for (const f of gate.furnaces) killEnemy(w, f, 'player'); watch(w, fallen, clear); };
  const crowd = (camp, n) => { for (let k = 0; k < n; k++) Object.assign(spawnEnemy(w, 'mite', camp.x + (k % 10) * 12 - 60, camp.y + 60 + Math.floor(k / 10) * 12), { stun: Infinity, hp: 1e9 }); };
  const campOf = (place) => w.breach.camps.find((c) => c.rally === place), drops = () => [...new Set(Array.from({ length: 30 }, () => campOf(landingPlace(w))))].map((c) => `${c.line} ${c.x}`).sort(), at = (line, k) => `${line} ${BREACH.lines[line].gates[k].x}`;
  watch(w, squads.first + 8, clear);
  crowd(BREACH.start, 2 * hold.full);
  watch(w, 1);
  assert.deepEqual(drops(), [`-1 ${BREACH.start.x}`], 'there is nowhere further back');
  clear();
  open(first.gates[0]);
  open(first.gates[1]);
  assert.deepEqual(drops(), [at(0, 0), at(0, 1)].sort());
  open(second.gates[0]);
  assert.deepEqual([drops(), campOf(w.rally).line], [[at(1, 0)], 1]);
  crowd(second.gates[0], hold.full - 10);
  watch(w, 1);
  assert.deepEqual(drops(), [at(1, 0)], 'some of them do not take it');
  crowd(second.gates[0], 20);
  watch(w, 1);
  assert.deepEqual(drops(), [at(0, 0), at(0, 1)].sort());
  const before = new Set([...w.beacons, ...w.carriers]);
  w.toBring.list.length = 0;
  w.relief.charges = 1;
  for (const a of w.allies.filter((o) => !o.dead)) damageAlly(w, a, 1e9);
  watch(w, 0.5);
  const sent = w.beacons.filter((b) => b.brings && !before.has(b)), brought = [...w.toBring.list, ...w.carriers.filter((c) => !before.has(c))];
  assert.deepEqual([sent.length, brought.length], [1, 2]);
  assert.ok([...sent, ...brought].every(({ y }) => y > first.y), 'squad and tanks');
  crowd(first.gates[0], 4 * hold.full);
  crowd(first.gates[1], 2 * hold.full);
  watch(w, 1);
  assert.deepEqual(drops(), [at(0, 1)], 'the one with the fewest');
  clear();
  watch(w, hold.calm - 1.5, clear);
  assert.equal(campOf(landingPlace(w)).line, 0, 'not at once');
  watch(w, 2, clear);
  assert.deepEqual([drops(), campOf(w.rally).line], [[at(1, 0)], 1]);
  const giant = spawnEnemy(w, 'colossus', second.gates[0].x, second.gates[0].y);
  giant.stun = Infinity;
  watch(w, 1);
  assert.deepEqual(drops(), [at(0, 0), at(0, 1)].sort(), 'a giant alone is enough');
});

test('the swarm comes in surges: a full field stops whatever would set off next until it is thinned out, or for so long at most', () => {
  const w = quiet(), { surge } = w.mission.stages[0], stage = { ...w.mission.stages[0], rate: 400, mix: { mite: 1 }, size: [40, 40], surge: { ...surge, high: 200, low: 50, rest: 10 } };
  w.mission.stages[0] = stage;
  const afield = () => w.enemies.filter((e) => !e.dead && !ENEMIES[e.type].static).length;
  watch(w, 60, () => w.breach.ebbT > 0);
  assert.ok(w.breach.ebbT > 0 && afield() >= 200, 'the field is full: it ebbs');
  const packs = [];
  watch(w, 1, (ev) => { if (ev.type === 'pack') packs.push(ev); });
  assert.equal(packs.length, 0, 'nothing sets off meanwhile');
  assert.ok(watch(w, 20, () => w.breach.ebbT === 0) <= 10, 'not for ever');
  watch(w, 60, () => w.breach.ebbT > 0);
  for (const e of w.enemies) if (!ENEMIES[e.type].static) e.dead = true;
  watch(w, 0.1);
  assert.equal(w.breach.ebbT, 0, 'and it comes again as soon as those on the field have fallen');
});

test('a swarm that was drawing breath as the large base fell comes again all the same', () => {
  const w = quiet(), b = w.breach;
  Object.assign(b, { index: b.lines.length, ebbT: 5 });
  b.base.state = 'done';
  watch(w, 6);
  assert.equal(b.ebbT, 0);
});

test('ten seconds after the last wall one giant gets up behind the large base, out of ground that has trembled, and another sets off from afar and walks in through a cut; no clock runs for either', () => {
  for (const difficulty of ['normal', 'hard']) {
    const w = createWorld(6, { seed: 2, difficulty }), { player: p } = w, told = [];
    for (const { gates } of w.breach.lines) { for (const f of gates[0].furnaces) killEnemy(w, f, 'player'); watch(w, w.breach.lines.at(-1).gates === gates ? 0.1 : BREACH.lull + 0.1); }
    Object.assign(p, { x: 2100, y: 2000 });
    const since = w.time, see = (ev) => { if (['giantStir', 'giantRises', 'titanWarn', 'titanAgain'].includes(ev.type)) told.push([ev.type, w.time - since, ev.x, ev.y]); Object.assign(p, { x: 2100, y: 2000 }); };
    const left = w.giant.t - w.time;
    watch(w, left + 1, see);
    const all = w.rising.filter((e) => e.type === 'massif'), near = all.find((e) => !e.abroad), far = all.find((e) => e.abroad);
    assert.deepEqual([all.length, near.state, far.state], [2, 'rise', 'rise'], difficulty);
    assert.deepEqual(told.filter(([type]) => !type.startsWith('titan')).map(([type]) => type), ['giantStir', 'giantRises', 'giantRises']);
    assert.ok(told[1][1] - told[0][1] > 5 && Math.hypot(near.x - told[0][2], near.y - told[0][3]) < 100, 'the ground trembles first, right there');
    const { base } = w.breach, { base: [least, most] } = GIANT.beside, off = Math.hypot(near.x - base.x, near.y - base.y);
    assert.ok(off > least - 20 && off < most + 20 && near.y < base.y - 700 && Math.abs(near.x - base.x) < 300, `${Math.round(near.x)}, ${Math.round(near.y)}: the base stands between it and the player's side`);
    assert.ok(off > base.shield.r + ENEMIES.massif.radius, 'beside its shield');
    assert.ok(far.x < -1000 || far.x > w.arena.w + 1000 || far.y < -1000, 'the other lies far outside');
    const from = { ...far };
    watch(w, 25, see);
    const dx = far.x - from.x, dy = far.y - from.y, c = Math.cos(from.facing), s = Math.sin(from.facing);
    assert.ok(near.state !== 'rise' && far.state !== 'rise' && dx * c + dy * s > 300 && Math.abs(dy * c - dx * s) < 1, 'it walks straight in through the cut, not over the wall of the pit');
    assert.ok(told.filter(([type]) => type === 'titanAgain').length <= 1);
  }
});

test('the longer the same field holds, the smaller the assaults, a step at a time and never by much; behind the wall they are whole again', () => {
  const { after, every, step, most } = BREACH.wane;
  const sent = (fieldT) => {
    const w = quiet();
    w.mission.stages[0] = { ...w.mission.stages[0], assault: { every: 99, count: 400, mix: { mite: 1 } } };
    Object.assign(w.breach, { fieldT, assaultT: 0 });
    let n = 0;
    watch(w, 0.1, (ev) => { if (ev.type === 'assault') n ||= ev.n; });
    return n;
  };
  const whole = sent(0), share = (t) => sent(t) / whole, near = (a, b) => assert.ok(Math.abs(a - b) < 0.02, `${a} ${b}`);
  near(share(after - 1), 1);
  near(share(after), 1 - step);
  near(share(after + every), 1 - 2 * step);
  near(share(after + every * 30), 1 - most);
  const w = quiet();
  w.breach.fieldT = after;
  for (const f of w.breach.lines[0].gates[0].furnaces) killEnemy(w, f, 'player');
  watch(w, 1);
  assert.ok(w.breach.index === 1 && w.breach.fieldT === 0);
});
