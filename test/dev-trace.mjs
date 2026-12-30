// node test/dev-trace.mjs NIGHT [SEED] [CHECKOUT]
// Compare stdout across revisions on the same Node version. A checkpoint every 30 s narrows the first divergent step.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [night = '7', seed = '3', checkout = '.'] = process.argv.slice(2);
const extension = existsSync(resolve(checkout, 'src/sim/world.ts')) ? 'ts' : 'js';
const source = (file) => import(pathToFileURL(resolve(checkout, file)));
const { createWorld, stepWorld } = await source(`src/sim/world.${extension}`);
const { GAME } = await source(`src/config/index.${extension}`);
const { HUMAN, createBot } = await source('test/bot.mjs');

const world = createWorld(Number(night), { seed: Number(seed), loadout: ['barrage', 'sentry', 'resupply', 'squad'] });
const play = createBot({ human: HUMAN, wary: true });
const trace = createHash('sha256');
const record = (value) => trace.update(JSON.stringify(value)).update('\n');
const pose = ({ id, type, x, y, z, hp, facing, dead, slabs }) => [id, type, x, y, z, hp, facing, dead, slabs];
const second = Math.round(1 / GAME.fixedDt);
let tick = 0;
while (world.status === 'running' && tick < 1500 * second) {
  const input = play(world);
  stepWorld(world, input, GAME.fixedDt);
  tick++;
  record([tick, input, pose(world.player), world.nextId, world.enemies.length]);
  for (const event of world.events.drain()) {
    // Events may refer to the world through a live entity. Keep the ordered scalar payload.
    record(Object.entries(event).filter(([, value]) => value === null || typeof value !== 'object'));
  }
  if (tick % second === 0) {
    const { tide } = world;
    record([world.time, world.stats, tide && [tide.clock, tide.left, tide.lost, tide.came]]);
    for (const group of [world.enemies, world.allies, world.sentries, world.structures, world.trucks]) record(group.map(pose));
  }
  if (tick % (30 * second) === 0) console.log(tick, trace.copy().digest('hex'));
}
record([world.status, world.stats, world.time, world.rng.next()]);
console.log(night, seed, tick, world.status, world.stats.kills, trace.digest('hex'));
