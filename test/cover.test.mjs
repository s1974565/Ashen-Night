import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, GAME, PLAYER } from '../src/config/index.ts';
import { besideGate } from '../src/core/world/gate.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { beamLine } from '../src/sim/enemies/beams.ts';
import { addHazard } from '../src/sim/hazards.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

/** The dam with nobody there but the player and a giant that does nothing by itself, before the first gate. */
function dam() {
  const w = createWorld('defence', { seed: 3, giant: false }), [gate] = w.structures;
  w.mission.events.length = w.allies.length = w.sentries.length = w.enemies.length = w.bigEnemies.length = 0;
  w.mission.phases = [{ t: 0, rate: 0, formation: 'mites' }];
  const [x, y] = besideGate(gate, 0, -500), e = Object.assign(spawnEnemy(w, 'colossus', x, y), { hp: 1e9, maxHp: 1e9, facing: Math.PI / 2 + gate.rot });
  return { w, gate, e };
}

/** What an attack {kind..} of e does to a player who stands at `at` until it is over. */
function takes(w, e, at, attack) {
  const p = w.player;
  e.cds = { sweep: 99, quake: 99, slam: 99, beam: 99, barrage: 99, summon: 99 };
  addHazard(w, { t: 0.1, owner: e, ...attack });
  let lost = 0;
  for (let t = 0; t < 4; t += GAME.fixedDt) {
    Object.assign(p, { x: at[0], y: at[1], z: 0, mode: 'mech', hp: p.maxHp, iframes: 0 });
    Object.assign(e, { state: 'recover', st: 9 });
    stepWorld(w, emptyInput(), GAME.fixedDt);
    for (const ev of w.events.drain()) if (ev.type === 'hurt') lost += ev.amount;
  }
  return lost;
}
const beamAt = (e, [x, y], w) => ({ ...beamLine(e, x, y, 'player', 100, ENEMIES[e.type].beam.mouth), w: 72, active: 1.4, dps: 140, runs: true, once: true, source: 'beam', ...w });

test('a gate intercepts a giant’s beam and protects the player behind it', () => {
  const front = dam(), at = besideGate(front.gate, 0, 25), lost = takes(front.w, front.e, at, beamAt(front.e, at));
  assert.ok(lost > 0 && lost <= PLAYER.mech.hp * ENEMIES.colossus.most + 1, `${lost}`);
  const back = dam(), foot = besideGate(back.gate, 0, 230), was = back.gate.hp;
  assert.equal(takes(back.w, back.e, foot, beamAt(back.e, foot, { batter: 500 })), 0);
  assert.ok(back.w.hazards.length === 0 && back.gate.hp < was, 'the gate is no cover for itself');
});
