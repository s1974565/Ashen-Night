// The swarm's bases (world.bases): a hatchery with its garrison and guards at each map.anchors.bases, in one of three sizes (BASES.sizes).
// A base sleeps until the player comes near or hits it, but sends raids of its own all night; breaking its core brings the rest down and
// pays a bonus. A large one stands under a shield (sim/shields.js), and its core is screened as long as one of its furnaces burns. A mission may have its own `bases`: what they are there otherwise than elsewhere.
// Events, all with {id, name, size, x, y}: raid {a, n}, baseAlert, coreBared, baseDown {r, salvage, score}.
import { BASES } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { T } from '../../text/index.js';
import { quicken } from '../calls.js';
import { crowding } from '../crowd.js';
import { spawnEnemy } from '../enemies.js';
import { gainReinforcement } from '../perks.js';
import { earn } from '../salvage.js';
import { dropShield, raiseShield, shelter, takeShare } from '../shields.js';
import { joined } from './endless.js';
import { furnacesOf, tendFurnaces } from './furnaces.js';
import { digIn, postGuards } from './garrison.js';
import { sendPack } from './packs.js';

/** The part of the map, north, south, east or west, that a point lies farthest toward: as T.baseName counts them. */
function sideOf(world, x, y) {
  const dx = x / world.arena.w - 0.5, dy = y / world.arena.h - 0.5;
  if (Math.abs(dy) >= Math.abs(dx)) return dy < 0 ? 0 : 1;
  return dx > 0 ? 2 : 3;
}

/** In a breakthrough the guards turn up with their field (director/breach.js). */
export function setupBases(world) {
  world.bases = world.map.anchors.bases.map(([x, y, size]) => {
    const base = raiseBase(world, x, y, size);
    if (!world.mission.stages) postGuards(world, base);
    return base;
  });
}

/** The row of BASES.sizes, with what the mission has otherwise. */
function defOf({ mission: { bases } }, size) {
  const def = BASES.sizes[size], own = bases?.[size];
  return own ? { ...def, ...own, core: { ...def.core, ...own.core }, raid: { ...def.raid, ...own.raid }, reward: { ...def.reward, ...own.reward } } : def;
}

/** Everything of a base stands on `post` for it: it does nothing until the base wakes. */
function raiseBase(world, x, y, size) {
  const def = defOf(world, size), { r, core, raid, tough = 1 } = def, [px, py] = world.map.anchors.player;
  const base = { id: world.nextId++, size, def, name: T.baseName(def.label, sideOf(world, x, y)), x, y, r, core: null, furnaces: [], lit: 0, shield: null,
    state: 'quiet', alarm: false, raidT: world.rng.range(...BASES.firstRaid), raids: !raid ? 0 : world.endless ? Infinity : raid.perNight };
  base.core = spawnEnemy(world, core.type ?? 'nest', x, y, { post: base });
  base.core.hp = base.core.maxHp *= core.hp * tough;
  base.core.breed = core.breed;
  base.core.brood = core.brood;
  base.furnaces = furnacesOf(digIn(world, base.core, def.defences, { face: Math.atan2(py - y, px - x), post: base }));
  base.lit = base.furnaces.length;
  base.core.screened = base.lit > 0;
  if (def.shield) raiseShield(world, base);
  return base;
}

const tell = (world, event, { id, name, size, x, y }, more) => world.events.emit(event, { id, name, size, x, y, ...more });

/** The posts are left: whoever stood on one hunts from now on. */
export function wakeBase(world, base) {
  if (base.state === 'quiet') base.state = 'active';
  for (const e of world.enemies) if (e.post === base) e.post = null;
}

function sendRaid(world, base) {
  const { mix, size, every } = base.def.raid, p = world.player;
  base.raids--;
  base.raidT = world.rng.range(...every);
  const now = world.endless ? joined(mix, world.time) : mix, n = Math.round(size * crowding(world, now));
  sendPack(world, n, now, base.x, base.y);
  tell(world, 'raid', base, { a: Math.atan2(base.y - p.y, base.x - p.x), n });
}

/** The core is dead: the player's side gets its bonus. */
function breakBase(world, base) {
  const { salvage, cooldownCut, score, reinforce } = base.def.reward;
  wakeBase(world, base);
  if (base.shield) dropShield(world, base); // dawn put out its core
  base.state = 'done';
  quicken(world, cooldownCut);
  world.stats.bases++;
  if (world.endless) {
    world.stats.sideScore += score;
    if (reinforce) gainReinforcement(world, reinforce);
  } else earn(world, 'bases', salvage);
  tell(world, 'baseDown', base, { r: base.r, salvage, score });
}

/** What the player has broken of the bases since the last step: furnaces, then the core. */
export function bookBases(world) {
  shelter(world);
  for (const base of world.bases) {
    if (base.state === 'done') continue;
    const { core } = base;
    if (core.screened && !tendFurnaces(world, base)) {
      core.screened = false;
      tell(world, 'coreBared', base);
    }
    if (core.dead) breakBase(world, base);
  }
}

/** Bases that stand: the player's coming wakes them, and raids set off, but not from under the player's feet. */
export function updateBases(world, dt) {
  const p = world.player;
  for (const base of world.bases) {
    if (base.state === 'done') continue;
    const d2 = dist2(p.x, p.y, base.x, base.y);
    if (base.state === 'quiet' && (d2 < (base.r + BASES.alert) ** 2 || base.alarm)) {
      wakeBase(world, base);
      tell(world, 'baseAlert', base);
    }
    base.raidT -= dt;
    if (base.raidT <= 0 && base.raids > 0 && !world.horde && d2 > base.r ** 2) sendRaid(world, base);
  }
}
