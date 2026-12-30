// The nests of the canyon (config/nests.js): some lie open, two wear scutes, and the mother of them all stands under a shield that her glands feed in the middle of a
// carpet of growth. How she falls is up to the player: from afar, under strikes and guns, or by going in for the glands.
// Colossi are about (PROWLER): one crosses the valley far off before it has seen anybody (e.prowl: the way it takes), and some time after it has fallen others come.
// world.mother: {nest, name, x, y, shield (sim/shields.js), glands}, world.creep: the carpet while she lives (core/creep.js),
// world.told: the night's events so far, world.prizes: the nests that still have a mech for whoever breaks them, world.headsAt: when the places the swarm comes from are looked up again, world.prowler: {e (the first colossus), all [every one so far], fallen (how many of them), next (when more may come, null: none has fallen since the last came)}.
// Events, each once a night but for those marked *: nestPlates {x, y} (near the first with scutes), motherSeen {x, y}, motherShield {x, y}, glandDown* {x, y, left},
// giantInAsh {x, y}, giantNear {x, y}, giantMore* {x, y}.
import { ENEMIES, GARRISON, NESTS, NEST_HEADS, NEST_TOLD, PROWLER } from '../../config/index.js';
import { scaled } from '../../core/heads.js';
import { dist } from '../../core/math.js';
import { spawnEnemy } from '../enemies.js';
import { gentleWay, topNear } from '../nav.js';
import { raiseShield, takeShare } from '../shields.js';
import { gainReinforcement } from '../perks.js';
import { digIn } from './garrison.js';
import { land } from './landing.js';

/** How many of the night's nests still stand. */
export const nestsLeft = (world) => world.enemies.reduce((n, e) => n + (e.objective && !e.dead ? 1 : 0), 0);

export function setupNests(world) {
  const { w, h } = world.arena, spots = world.map.anchors.nests || [[0.2 * w, 0.25 * h], [0.78 * w, 0.3 * h], [0.5 * w, 0.82 * h]], nests = [];
  for (const [x, y, grade = 'nest'] of spots.slice(0, world.mission.nests)) {
    const nest = spawnEnemy(world, grade, x, y), force = digIn(world, nest, GARRISON[grade]);
    nest.objective = true;
    nest.breed = NESTS[grade].breed;
    nests.push(nest);
    if (NESTS[grade].shield) crown(world, nest, force.filter((e) => e.type === 'gland'));
  }
  world.prizes = nests.filter((e) => NESTS[e.type].reserve);
  world.creep = world.map.creep ?? null;
  world.told = new Set();
}

/** The mother gets her shield. */
function crown(world, nest, glands) {
  const { x, y, type } = nest;
  world.mother = { id: nest.id, name: ENEMIES[type].name, size: 'large', state: 'active', x, y, def: NESTS[type], shield: null, nest, glands, lit: glands.length };
  raiseShield(world, world.mother);
}

function tell(world, key, x, y) {
  if (world.told.has(key)) return;
  world.told.add(key);
  world.events.emit(key, { x, y });
}

export function updateNests(world, dt) {
  const { player: p } = world;
  for (const e of world.bigEnemies) {
    if (!e.scutes || e.dead) continue;
    const d = dist(p.x, p.y, e.x, e.y);
    if (d < NEST_TOLD[e.type]) tell(world, e.type === 'greatnest' ? 'nestPlates' : 'motherSeen', e.x, e.y);
  }
  land(world);
  reward(world);
  if (world.mother) tendMother(world);
  tendHeads(world);
  tendProwler(world);
  sendMore(world);
}

/** The ship sends a mech into reserve for each of the great ones that falls. */
function reward(world) {
  const fallen = world.prizes.filter((e) => e.dead);
  if (!fallen.length) return;
  for (const e of fallen) gainReinforcement(world, NESTS[e.type].reserve);
  world.prizes = world.prizes.filter((e) => !e.dead);
}

