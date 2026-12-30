// The night in the canyon under the ash: nests in three grades, the ground that holds feet, and the calls for help.
// node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASHPALL, CANYON, ENEMIES, GAME, MISSIONS, OPENING, PICKUP, PROWLER, STRIKES } from '../src/config/index.ts';
import { ashAt, ashBetween, ashOver, ashUnder, throughAsh } from '../src/core/world/ashpall.ts';
import { shipOver } from '../src/core/flight/ship.ts';
import { riderAt } from '../src/core/flight/carrier.ts';
import { creepDepth } from '../src/core/world/growth.ts';
import { heightAtTime } from '../src/core/flight/opening.ts';
import { blowShell, hurtPlayer, killEnemy, scuteAngle, scutesLeft, spawnBullet } from '../src/sim/combat.ts';
import { inFlight, startOpening } from '../src/sim/player.ts';
import { wearShield } from '../src/sim/shields.ts';
import { heightAt, overlapsObstacle } from '../src/sim/terrain.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { watch } from './lib/battle.mjs';

const NIGHT = 3, DT = GAME.fixedDt;
const night = (opts = {}) => createWorld(NIGHT, { seed: 5, difficulty: 'normal', loadout: ['barrage'], ...opts });
const of = (world, type) => world.enemies.filter((e) => e.type === type);
/** Step the world for s seconds with the player out of harm's way; returns the events. */
function run(world, s, each = () => {}) {
  const seen = [];
  for (let t = 0; t < s; t += DT) {
    world.player.hp = world.player.maxHp;
    each(world);
    stepWorld(world, emptyInput(), DT);
    seen.push(...world.events.drain());
  }
  return seen;
}
const types = (events) => events.map((e) => e.type);

test('seven nests stand in rooms of the canyon: four that lie open, two with scutes, and one mother under a shield', () => {
  const world = night(), nests = world.enemies.filter((e) => e.objective);
  assert.deepEqual([of(world, 'nest').filter((e) => e.objective).length, of(world, 'greatnest').length, of(world, 'mothernest').length], [4, 2, 1]);
  assert.equal(nests.length, MISSIONS[NIGHT].nests);
  for (const e of nests) assert.ok(CANYON.rooms.some(([[x, y], r]) => Math.hypot(e.x - x, e.y - y) < r - 40), `${e.type} at ${e.x | 0}, ${e.y | 0} stands in a room`);
  assert.equal(of(world, 'gland').length, 4);
  assert.ok(world.mother.shield.hp > 0 && world.shielded.includes(world.mother));
});

test('a scute takes all that comes from its side until it comes off, and then that side lies open', () => {
  const world = night(), [nest] = of(world, 'greatnest'), a = scuteAngle(nest, 2), { radius, scutes } = ENEMIES.greatnest;
  const shoot = (n) => {
    const events = [];
    for (let k = 0; k < n; k++) {
      const x = nest.x + Math.cos(a) * (radius + 60), y = nest.y + Math.sin(a) * (radius + 60);
      spawnBullet(world, { x, y, z: heightAt(world.map, nest.x, nest.y) + 90, vz: 0, vx: -Math.cos(a) * 1500, vy: -Math.sin(a) * 1500, life: 0.5, damage: 400, ap: 9, owner: 'player' });
      stepWorld(world, emptyInput(), DT);
      stepWorld(world, emptyInput(), DT);
      events.push(...world.events.drain());
    }
    return events;
  };
  const whole = nest.hp;
  shoot(2);
  assert.equal(nest.hp, whole, 'the body is covered');
  assert.ok(nest.scutes[2] < scutes.hp && scutesLeft(nest) === scutes.n);
  const off = shoot(12).filter((e) => e.type === 'scuteOff');
  assert.deepEqual([off.length, off[0].left, off[0].of], [1, scutes.n - 1, scutes.n]);
  assert.ok(nest.hp < whole, 'and now it is hurt');
});

