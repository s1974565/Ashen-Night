// How quietly the first night begins (sim/director/prelude.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { dawnAt, nightTime, strikeWanted } from '../src/sim/director.ts';
import { launchStrike } from '../src/sim/calls.ts';
import { overlapsObstacle } from '../src/sim/terrain.ts';
import { GAME, OPENING, RAMPART } from '../src/config/index.ts';

const P = RAMPART.prelude, STRIKE = P.drill.strike;

/** Step for `s` seconds at most, until each(events) is true; the player stands at `at` or walks along (mx, my). */
function go(w, s, each, { at, mx = 0, my = 0 } = {}) {
  for (const end = w.time + s; w.time < end;) {
    if (at) Object.assign(w.player, { x: at[0], y: at[1], vx: 0, vy: 0 });
    w.player.hp = w.player.maxHp;
    stepWorld(w, { ...emptyInput(), mx, my, ax: w.player.x, ay: w.player.y - 500 }, GAME.fixedDt);
    if (each(w.events.drain())) return true;
  }
  return false;
}
const onWall = (w) => [RAMPART.middle[0] * w.arena.w, RAMPART.middle[1] * w.arena.h - RAMPART.outer.r];
const has = (type) => (evs) => evs.some((ev) => ev.type === type);

test('the player comes down in the village, on open ground, and walks up to the wall in some ten seconds, the squad with them', () => {
  const w = createWorld(1, { seed: 5 }), p = w.player, squad = w.allies.filter((a) => !a.crew);
  assert.ok(!overlapsObstacle(w.map, p.x, p.y, OPENING.site.room - 1));
  assert.ok(RAMPART.middle[1] * w.arena.h - p.y < RAMPART.inner.r, 'within the inner wall');
  const [x, y] = onWall(w), d = Math.hypot(x - p.x, y - p.y);
  assert.ok(go(w, 12, has('wallReached'), { mx: (x - p.x) / d, my: (y - p.y) / d }), 'at the wall');
  assert.ok(w.time > 6, `${w.time}`);
  assert.equal(w.rally, null);
  go(w, 14, () => false, { at: [x, y + 40] });
  assert.ok(squad.every((a) => Math.hypot(a.x - x, a.y - y) < 500), 'nobody is left behind');
});

test('nobody of the squad stays caught at the inner gate on the way up', () => {
  for (const seed of [1, 4, 8]) {
    const w = createWorld(1, { seed }), p = w.player, squad = w.allies.filter((a) => !a.crew), [x, y] = onWall(w), d = Math.hypot(x - p.x, y - p.y);
    go(w, 12, has('wallReached'), { mx: (x - p.x) / d, my: (y - p.y) / d });
    go(w, 6, () => false, { at: [x, y + 40] });
    assert.ok(squad.every((a) => Math.hypot(a.x - x, a.y - y) < 500), `seed ${seed}`);
  }
});

test('only a few come for a minute, however long the way was; then all of them at once, and the night counts from there', () => {
  for (const wait of [2, 30]) {
    const w = createWorld(1, { seed: 5 }), at = onWall(w);
    let most = 0;
    go(w, wait, () => false);
    assert.ok(go(w, P.calm + 25, (evs) => { most = Math.max(most, w.enemies.length + w.tide.left); return evs.some((ev) => ev.type === 'surge'); }, { at }));
    assert.ok(w.time > wait + P.calm, `${w.time}`);
    assert.ok(Math.abs(nightTime(w) - RAMPART.calls.surge) < 0.1);
    assert.ok(Math.abs(dawnAt(w) - w.time - (w.mission.duration - RAMPART.calls.surge)) < 0.1);
    assert.equal(w.stats.playerDowns ?? 0, 0);
  }
});

test('who never goes to the wall does not hold up the night for good', () => {
  const w = createWorld(1, { seed: 5 });
  assert.ok(go(w, P.most + P.calm + RAMPART.calls.surge - P.at + 1, has('surge')));
});

test('a strike is tried on some who wait for it, nobody of ours spoils that, and it is ready again when it matters', () => {
  const w = createWorld(1, { seed: 5 }), at = onWall(w);
  assert.equal(strikeWanted(w), null);
  assert.ok(go(w, P.drill.after + 1, has('tryStrafing'), { at }));
  go(w, 25, () => false, { at });
  const d = strikeWanted(w);
  assert.ok(d && d.band.every((e) => !e.dead), 'they are still there');
  assert.ok(Math.hypot(d.x - at[0], d.y - at[1]) < 900, 'within a throw');
  launchStrike(w, STRIKE, d.x, d.y, 0, -1);
  for (const b of w.beacons) b.own = true;
  w.call.cooldowns[STRIKE] = 200;
  assert.ok(go(w, 20, has('strafingDone'), { at }));
  assert.equal(strikeWanted(w), null);
  assert.ok(go(w, P.calm, has('surge'), { at }));
  assert.equal(w.call.cooldowns[STRIKE], 0);
});

test('whoever has just lost the night starts on the wall, with a shorter wait and nothing to try', () => {
  const w = createWorld(1, { seed: 5, again: true }), at = onWall(w);
  assert.ok(Math.hypot(w.player.x - at[0], w.player.y - at[1]) < 400);
  assert.ok(go(w, P.again + RAMPART.calls.surge - P.at + 1, has('surge')));
  assert.equal(w.prelude.drill, null);
});

test('the mass shows on the horizon: a startled call, the people are to leave, the sirens, the order to the great guns, and only then do these fire, far out', () => {
  const w = createWorld(1, { seed: 5, again: true }), at = onWall(w), CALLS = ['massSeen', 'peopleFlee', 'surge', 'manGuns', 'gunsWake'], told = [], shots = [];
  let set = Infinity;
  go(w, P.again + 32, (evs) => {
    for (const ev of evs) {
      if (CALLS.includes(ev.type)) told.push(ev.type);
      if (ev.type !== 'sentryShot' || ev.kind !== 'siege') continue;
      assert.deepEqual(told, CALLS, 'nobody fires before the order');
      shots.push(Math.hypot(ev.tx - ev.x, ev.ty - ev.y));
      set = Math.min(set, nightTime(w));
    }
  }, { at });
  assert.deepEqual(told, CALLS);
  assert.ok(set - RAMPART.calls.guns > 2 && set - RAMPART.calls.guns < 7, `${set}`);
  assert.ok(shots.length >= 9 && shots.every((d) => d > 2500), `${Math.min(...shots)}`);
});
