// What a giant's beam, stamp and shells do not get through (sim/terrain/cover.ts), and whom they are for (sim/enemies/marks.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, ENEMY_AI, GAME, PLAYER } from '../src/config/index.ts';
import { besideGate } from '../src/core/world/gate.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { beamLine } from '../src/sim/enemies/beams.ts';
import { drawMark } from '../src/sim/enemies/marks.ts';
import { addHazard } from '../src/sim/hazards.ts';
import { coverOn, heightAt, landsAt } from '../src/sim/terrain.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

/** The dam with nobody there but the player and a giant that does nothing by itself, before the first gate. */
function dam(type = 'colossus', ahead = 500) {
  const w = createWorld('defence', { seed: 3, giant: false }), [gate] = w.structures;
  w.mission.events.length = w.allies.length = w.sentries.length = w.enemies.length = w.bigEnemies.length = 0;
  w.mission.phases = [{ t: 0, rate: 0, mix: { mite: 1 } }];
  const [x, y] = besideGate(gate, 0, -ahead), e = Object.assign(spawnEnemy(w, type, x, y), { hp: 1e9, maxHp: 1e9, facing: Math.PI / 2 + gate.rot });
  return { w, gate, e, mouth: [x, y, heightAt(w.map, x, y) + ENEMIES[type].height * ENEMIES[type].beam.mouth] };
}
const chest = (w, [x, y]) => [x, y, heightAt(w.map, x, y) + ENEMY_AI.aimZ.mech];

/** What an attack {kind..} of e does to a player who stands at `at` until it is over. */
function takes(w, e, at, attack) {
  const p = w.player;
  e.cds = { sweep: 99, quake: 99, slam: 99, beam: 99, barrage: 99, summon: 99 };
  addHazard(w, { t: 0.1, owner: e, ...attack });
  let lost = 0;
  for (let t = 0; t < 4; t += GAME.fixedDt) {
    Object.assign(p, { x: at[0], y: at[1], z: 0, mode: 'mech', hp: p.maxHp, iframes: 0 });
    Object.assign(e, { x: attack.from?.[0] ?? e.x, state: 'recover', st: 9 });
    stepWorld(w, emptyInput(), GAME.fixedDt);
    for (const ev of w.events.drain()) if (ev.type === 'hurt') lost += ev.amount;
  }
  return lost;
}
const beamAt = (e, [x, y], w) => ({ ...beamLine(e, x, y, 'player', 100, ENEMIES[e.type].beam.mouth), w: 72, active: 1.4, dps: 140, runs: true, once: true, source: 'beam', ...w });

test('on the bridge over a gate one is seen by the giants before it; behind the gate and behind a pier nobody is', () => {
  for (const type of ['colossus', 'massif']) {
    const { w, gate, mouth } = dam(type), open = (at) => coverOn(w.map, mouth, chest(w, at)) === 1;
    assert.ok(open(besideGate(gate, 0, 20)), `${type}: on the bridge`);
    if (type === 'massif') continue; // it looks over the gate
    assert.ok(!open(besideGate(gate, 0, 230)), 'at the foot of it');
    const pier = w.map.obstacles.find((o) => o.style === 'pier' && Math.hypot(o.x - gate.x, o.y - gate.y) < 260);
    const away = Math.hypot(pier.x - mouth[0], pier.y - mouth[1]), behind = [0, 1].map((i) => mouth[i] + ([pier.x, pier.y][i] - mouth[i]) * ((away + 60) / away));
    assert.ok(!open(behind), 'behind the pier');
  }
});

test('a beam ends at what is in its way: it hurts whoever is seen from its mouth, by no more than its share, and nobody behind the gate; the gate itself is struck', () => {
  const front = dam(), at = besideGate(front.gate, 0, 25), lost = takes(front.w, front.e, at, beamAt(front.e, at));
  assert.ok(lost > 100 && lost <= PLAYER.mech.hp * ENEMIES.colossus.most + 1, `${lost}`);
  const back = dam(), foot = besideGate(back.gate, 0, 230), was = back.gate.hp;
  assert.equal(takes(back.w, back.e, foot, beamAt(back.e, foot, { batter: 500 })), 0);
  assert.ok(back.w.hazards.length === 0 && back.gate.hp < was, 'the gate is no cover for itself');
});

test('the stamp of a giant in the river does not reach whoever stands up on the gate, but whoever stands beside it', () => {
  const stamp = ({ x, y }, w) => ({ kind: 'circle', x, y, r: 400, damage: 120, from: [x, y, heightAt(w.map, x, y) + ENEMY_AI.cover.blow], low: true, source: 'slam', big: true });
  const up = dam('colossus', 200), beside = dam('colossus', 500);
  assert.equal(takes(up.w, up.e, besideGate(up.gate, 0, 60), stamp(up.e, up.w)), 0);
  assert.ok(takes(beside.w, beside.e, [beside.e.x + 160, beside.e.y - 40], stamp(beside.e, beside.w)) > 60);
});

test('what flies in an arc comes down where it was meant to on open ground, and before that on a slope in its way', () => {
  const { w, gate } = dam(), [x, y] = besideGate(gate, 0, -400), from = besideGate(gate, 0, -900);
  assert.deepEqual(landsAt(w.map, ...from, x, y), [x, y]);
  const [bx, by] = besideGate(gate, 0, 110), hit = landsAt(w.map, ...from, bx, by);
  assert.ok(heightAt(w.map, ...hit) >= heightAt(w.map, bx, by) - 1);
});

test('a giant goes for the player one time in three where others are in reach, only for one it was hurt by or has near, and never two at once', () => {
  const { w, e } = dam('colossus', 900), p = w.player, [x, y] = [e.x + 60, e.y + 800];
  const share = (n = 600) => { let k = 0; for (let i = 0; i < n; i++) if (drawMark(w, e, 0, 2000)?.kind === 'player') k++; return k / n; };
  Object.assign(p, { x, y, mode: 'mech' });
  assert.equal(share(), 0, 'far off, and it has done nothing to it');
  e.foughtAt = w.time;
  assert.ok(Math.abs(share() - ENEMY_AI.marks.player) < 0.08, `${share()}`);
  w.structures.length = 0;
  w.map.obstacles.length = 0;
  assert.equal(share(), 1, 'nobody else is there');
  w.playerMarked = w.time + 3;
  assert.equal(drawMark(w, e, 0, 2000), null, 'another one has them in its sights');
});
