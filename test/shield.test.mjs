// The energy shield over a large base of the swarm (sim/shields.ts): it stops what is shot at it, keeps what stands in it safe and the
// player out until it has been shot down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { explode } from '../src/sim/combat.ts';
import { shieldOver } from '../src/sim/shields.ts';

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
  explode(world, core.x, core.y, 200, 5000, { friendly: true });
  assert.ok(shield.hp < shot && whole(), 'worn by strikes, all in it whole');
  const generator = furnaces[0], dome = shieldOver(world, generator.x, generator.y).shield;
  const hitGenerator = () => explode(world, generator.x, generator.y, 200, 5000, { friendly: true });
  hitGenerator();
  assert.ok(dome.hp < dome.maxHp && whole(), 'the generator has its own shield');
  dome.hp = 1;
  hitGenerator();
  hitGenerator();
  assert.ok(generator.hp < generator.maxHp && core.hp === core.maxHp, 'the main shield covers only the base');
  shield.locked = true;
  const { hp } = shield;
  run(1, { fire: true });
  assert.equal(shield.hp, hp, 'a locked one holds');
  Object.assign(shield, { locked: false, hp: 1 });
  explode(world, core.x, core.y, 200, 5000, { friendly: true });
  run(DT, { fire: false });
  assert.equal(base.shield, null);
  assert.equal(events.filter(({ type, id }) => type === 'shieldDown' && id === base.id).length, 1);
  assert.ok(!core.sheltered && core.screened, 'the furnace screen still covers the core');
});

test('a dash and jump cannot breach the shield or trap the player against it', () => {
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
