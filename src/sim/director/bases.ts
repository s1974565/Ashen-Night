import type { Enemy, World } from '../types.ts';
import type { Base } from './types.ts';
import type { Variant } from '../../config/records.ts';
// The swarm's bases (world.bases): a hatchery with its garrison and guards at each map.anchors.bases, in one of three sizes (BASES.sizes).
// A base sleeps until the player comes near or hits it, but sends raids of its own all night; breaking its core brings the rest down and
// pays a bonus. A large one stands under a shield (sim/shields.ts), and its core is screened as long as one of its furnaces burns. A mission may have its own `bases`: what they are there otherwise than elsewhere.
// Events, all with {id, name, size, x, y}: raid {a, n}, baseAlert, coreBared, baseDown {r, salvage, score}.
import { BASES } from '../../config/index.ts';
import { dist2 } from '../../core/math.ts';
import { T } from '../../text/index.ts';
import { quicken } from '../calls.ts';
import { crowding } from '../crowd.ts';
import { spawnEnemy } from '../enemies.ts';
import { gainReinforcement } from '../perks.ts';
import { earn } from '../salvage.ts';
import { dropShield, raiseShield, shelter } from '../shields.ts';
import { joined } from './endless.ts';
import { furnacesOf, tendFurnaces } from './furnaces.ts';
import { digIn, postGuards } from './garrison.ts';
import { sendPack } from './packs.ts';

/** The part of the map, north, south, east or west, that a point lies farthest toward: as T.baseName counts them. */
function sideOf(world: World, positionX: number, positionY: number) {
  const dx = positionX / world.arena.w - 0.5, dy = positionY / world.arena.h - 0.5;
  if (Math.abs(dy) >= Math.abs(dx)) return dy < 0 ? 0 : 1;
  return dx > 0 ? 2 : 3;
}

/** In a breakthrough the guards turn up with their field (director/breach.ts). */
export function setupBases(world: World) {
  world.bases = world.map.anchors.bases.map(([positionX, positionY, size]) => {
    const base = raiseBase(world, positionX, positionY, size);
    if (!world.mission.stages) postGuards(world, base);
    return base;
  });
}

type Overrides = NonNullable<World['mission']['bases']>;

/** The row of BASES.sizes, with what the mission has otherwise. */
function defOf({ mission: { bases } }: World, size: string): Base['def'] {
  const def = BASES.sizes[size], own: Variant<Overrides[keyof Overrides]> | undefined = bases?.[size as keyof typeof bases];
  return own ? { ...def, ...own, core: { ...def.core, ...own.core }, raid: { ...def.raid!, ...own.raid }, reward: { ...def.reward, ...own.reward } } as Base['def'] : def;
}

/** Everything of a base stands on `post` for it: it does nothing until the base wakes. */
function raiseBase(world: World, positionX: number, positionY: number, size: string) {
  const def = defOf(world, size), { r: radius, core, raid, tough = 1 } = def, [px, py] = world.map.anchors.player;
  const site: Omit<Base, 'core'> & { core: Enemy | null } = { id: world.nextId++, size, def, name: T.baseName(def.label, sideOf(world, positionX, positionY)), x: positionX, y: positionY, r: radius, core: null, furnaces: [], lit: 0, shield: null,
    state: 'quiet', alarm: false, raidT: world.rng.range(...BASES.firstRaid), raids: !raid ? 0 : world.endless ? Infinity : raid.perNight };
  const base = Object.assign(site, { core: spawnEnemy(world, ('type' in core ? core.type : undefined) ?? 'nest', positionX, positionY, { post: site }) });
  base.core.hp = base.core.maxHp *= core.hp * tough;
  base.core.breed = core.breed;
  base.core.brood = core.brood;
  base.furnaces = furnacesOf(digIn(world, base.core, def.defences, { face: Math.atan2(py - positionY, px - positionX), post: base }));
  base.lit = base.furnaces.length;
  base.core.screened = base.lit > 0;
  if (def.shield) raiseShield(world, base);
  return base;
}

const tell = (
  world: World, event: "raid" | "baseDown" | "coreBared" | "baseAlert",
  { id, name, size, x: positionX, y: positionY }: Base, more?: Record<string, number>
) => world.events.emit(event, { id, name, size, x: positionX, y: positionY, ...more });

/** The posts are left: whoever stood on one hunts from now on. */
export function wakeBase(world: World, base: Base) {
  if (base.state === 'quiet') base.state = 'active';
  for (const enemy of world.enemies) if (enemy.post === base) enemy.post = null;
}

function sendRaid(world: World, base: Base) {
  const { mix, size, every } = base.def.raid!, player = world.player;
  base.raids--;
  base.raidT = world.rng.range(...every);
  const now = world.endless ? joined(mix, world.time) : mix, count = Math.round(size * crowding(world, now));
  sendPack(world, count, now, base.x, base.y);
  tell(world, 'raid', base, { a: Math.atan2(base.y - player.y, base.x - player.x), n: count });
}

/** The core is dead: the player's side gets its bonus. */
function breakBase(world: World, base: Base) {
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
export function bookBases(world: World) {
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
export function updateBases(world: World, deltaTime: number) {
  const player = world.player;
  for (const base of world.bases) {
    if (base.state === 'done') continue;
    const d2 = dist2(player.x, player.y, base.x, base.y);
    if (base.state === 'quiet' && (d2 < (base.r + BASES.alert) ** 2 || base.alarm)) {
      wakeBase(world, base);
      tell(world, 'baseAlert', base);
    }
    base.raidT -= deltaTime;
    if (base.raidT <= 0 && base.raids > 0 && !world.horde && d2 > base.r ** 2) sendRaid(world, base);
  }
}