test('a blast gets at the body by the share of the scutes in its way that are gone', () => {
  const world = night(), [nest] = of(world, 'greatnest'), hp = nest.hp;
  blowShell(world, nest, 9, 1000, 0, 0, 0, 'strike');
  assert.equal(nest.hp, hp);
  nest.scutes.fill(0);
  blowShell(world, nest, 9, 1000, 0, 0, 0, 'strike');
  assert.ok(nest.hp < hp);
});

test("the mother's shield wears from afar, and every gland that dies takes its quarter; without one it is out", () => {
  const world = night(), m = world.mother, full = m.shield.hp;
  wearShield(world, m, 1000, m.x, m.y, 100);
  assert.equal(m.shield.hp, full - 1000, 'strikes alone would do');
  const [first, ...rest] = [...m.glands];
  killEnemy(world, first, 'player');
  let events = run(world, 0.1);
  assert.equal(events.find((e) => e.type === 'glandDown').left, 3);
  assert.ok(m.shield.hp <= full * 0.75 - 1000 + 1 && m.shield.hp > full * 0.7 - 1000);
  for (const g of rest) killEnemy(world, g, 'player');
  events = types(run(world, 0.1));
  assert.ok(events.includes('shieldDown') && !m.shield);
  assert.ok(!world.shielded.includes(m));
});

test('her carpet is gone with her, and holds nobody', () => {
  const world = night(), { creep, mother: m, player: p } = world;
  assert.ok(creepDepth(creep, m.x, m.y) > 700 && creepDepth(creep, ...world.map.anchors.player) < 0);
  killEnemy(world, m.nest, 'player');
  run(world, 0.05);
  assert.equal(world.creep, null);
});

test('whoever comes down on top of the rock after an ejection walks off it again', () => {
  const world = night(), p = world.player, [[x, y], r] = CANYON.rooms[0];
  world.enemies.length = world.bigEnemies.length = 0;
  let onRock = 0;
  for (let k = 0; k < 8; k++) {
    const mx = Math.cos((k * Math.PI) / 4), my = Math.sin((k * Math.PI) / 4);
    Object.assign(p, { mode: 'mech', x: x + mx * r * 0.5, y: y + my * r * 0.5, vx: 0, vy: 0, iframes: 0, hp: 1 });
    hurtPlayer(world, 1e6);
    assert.equal(p.mode, 'pilot');
    while (inFlight(p)) {
      p.hp = p.maxHp;
      stepWorld(world, { ...emptyInput(), mx, my, ax: p.x + mx, ay: p.y + my, jump: p.vz < 60 }, DT);
    }
    const from = { x: p.x, y: p.y };
    if (overlapsObstacle(world.map, p.x, p.y, 0)) onRock++;
    let far = 0;
    for (let t = 0; t < 8; t += DT) { // back the way they came, and to another side where the rock goes up
      const turn = (Math.floor(t / 2) * Math.PI) / 2 + Math.PI + (k * Math.PI) / 4;
      p.hp = p.maxHp;
      stepWorld(world, { ...emptyInput(), mx: Math.cos(turn), my: Math.sin(turn) }, DT);
      far = Math.max(far, Math.hypot(p.x - from.x, p.y - from.y));
    }
    assert.ok(far > 300, `toward ${k}: held fast at ${from.x | 0}, ${from.y | 0}`);
  }
  assert.ok(onRock > 0);
});

test('a colossus walks by on the rock without coming for the player, until they hit it', () => {
  const world = night();
  assert.ok(types(run(world, PROWLER.at + PROWLER.seen + 1)).includes('giantInAsh'));
  const { e } = world.prowler;
  assert.ok(e.prowl && e.hp === e.maxHp);
  blowShell(world, e, 9, 50, 1, 0, 0, 'player');
  assert.ok(types(run(world, 0.1)).includes('giantNear'));
  assert.equal(e.prowl, null);
});

