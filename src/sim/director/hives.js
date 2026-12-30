// A nest that is attacked defends itself (world.hives: every nest of the night's work and the core of every base). As soon as the player or what they call down hits it, its shield or what feeds that, it
// swells and screams for HIVES.warn s, and then a pack pours out of its openings and out of the ground around it and goes for the player, wherever they are. After that it needs its `rest`,
// each its own. As its shield bursts or half of its hull is gone it answers at once, without another hit.
// A hive: {nest (enemy), parts (whom hitting counts as hitting it), owner (the base or world.mother: whose shield it is; null: none), out: a row of HIVES.out, met (the last hit it has answered),
// rest, warn (s left, 0: it does not stir), due (it stirs whatever its rest says), shielded, whole (half of its hull is not gone yet), post (of the crowd that sleeps around a nest: {alarm}; null: nobody sleeps)}.
// Events: nestStirs {id, x, y, enemy, t}, nestPours {id, x, y, enemy, n}.
import { ENEMIES, HIVES } from '../../config/index.js';
import { angleTo, dist2 } from '../../core/math.js';
import { crowding, muster } from '../crowd.js';
import { setState, spawnEnemy } from '../enemies.js';
import { findSpot } from '../spawn.js';
import { overlapsObstacle } from '../terrain.js';

const H = HIVES;

function hiveOf(nest, parts, owner, grade) {
  return { nest, parts: [nest, ...parts], owner, out: H.out[grade], met: -Infinity, rest: 0, warn: 0, due: false, shielded: !!owner?.shield, whole: true, post: null };
}

/** Who sleeps around a nest that lies open: they stand on a post that the alarm of any of them ends. */
function postCrowd(world, nest) {
  const G = H.guard[nest.type], post = { alarm: false }, { radius } = ENEMIES[nest.type], ring = G.gap.map((gap) => radius + gap);
  for (const type in G.of) {
    for (let i = Math.round(G.of[type] * crowding(world)); i > 0; i--) {
      const at = findSpot(world, nest.x, nest.y, ring, ENEMIES[type].radius);
      if (at) spawnEnemy(world, type, ...at, { post });
    }
  }
  return post;
}

function wakeCrowd(world, h) {
  for (const e of world.enemies) if (e.post === h.post) e.post = null;
  h.post = null;
}

/** Once the night has its nests and bases. */
export function setupHives(world) {
  const m = world.mother;
  world.hives = [
    ...world.enemies.filter((e) => e.objective && H.out[e.type]).map((e) => (e === m?.nest ? hiveOf(e, m.glands, m, e.type) : hiveOf(e, [], null, e.type))),
    ...world.bases.map((b) => hiveOf(b.core, b.furnaces, b, b.size)),
  ];
  for (const h of world.hives) if (H.guard[h.nest.type] && !h.nest.post) h.post = postCrowd(world, h.nest);
}

const lastHit = ({ parts, owner }) => parts.reduce((t, e) => Math.max(t, e.foughtAt), owner?.shield?.foughtAt ?? -Infinity);

/** Somewhere for one of the pack to come out, not at the player's feet: at the rim of the nest that faces them, or out of the ground around it. */
function wayOut(world, { nest }) {
  const { rng, player: p, map } = world, { radius } = ENEMIES[nest.type], toward = angleTo(nest.x, nest.y, p.x, p.y);
  let spot = [nest.x, nest.y];
  for (let i = 0; i < H.tries; i++) {
    const ground = rng.chance(H.ground.share), half = ground ? Math.PI : H.mouth.arc, r = radius + rng.range(...(ground ? H.ground : H.mouth).gap), a = toward + rng.range(-half, half);
    const x = nest.x + Math.cos(a) * r, y = nest.y + Math.sin(a) * r;
    if (!world.inArena(x, y, -20) || overlapsObstacle(map, x, y, 16)) continue;
    spot = [x, y];
    if (dist2(x, y, p.x, p.y) > H.clear ** 2) break;
  }
  return spot;
}

function stir(world, h) {
  const { id, x, y, type } = h.nest;
  h.warn = H.warn;
  h.due = false;
  setState(h.nest, 'stir', H.warn);
  world.events.emit('nestStirs', { id, x, y, enemy: type, t: H.warn });
}

function pour(world, h) {
  const { id, x, y, type } = h.nest, n = Math.round(h.out.n * crowding(world, H.mix));
  h.warn = 0;
  h.rest = h.out.rest;
  setState(h.nest, 'spawn', H.over);
  muster(world, { n, over: H.over, mix: H.mix, place: () => wayOut(world, h), opts: { emerge: H.emerge, from: h.nest, grudge: H.grudge, pay: H.pay } });
  world.events.emit('nestPours', { id, x, y, enemy: type, n });
}

/** What has happened to it since the last step. */
function feel(h) {
  const at = lastHit(h), hit = at > h.met, { nest } = h;
  h.met = Math.max(h.met, at);
  if (h.shielded && !h.owner.shield) { h.shielded = false; h.due = true; }
  if (h.whole && nest.hp < nest.maxHp / 2) { h.whole = false; h.due = true; }
  return hit;
}

/** By night only: after dawn nothing comes out any more. */
export function updateHives(world, dt) {
  const p = world.player;
  for (const h of world.hives) if (h.nest.dead && h.post) wakeCrowd(world, h);
  world.hives = world.hives.filter(({ nest }) => !nest.dead);
  for (const h of world.hives) {
    const hit = feel(h), { nest } = h;
    if (h.post && (hit || h.post.alarm || dist2(p.x, p.y, nest.x, nest.y) < (ENEMIES[nest.type].radius + H.wakes) ** 2)) wakeCrowd(world, h);
    h.rest = Math.max(0, h.rest - dt);
    if (h.nest.stun > 0) continue; // an EMP holds it
    if (h.warn > 0) {
      if ((h.warn -= dt) <= 0) pour(world, h);
    } else if (h.due || (hit && !h.rest)) stir(world, h);
  }
}