/** Every gland that dies takes its share of the shield along, the last one all that is left. */
function tendMother(world) {
  const m = world.mother, { nest, glands, shield, x, y } = m, left = glands.filter((g) => !g.dead).length;
  if (nest.dead) { world.mother = world.creep = null; return; }
  if (shield && shield.hp < shield.maxHp) tell(world, 'motherShield', x, y);
  if (left < m.lit) {
    const g = glands.find((o) => o.dead && !o.told);
    for (const o of glands) if (o.dead) o.told = true;
    if (shield) takeShare(world, m, left ? (m.lit - left) / glands.length : 1, g);
    world.events.emit('glandDown', { x: g.x, y: g.y, left });
    m.lit = left;
  }
}

/** In a canyon the swarm comes out of the open ground around the player's, through the narrow ways: never out of the rock, never where they stand. */
function tendHeads(world) {
  const { map: { anchors: { rooms } }, player: p, time } = world, { every, clear, most } = NEST_HEADS;
  if (!rooms || (world.assault && !world.horde) || time < world.headsAt) return;
  world.headsAt = time + every;
  world.heads = rooms.map(([[x, y], r]) => [x, y, dist(p.x, p.y, x, y) - r]).filter(([, , d]) => d > clear).sort((a, b) => a[2] - b[2]).slice(0, most).map(([x, y]) => [x, y]);
}

/** The one that walks by up on the rock, until it is hit, meets somebody or has come to the end of its way. */
function tendProwler(world) {
  const { time, player: p, arena: { w, h } } = world;
  if (!world.prowler) {
    if (time < PROWLER.at || world.dawn) return;
    const [from, along, down] = PROWLER.way.map(([u, v]) => [u * w, v * h]), [first, top] = [from, along].map((at) => topNear(world, at, PROWLER.top));
    const way = [first, ...gentleWay(world, first, top), ...gentleWay(world, top, down)], e = spawnEnemy(world, PROWLER.enemy, ...first, { walked: true });
    e.prowl = { way: way.slice(1), pace: PROWLER.pace };
    e.facing = Math.atan2(way[1][1] - way[0][1], way[1][0] - way[0][0]);
    world.prowler = { e, all: [e], fallen: 0, next: null };
    return;
  }
  const { e } = world.prowler;
  if (!e.prowl) return;
  if (time > PROWLER.at + PROWLER.seen) tell(world, 'giantInAsh', e.x, e.y);
  if (!e.dead && e.prowl.way.length && e.foughtAt < 0 && dist(p.x, p.y, e.x, e.y) > PROWLER.wakes) return;
  e.prowl = null;
  if (!e.dead) world.events.emit('bossArrive', { x: e.x, y: e.y, enemy: e.type, spots: [[e.x, e.y]] });
  tell(world, 'giantNear', e.x, e.y);
}

/** Some time after one has fallen others come over the rock, as many as may be about at once and are left of the night's, as long as a nest stands. */
function sendMore(world) {
  const { time, player: p, prowler: r, arena: { w, h } } = world;
  if (!r) return;
  const fallen = r.all.filter((e) => e.dead).length;
  if (fallen > r.fallen) Object.assign(r, { fallen, next: r.next ?? time + PROWLER.after });
  const n = Math.min(scaled(PROWLER.all, world.swarm) - r.all.length, scaled(PROWLER.most, world.swarm) - r.all.length + fallen);
  if (r.next === null || time < r.next || n <= 0 || !nestsLeft(world)) return;
  const spots = PROWLER.from.map(([u, v]) => [u * w, v * h]).sort((a, b) => dist(p.x, p.y, ...b) - dist(p.x, p.y, ...a)).slice(0, n);
  r.next = null;
  for (const spot of spots) r.all.push(spawnEnemy(world, PROWLER.enemy, ...spot, { walked: true }));
  const [[x, y]] = spots;
  world.events.emit('bossArrive', { x, y, enemy: PROWLER.enemy, spots });
  world.events.emit('giantMore', { x, y });
}
