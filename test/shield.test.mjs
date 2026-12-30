// The energy shield over a large base of the swarm (sim/shields.ts): it stops what is shot at it, keeps what stands in it safe and the
// player out until it has been shot down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { explode } from '../src/sim/combat.ts';
import { raiseDome, wearDome } from '../src/sim/domes.ts';
import { takeShare, wearShield } from '../src/sim/shields.ts';
import { DOME_HULL } from '../src/config/index.ts';

const DT = 1 / 60, SKIRMISH = { biome: 'ashplain', size: 'large', settlement: 'outpost' };

/** Free play with the player `far` south of the middle of the large base, looking at it: {world, base, run(seconds, input)}. */
function before(far) {
  const world = createWorld('skirmish', { seed: 5, skirmish: SKIRMISH, loadout: ['barrage'] }), { player } = world;
  const base = world.bases.find(({ size }) => size === 'large');
  Object.assign(player, { x: base.x, y: base.y + far });
  const input = Object.assign(emptyInput(), { ax: base.x, ay: base.y, tx: base.x, ty: base.y, yaw: -Math.PI / 2 });
  const events = [];
  return { world, base, player, events, run(seconds, more, each = () => {}) {
    for (let t = 0; t < seconds; t += DT) {
      player.hp = player.maxHp;
      stepWorld(world, Object.assign(input, more), DT);
      events.push(...world.events.drain());
      each();
    }
  } };
}

test('shots and blasts wear the shield of a large base, and nothing in it is hurt before it is gone', () => {
  const { world, base, events, run } = before(700), { shield, core, furnaces } = base, whole = () => [core, ...furnaces].every((e) => e.hp === e.maxHp);
  run(3, { fire: true });
  const shot = shield.hp;
  assert.ok(shot < shield.maxHp, 'worn by the main gun');
  for (const { x, y } of furnaces) explode(world, x, y, 200, 5000, { friendly: true });
  assert.ok(shield.hp < shot && whole(), 'worn by strikes, all in it whole');
  shield.locked = true;
  const { hp } = shield;
  run(1, { fire: true });
  assert.equal(shield.hp, hp, 'a locked one holds');
  Object.assign(shield, { locked: false, hp: 1 });
  run(1, { fire: true });
  assert.equal(base.shield, null);
  assert.equal(events.filter(({ type }) => type === 'shieldDown').length, 1);
  explode(world, furnaces[0].x, furnaces[0].y, 200, 5000, { friendly: true });
  assert.ok(!whole(), 'open to strikes once it is gone');
});

test('the player cannot get into a shield, on foot, dashing or in a jump, and gets away from it again', () => {
  const { base, player, run } = before(520), { shield } = base;
  const off = () => Math.hypot(player.x - base.x, player.y - base.y), way = (sign) => ({ mx: sign * (player.x - base.x) / off(), my: sign * (player.y - base.y) / off() });
  let nearest = Infinity;
  for (let i = 0; i < 6; i++) {
    run(1, { ...way(-1), dash: true, jump: true }, () => { nearest = Math.min(nearest, off()); });
    run(0.2, { dash: false, jump: false });
  }
  assert.ok(nearest > shield.r * 0.9 && nearest < shield.r + 60, `came as near as ${nearest.toFixed(0)}`);
  run(1.5, way(1));
  assert.ok(off() > shield.r + 150, 'walks away from it');
});

test('a dome of either side comes back slowly once the fire on it lets up, and what a gland took along stays gone', () => {
  const { world, base, run } = before(900), { shield } = base, { rest, mend } = DOME_HULL;
  const alone = () => { for (const list of [world.enemies, world.bigEnemies, world.allies, world.sentries]) list.length = 0; };
  run(DT, {}, alone);
  const own = raiseDome(world, { radius: 200, dome: { h: 0.6, hp: 1000 } }, base.x, base.y + 1400), domes = [shield, own], share = () => domes.map((d) => d.hp / d.maxHp);
  wearShield(world, base, shield.maxHp / 2, base.x, base.y, 0);
  wearDome(world, own, own.maxHp / 2 / world.diff.enemyDmg, own.x, own.y, 0);
  run(rest - 0.5, {}, alone);
  for (const s of share()) assert.ok(Math.abs(s - 0.5) < 1e-6, `not at once: ${s}`);
  run(5.5, {}, alone);
  for (const s of share()) assert.ok(Math.abs(s - 0.5 - 5 * mend) < mend, `slowly: ${s}`);
  takeShare(world, base, 0.4, base);
  run(rest + 1 / mend, {}, alone);
  assert.ok(Math.abs(shield.hp / shield.maxHp - 0.6) < 1e-6 && own.hp > own.maxHp * 0.97, `${share()}`); // who has just come may have bitten into it once
});
