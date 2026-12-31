import type { Mother } from './types.ts';
import type { Enemy, World } from '../types.ts';
// The nests of the canyon (config/missions/nests.ts): some lie open, two wear scutes, and the mother of them all stands under a shield that her glands feed in the middle of a
// carpet of growth. How she falls is up to the player: from afar, under strikes and guns, or by going in for the glands.
// Colossi come one at a time (PROWLER). The first crosses the valley far off before it has seen anybody (e.prowl: the way it takes).
// world.mother: {nest, name, x, y, shield (sim/shields.ts), glands}, world.creep: the carpet while she lives (core/world/growth.ts),
// world.told: the night's events so far, world.prizes: the nests that still have a mech for whoever breaks them, world.headsAt: when the places the swarm comes from are looked up again.
// world.prowler: {e (latest colossus), sent (including it), next (earliest replacement time after it falls)}.
// Events, each once a night but for those marked *: nestPlates {x, y} (near the first with scutes), motherSeen {x, y}, motherShield {x, y}, glandDown* {x, y, left},
// giantInAsh {x, y}, giantNear {x, y}, giantMore* {x, y}.
import { ENEMIES, GARRISON, NESTS, NEST_HEADS, NEST_TOLD, PROWLER } from '../../config/index.ts';
import { scaled } from '../../core/battle/heads.ts';
import { dist } from '../../core/math.ts';
import { spawnEnemy } from '../enemies.ts';
import { gentleWay, topNear } from '../nav.ts';
import { raiseShield, takeShare } from '../shields.ts';
import { gainReinforcement } from '../perks.ts';
import { digIn } from './garrison.ts';
import { isSearching } from './signals.ts';
import { launchStrike } from '../calls.ts';
import { squadNow } from '../squad/room.ts';

/** Once, a moment after the player has set foot on the ground. */
function land(world: World) {
  const { mission: { landing }, player: { x, y } } = world;
  if (!landing || world.landed || world.time < landing.after) return;
  world.landed = true;
  launchStrike(world, 'squad', x, y, 0, -1, squadNow(world, landing.squad));
  for (const [beside, ahead] of landing.guns) launchStrike(world, 'sentry', x + beside, y - ahead, 0, -1, { guns: ['gun'] });
  world.events.emit('squadSent', { x, y });
}

/** How many of the night's nests still stand. */
export const nestsLeft = (world: World) => world.enemies.reduce((count, enemy) => count + (enemy.objective && !enemy.dead ? 1 : 0), 0);

const shielded = (def: typeof NESTS[string]): def is Mother['def'] => !!def.shield;

export function setupNests(world: World) {
  const { w: width, h: height } = world.arena, spots = world.map.anchors.nests || [[0.2 * width, 0.25 * height], [0.78 * width, 0.3 * height], [0.5 * width, 0.82 * height]], nests = [];
  for (const [positionX, positionY, grade = 'nest'] of spots.slice(0, world.mission.nests)) {
    const nest = spawnEnemy(world, grade, positionX, positionY), force = digIn(world, nest, GARRISON[grade] as Parameters<typeof digIn>[2]);
    nest.objective = true;
    const def = NESTS[grade];
    nests.push(nest);
    if (shielded(def)) crown(world, def, nest, force.filter((enemy) => enemy.type === 'gland'));
  }
  world.prizes = nests.filter((enemy) => NESTS[enemy.type].reserve);
  world.creep = world.map.creep ?? null;
  world.told = new Set();
}

/** The mother gets her shield. */
function crown(world: World, def: Mother['def'], nest: Enemy, glands: Enemy[]) {
  const { x: positionX, y: positionY, type } = nest;
  world.mother = { id: nest.id, name: ENEMIES[type].name, size: 'large', state: 'active', x: positionX, y: positionY, def,
    shield: null, nest, glands, lit: glands.length };
  raiseShield(world, world.mother);
}

function tell(world: World, key: 'nestPlates' | 'motherSeen' | 'motherShield' | 'giantInAsh' | 'giantNear', positionX: number, positionY: number) {
  const { told } = world;
  if (!told || told.has(key)) return;
  told.add(key);
  world.events.emit(key, { x: positionX, y: positionY });
}

export function updateNests(world: World, deltaTime: number) {
  const { player, prizes } = world;
  for (const enemy of world.bigEnemies) {
    if (!enemy.scutes || enemy.dead) continue;
    if (enemy.type !== 'greatnest' && enemy.type !== 'mothernest') continue;
    const distance = dist(player.x, player.y, enemy.x, enemy.y);
    if (distance < NEST_TOLD[enemy.type]) tell(world, enemy.type === 'greatnest' ? 'nestPlates' : 'motherSeen', enemy.x, enemy.y);
  }
  land(world);
  if (prizes) reward(world, prizes);
  if (world.mother) tendMother(world, world.mother);
  tendHeads(world);
  if (!world.dawn && !isSearching(world)) {
    tendProwler(world);
    sendMore(world);
  }
}