test('some time after a colossus has fallen others come, as whole as on any night, never more at once or in all than there are to be', () => {
  const world = night(), { all, most, after, at } = PROWLER, alive = () => of(world, 'colossus').filter((e) => !e.dead), comes = (s) => types(run(world, s)).filter((t) => t === 'giantMore').length;
  world.time = at;
  run(world, 0.1);
  const whole = alive()[0].maxHp;
  assert.ok(whole === ENEMIES.colossus.hp && alive().length === 1);
  assert.equal(comes(after), 0, 'none while the first one lives');
  let seen = 1;
  for (; seen < all;) {
    for (const e of alive()) killEnemy(world, e, 'player');
    assert.equal(comes(after - 1), 0, 'not at once');
    assert.equal(comes(2), 1);
    const now = alive();
    assert.ok(now.length === Math.min(most, all - seen) && now.every((e) => e.maxHp === whole));
    seen += now.length;
  }
  for (const e of alive()) killEnemy(world, e, 'player');
  assert.equal(comes(after + 2), 0, 'these were all');
});

test('no other colossus comes once the last nest is gone', () => {
  const world = night();
  world.time = PROWLER.at;
  run(world, 0.1);
  for (const e of [...world.enemies]) if (e.type === PROWLER.enemy || e.objective) killEnemy(world, e, 'player');
  assert.ok(!types(run(world, PROWLER.after + 2)).includes('giantMore'));
});

test('the drop begins as on any other night, from higher up, and what is said on the way is said before the ash closes', () => {
  const start = () => { const world = night(); startOpening(world, 0); return world; }, told = ASHPALL.descent.say.map(([key]) => key);
  assert.equal(types(run(start(), OPENING.hold + 0.05)).at(-1), 'dropRelease');
  const { t, extra, open } = start().opening;
  let into = t;
  while (heightAtTime(into, extra) > ASHPALL.top) into += 0.1;
  const events = types(run(start(), into - t));
  assert.deepEqual(events.filter((e) => told.includes(e)), told);
  assert.ok(t === -extra && heightAtTime(t, extra) > OPENING.height && ASHPALL.top < OPENING.height && open === ASHPALL.open);
});

test('the ash is one haze: the longer one falls the thicker it is, without an edge, and from above the walls down it is that of the ground', () => {
  const { low, top } = ASHPALL, step = 10;
  assert.equal(ashAt(top), 0);
  for (let y = 0; y < top + 1000; y += step) {
    const change = ashAt(y) - ashAt(y + step);
    assert.ok(change >= 0 && change < 0.004, `${y} up`);
    assert.ok(Math.abs(ashUnder(y + step) - ashUnder(y) - step * ashAt(y + step / 2)) < 0.01, `its sum, ${y} up`);
  }
  assert.equal(ashBetween(30, low), 1);
  assert.ok(Math.abs(ashBetween(top, top + 0.5)) < 1e-9);
});

test('the platform brakes where the land comes into sight, between the walls and not high over the whole canyon', async () => {
  const { resolveLook } = await import('../src/render/look.ts');
  const world = night(), { fogDensity } = resolveLook(world.map), land = (y) => throughAsh(ashUnder(y), fogDensity);
  startOpening(world, 0);
  const { t, extra, open } = world.opening, brake = OPENING.hold + OPENING.fall, height = (at) => heightAtTime(at, extra);
  assert.ok(t < 0 && open === ASHPALL.open);
  assert.ok(land(height(t)) < 0.02 && land(height(brake - 4)) < 0.1, 'nothing of it to be seen from high up');
  assert.ok(land(height(brake)) > 0.5);
  for (let at = t, was = 0; at < brake; at += 0.1) { const now = land(height(at)); assert.ok(now >= was - 1e-9, `${at} s`); was = now; }
});

test('from the ground neither the ship nor the sky comes through the ash, and from the drop both do', async () => {
  const { resolveLook } = await import('../src/render/look.ts');
  const { map } = night(), { fogDensity } = resolveLook(map), ship = shipOver(map.arena), [x, y] = map.anchors.player;
  const shows = (h) => throughAsh(ashBetween(h, ship.y) * Math.hypot(ship.x - x, ship.y - h, ship.z - y), fogDensity);
  assert.ok(shows(30) < 0.01 && throughAsh(ashOver(30), fogDensity) < 0.02);
  assert.equal(throughAsh(ashOver(ASHPALL.top), fogDensity), 1);
  assert.ok(throughAsh(ashAt(ASHPALL.low) * ASHPALL.city, fogDensity) < 1e-6, 'nor the city');
});

test('each great nest that falls gives a mech into reserve, once', () => {
  const world = night(), had = world.reinforce, [first, second] = of(world, 'greatnest');
  killEnemy(world, first, 'player');
  assert.equal(run(world, 0.2).filter((e) => e.type === 'reinforceGain').length, 1);
  assert.equal(world.reinforce, had + 1);
  killEnemy(world, second, 'player');
  killEnemy(world, of(world, 'nest').find((e) => e.objective), 'player');
  run(world, 0.2);
  assert.equal(world.reinforce, had + 2);
});

test('the carrier takes the player up into the ash, and the night ends where it closes', () => {
  const world = night({ difficulty: 'story' }), rides = (until) => {
    for (let t = 0; t < 200 && world.status === 'running' && !until(); t += DT) {
      const { player: p, lift, after, time } = world;
      p.hp = p.maxHp;
      if (!after) for (const e of [...world.enemies]) if (e.objective || time > 8) killEnemy(world, e, 'player');
      if (world.signal.state === 'open') Object.assign(p, { x: world.signal.x, y: world.signal.y });
      if (lift?.state === 'waiting') Object.assign(p, { x: lift.x, y: lift.y });
      stepWorld(world, emptyInput(), DT);
      world.events.drain();
    }
  };
  rides(() => world.lift?.state === 'away');
  const at = world.time, eye = {};
  rides(() => world.lift.fade > 0);
  riderAt(world.lift, world.ship, eye);
  assert.ok(eye.y > ASHPALL.closed);
  rides(() => false);
  assert.equal(world.status, 'won');
  assert.ok(world.time - at < PICKUP.ride.time - 3);
});

test('the one that is seen on top of the canyon walks along the rock and comes down over its shelves, not off its edge', () => {
  for (const seed of [3, 8, 21]) {
    const w = createWorld(3, { seed });
    w.time = PROWLER.at;
    watch(w, 0.1);
    const { e } = w.prowler, way = [[e.x, e.y], ...e.prowl.way], heights = way.map(([x, y]) => heightAt(w.map, x, y));
    assert.ok(heights[0] > 250 && Math.max(...heights) > 300, `seed ${seed}: it begins up there: ${heights[0].toFixed(0)}`);
    assert.ok(heights.at(-1) < 60, 'and ends on the floor');
    way.slice(1).forEach(([x, y], i) => {
      const far = Math.hypot(x - way[i][0], y - way[i][1]);
      assert.ok(far < 30 || Math.abs(heights[i + 1] - heights[i]) / far < 1.3, `seed ${seed}: ${heights[i].toFixed(0)} to ${heights[i + 1].toFixed(0)} within ${far.toFixed(0)}`);
    });
  }
});

test('the ship sends a squad and two guns down with the player, once and for nothing', () => {
  const world = night(), had = world.allies.length, { x, y } = world.player, stay = () => Object.assign(world.player, { x, y });
  const events = run(world, 6, stay), guns = world.sentries.filter((s) => s.given), came = world.allies.slice(had), force = STRIKES.squad.force;
  assert.equal(events.filter((e) => e.type === 'squadSent').length, 1);
  assert.ok(came.length >= Object.values(force).reduce((a, b) => a + b) - 2 && came.every((a) => a.mode === 'follow'), `${came.length} came`);
  assert.ok(guns.length === 2 && guns.every((s) => s.ammo === Infinity && s.hp > 0));
  assert.equal(world.pickups.filter((k) => k.kind === 'resupply').length, 0);
  for (const { x: ox, y: oy } of [...events.filter((e) => e.type === 'pod'), ...guns]) assert.ok(CANYON.rooms[0][1] > Math.hypot(ox - CANYON.rooms[0][0][0], oy - CANYON.rooms[0][0][1]), 'in the open');
  assert.ok(!world.call.cooldowns.squad);
});