/** The ship sends a mech into reserve for each of the great ones that falls. */
function reward(world: World, prizes: Enemy[]) {
  const fallen = prizes.filter((enemy) => enemy.dead);
  if (!fallen.length) return;
  for (const enemy of fallen) gainReinforcement(world, NESTS[enemy.type].reserve);
  world.prizes = prizes.filter((enemy) => !enemy.dead);
}

/** Every gland that dies takes its share of the shield along, the last one all that is left. */
function tendMother(world: World, mother: Mother) {
  const { nest, glands, shield, x: positionX, y: positionY } = mother;
  const left = glands.filter((enemy) => !enemy.dead).length;
  if (nest.dead) { world.mother = world.creep = null; return; }
  if (shield && shield.hp < shield.maxHp) tell(world, 'motherShield', positionX, positionY);
  if (left < mother.lit) {
    const enemy = glands.find((enemy) => enemy.dead && !enemy.told);
    if (!enemy) throw new Error('Missing fallen gland');
    for (const enemy of glands) if (enemy.dead) enemy.told = true;
    if (shield) takeShare(world, mother, left ? (mother.lit - left) / glands.length : 1, enemy);
    world.events.emit('glandDown', { x: enemy.x, y: enemy.y, left });
    mother.lit = left;
  }
}

/** In a canyon the swarm comes out of the open ground around the player's, through the narrow ways: never out of the rock, never where they stand. */
function tendHeads(world: World) {
  const { map: { anchors: { rooms } }, player, positions, time } = world, { every, clear, most } = NEST_HEADS;
  if (!rooms || (world.assault && !world.horde) || time < world.headsAt) return;
  world.headsAt = time + every;
  world.heads = rooms
    .filter(([[x, y]]) => !positions?.some(post => post.x === x && post.y === y))
    .map(([[x, y], radius]) => ({ x, y, distance: dist(player.x, player.y, x, y) - radius }))
    .filter(room => room.distance > clear)
    .sort((first, second) => first.distance - second.distance)
    .slice(0, most)
    .map(({ x, y }) => [x, y]);
}

/** The one that walks by up on the rock, until it is hit, meets somebody or has come to the end of its way. */
function tendProwler(world: World) {
  const { time, player, arena: { w: width, h: height } } = world;
  if (!world.prowler) {
    if (time < PROWLER.at || !nestsLeft(world)) return;
    const [from, along, down] = PROWLER.way.map(([offsetX, offsetY]): [number, number] => [offsetX * width, offsetY * height]), [first, top] = [from, along].map((at) => topNear(world, at, PROWLER.top));
    const way = [first, ...gentleWay(world, first, top), ...gentleWay(world, top, down)], enemy = spawnEnemy(world, PROWLER.enemy, ...first, { walked: true });
    enemy.prowl = { way: way.slice(1), pace: PROWLER.pace };
    enemy.facing = Math.atan2(way[1][1] - way[0][1], way[1][0] - way[0][0]);
    world.prowler = { e: enemy, sent: 1, next: null };
    return;
  }
  const { e: enemy } = world.prowler;
  if (!enemy.prowl) return;
  if (time > PROWLER.at + PROWLER.seen) tell(world, 'giantInAsh', enemy.x, enemy.y);
  if (!enemy.dead && enemy.prowl.way.length && enemy.foughtAt < 0 && dist(player.x, player.y, enemy.x, enemy.y) > PROWLER.wakes) return;
  enemy.prowl = null;
  if (!enemy.dead) world.events.emit('bossArrive', { x: enemy.x, y: enemy.y, enemy: enemy.type, spots: [[enemy.x, enemy.y]] });
  tell(world, 'giantNear', enemy.x, enemy.y);
}

/** A fall starts the wait for the next colossus. The swarm setting can change during that wait. */
function sendMore(world: World) {
  const { time, player, prowler, arena: { w: width, h: height }, swarm } = world;
  if (!prowler?.e.dead) return;
  prowler.next ??= time + PROWLER.after;
  if (time < prowler.next || prowler.sent >= scaled(PROWLER.all, swarm) || !nestsLeft(world)) return;
  const [spot] = PROWLER.from.map(([x, y]): [number, number] => [x * width, y * height])
    .sort((start, end) => dist(player.x, player.y, ...end) - dist(player.x, player.y, ...start));
  prowler.e = spawnEnemy(world, PROWLER.enemy, ...spot, { walked: true });
  prowler.sent++;
  prowler.next = null;
  const [x, y] = spot;
  world.events.emit('bossArrive', { x, y, enemy: PROWLER.enemy, spots: [spot] });
  world.events.emit('giantMore', { x, y });
}
