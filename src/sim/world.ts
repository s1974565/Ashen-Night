import type { Mix, Mods, WorldOptions, Input, Enemy, World, EventPayloads } from './types.ts';
import type { GameMap } from './terrain.ts';
import type { Mission } from './director.ts';
import type { MissionId } from '../config/index.ts';
import type { Steps } from '../core/tasks.ts';
// World: creates the simulation state for one mission and advances it by fixed steps.
// Pure logic, no DOM, so it runs in tests. Rendering and audio read world state and drain world.events.
import { CAPITAL, MISSIONS, DIFFICULTY, PLAYER, ENEMY_AI, FIRST_LOADOUT, FIRST_WEAPON, SHIP, UPGRADES, STRIKES, WEAPONS } from '../config/index.ts';
import { ALL_ABILITIES, isAllowed, NIGHT_SALT } from '../core/campaign/progress.ts';
import { createArsenal, rocketReload } from '../core/campaign/arsenal.ts';
import { createRng } from '../core/rng.ts';
import { runNow } from '../core/tasks.ts';
import { SpatialGrid } from '../core/spatial.ts';
import { EventQueue } from '../core/events.ts';
import { createQueue } from './crowd.ts';
import { createPlayer, updateOpening, updatePlayer, updateRespawn } from './player.ts';
import { updateCaches, updateZones } from './finds.ts';
import { updateWrecks } from './wrecks.ts';
import { createCallState, updateCallInput, updateBeacons, updateStrikes, updateFields } from './calls.ts';
import { createGunShip, updateGunnery } from './gunnery.ts';
import { updateSentries } from './sentries.ts';
import { createTide, updateTide } from './tide.ts';
import { updateWings } from './wing.ts';
import { updateFleet } from './fleet.ts';
import { updateCarriers } from './carriers.ts';
import { mendDomes } from './domehull.ts';
import { updatePickups } from './supply.ts';
import { updatePeople } from './people.ts';
import { updateWard } from './ward.ts';
import { updateEnemies, updateHazards, updateEnemyShots } from './enemies.ts';
import { createAllies, updateAllies } from './allies.ts';
import { buildNav } from './nav.ts';
import { createOwnFire, tellOwnFire, updateBullets, updateEmbers, updatePendingBlasts } from './combat.ts';
import { updateResidents } from './residents.ts';
import { buildMapSteps, skirmishRecipe, skirmishArena } from './worldgen/index.ts';
import { manObjective, setupDirector, updateDirector } from './director.ts';
import { openLedger } from './salvage.ts';

/**
 * An input with nothing pressed; the app fills one of these each step. Free play adds `extract` (pressed this step:
 * call the dropship when world.canExtract) and `pick` (0..2 takes that perk offer from world.picks, -1 none).
 */
export function emptyInput(): Input {
  return { mx: 0, my: 0, ax: 0, ay: 0, tx: undefined, ty: undefined, yaw: 0, pitch: 0, fire: false, alt: false, dash: false, jump: false,
    firePressed: false, altPressed: false, codes: [], throwPressed: false, cancel: false, extract: false, pick: -1 };
}

const lvl = (upgrades: Mix, id: string) => upgrades?.[id] || 0;

/** The rng seed of a mission: a per-campaign (or per-skirmish) seed mixed with the night, or a fixed one per night. */
function worldSeed(missionId: MissionId, seed?: number) {
  const night = typeof missionId === 'number' ? missionId : 0;
  if (seed === undefined) return (night || 1) * NIGHT_SALT;
  return (Math.imul(seed | 0, 2654435761) ^ Math.imul(night + 1, NIGHT_SALT)) >>> 0;
}

/** Free play's maps come from the seed as it is, which the share codes players have passed on rely on. */
const mapSeed = (missionId: MissionId, seed?: number) => (missionId === 'skirmish' && seed !== undefined ? seed : worldSeed(missionId, seed));

/** The mission with the way it sees the capital and the building the player chose to stand by. */
const tonight = (missionId: MissionId, mods: Mods | undefined): Mission => ({
  ...MISSIONS[missionId], capital: CAPITAL.views[missionId] ?? null,
  ...(mods?.defendTarget && { defendTarget: mods.defendTarget })
} as Mission);

/**
 * Step generator: the battlefield of buildWorld(missionId, opts), from opts.seed, opts.skirmish and what opts.mods say is defended. It has an rng of its own, so the
 * fight on it is the same whether the map is made ahead (and passed as opts.map) or by buildWorld.
 */
export function buildMissionMap(missionId: MissionId, { seed, skirmish, mods }: WorldOptions = {}) {
  const mission = tonight(missionId, mods), rng = createRng(mapSeed(missionId, seed)), free = missionId === 'skirmish';
  const source = free ? skirmishRecipe(skirmish, rng) : mission.recipe ?? missionId;
  const [width, height] = free ? skirmishArena(skirmish?.size) : mission.arena;
  return buildMapSteps(source as Parameters<typeof buildMapSteps>[0], rng, { w: width, h: height }, mission);
}

/** buildMissionMap and buildWorld in one go (tests, dev harnesses). */
export const missionMap = (missionId: MissionId, opts?: WorldOptions): GameMap => runNow(buildMissionMap(missionId, opts));
export const createWorld = (missionId: MissionId, opts?: WorldOptions): World => runNow(buildWorld(missionId, opts));

/**
 * Step generator: the simulation state of one mission, ready to step.
 * @param {number|'defence'|'breach'|'skirmish'} missionId 1..7, 'defence' (holding three lines), 'breach' (breaking through three) or
 * 'skirmish' (endless free play)
 * @param {object} opts { seed, difficulty, loadout: string[], weapon (WEAPONS), abilities: string[] (ABILITIES; all without it),
 *   upgrades: {id: level}, strikeLevels: {strike id: level}, mods: {...story effects}, swarm (how many machines come, × the usual),
 *   map (a finalized map to play on), skirmish ({biome, settlement, size, weather, time} for 'skirmish'),
 *   again (the player has just lost this night: it may begin shorter),
 *   replay (a past night played again: its parts count for nothing),
 *   giant (true / false: the giant comes / stays away, whatever the campaign's seed says) }
 */
export function* buildWorld(missionId: MissionId, opts: WorldOptions = {}): Steps<World> {
  const mods = opts.mods || {}, base = tonight(missionId, mods);
  const mission = { ...base, events: base.events.map((scriptEvent) => ({ ...scriptEvent })), sides: (base.sides || []).map((otherEvent) => ({ ...otherEvent })), phases: base.phases };
  const up = opts.upgrades || {};
  const rng = createRng(worldSeed(missionId, opts.seed));
  const map = opts.map ?? (yield* buildMissionMap(missionId, opts));
  const { w: width, h: height } = map.arena;
  mission.arena = [width, height];

  const state: Omit<World, 'nav' | 'player' | 'forEnemiesNear' | 'call' | 'arsenal' | 'ship'> = {
    missionId, mission, mods, rng, map, replay: !!opts.replay, again: !!opts.again,
    arena: { w: width, h: height },
    difficulty: opts.difficulty || 'normal', diff: DIFFICULTY[opts.difficulty || 'normal'],
    time: 0, status: 'running', nextId: 1, turn: 0, // whose turn it is of those far off to think (enemies.ts)
    reinforce: DIFFICULTY[opts.difficulty || 'normal'].reinforce, respawn: null, opening: null,
    enemies: [], bigEnemies: [], rising: [], enemyShots: [], allies: [], bullets: [], hazards: [], telegraphs: 0, beacons: [], strikes: [], fields: [], sentries: [], wings: [], carriers: [], toBring: { list: [], from: 0, n: 0 }, pickups: [],
    structures: [], trucks: [], decals: [], platforms: [], convoy: null, trains: [], embers: [], residents: null, exodus: null, boss: null, bossNext: {}, playerMarked: 0, wreck: null, mechPending: false,
    pendingBlasts: [], // queued chain blasts and falling towers (combat.updatePendingBlasts)
    obstacleHits: new Map(), // obstacle id -> time of its last obstacleHit event
    zone: { t: 0, current: null, seen: new Map() },
    endless: null,
    heads: null, rally: null, // where the swarm must come from ([[x, y]..]) and where reinforcements drop, if the mission says so
    held: 0, // s dawn is late (director/dawn.ts)
    front: null, packs: null, assault: null, // the side the swarm leans on, its stream and its announced or running assault (director/)
    horde: null, // what is on its way of it, and then nothing else sets off (director/horde.ts)
    musters: [], burrows: [], // crowds on their way out of the ground: at a distance, near the player
    queue: createQueue(), // who waits for room on the field (crowd.ts)
    owed: {}, shared: new WeakMap(), // how far each kind is behind its share of the crowds, and what each mix comes as tonight (kinds.ts)
    domes: [], // over the stations the player calls (sim/domes.ts)
    shielded: [], // what stands under a shield (sim/shields.ts)
    bases: [], garrisons: [], hives: [], giant: null, // the swarm's bases, what is dug in around what it holds, what pours out of either (director/hives.ts), and the giant's visits
    relief: null, // squads in reserve (director/relief.ts)
    defence: null, breach: null, // the lines the player's side holds, or those of the swarm (director/)
    holes: 0, // how many pieces of a wall that seals something off are down
    ward: null, people: null, works: null, // where no strike falls (ward.ts), whom one can lose (people.ts), what is being built (director/works.ts)
    rampart: null, cutters: null, // the closed wall of the first night (director/rampart.ts) and the colossi that burn into it (director/cutters.ts)
    colossi: null, // those of a night that has a line of them (director/colossi.ts)
    prelude: null, // how quietly that night begins (director/prelude.ts)
    evacuation: null, // the buses that leave it meanwhile (director/evacuation.ts)
    creep: null, mother: null, prowler: null, // the carpet, the highest nest under its shield and who walks about up there (director/nests.ts)
    told: null, prizes: null, landed: false, headsAt: 0,
    positions: null, // what the player's side left behind there, to be woken (director/positions.ts)
    signal: null, // the calls for help out of the canyon, and the house they come from (director/signals.ts)
    lost: null, ending: 0, // with what the night was lost ('pilot' or a key of GAME.aftermath), and s the battle goes on after that (outcome.ts)
    ownFire: createOwnFire(), lostBy: null, // whom the player's own strikes hit (combat/ownfire.ts); 'own' or 'swarm' once the pilot has fallen for good
    gunsAwake: false, // do the great guns fire yet? (siegeguns.ts)
    tide: mission.tide && map.plateau ? createTide() : null, // the swarm on its way in from the horizon (tide.ts)
    returning: null, // who comes down as the last night begins and is still in the ship (director/returned.ts)
    finale: null, stands: null, fleet: null, // the stages of the last night (director/finale.ts), where our side stands in it (director/stands.ts) and who comes in the end (fleet.ts)
    lullaby: null, trance: null, // the song of that night (director/lullaby.ts), and a sound that the swarm stops for (enemies/trance.ts)
    lifeline: false, // a pilot who falls always gets another mech
    barriers: [], frontier: null, // the swarm's gates; y that nobody on the player's side gets north of while their wall stands
    roof: null, // y north of which the swarm's roof keeps strikes off (sim/roof.ts)
    falls: [], // its panels that are coming down
    sides: [], // side objectives (startSide)
    metAt: null, // when the objective of a night without a set length was met
    remains: [], // where the largest of them lie, and until when: {x, y, r, until}
    dawn: null, // {t, left, quiet} once nothing new comes any more
    after: null, lift: null, ferry: null, fetched: {}, // the night is won, but one may still look around, and what takes one home then (director/lift.ts) and the machines that are left (director/ferry.ts; fetched: how many of each type are aboard by now)
    extract: null, canExtract: false, extractRetry: 0, // free-play dropship
    picks: null, perks: {}, // free-play perk offer and taken levels (applyPerk)
    events: new EventQueue<EventPayloads>(),
    grid: new SpatialGrid<Enemy>(width + 400, height + 400, ENEMY_AI.gridCell, -200, -200),
    // killsBy: kills by what dealt them; env is chain blasts, falling towers and bursting machines
    stats: {
      kills: 0, killsBy: { player: 0, strike: 0, sentry: 0, ally: 0, wing: 0, env: 0 }, salvage: openLedger(), damageTaken: 0, strikesCalled: 0,
      ejects: 0, allyLosses: 0, wrecked: 0, caches: 0, bases: 0, sides: 0, sideScore: 0, peopleLost: 0, peopleStruck: 0,
    },
    weapon: WEAPONS[opts.weapon!] ?? WEAPONS[FIRST_WEAPON],
    abilities: new Set(opts.abilities ?? ALL_ABILITIES),
    // derived multipliers (upgrades and story effects)
    mechMaxHp: PLAYER.mech.hp * (1 + UPGRADES.armor.per * lvl(up, 'armor')) * (mods.armorMult || 1),
    cannonMult: 1 + UPGRADES.cannon.per * lvl(up, 'cannon'),
    rocketCooldown: rocketReload(lvl(up, 'rockets')),
    cooldownMult: 1 - UPGRADES.uplink.per * lvl(up, 'uplink'),
    spawnMult: mods.spawnMult || 1,
    swarm: opts.swarm ?? 1, // the player may change it in the middle of a fight
    // free-play perks (sim/perks.ts applyPerk) change these
    critMult: 1, cannonRateMult: 1, speedMult: 1, dashCdMult: 1, squadBonus: 0, rocketCount: PLAYER.mech.rockets.count,
    inArena: (worldX: number, worldY: number, index = 0) => worldX > -index && worldY > -index && worldX < width + index && worldY < height + index,
  };
  const world = state as World;
  // large enemies are tested directly; the grid holds everything else
  world.forEnemiesNear = (worldX, worldY, radius, fn) => {
    world.grid.query(worldX, worldY, radius, fn);
    for (const enemy of world.bigEnemies) if (!enemy.dead) fn(enemy);
  };

  const loadout = (opts.loadout || FIRST_LOADOUT).filter((id) => STRIKES[id] && isAllowed(missionId, id));
  world.call = createCallState(loadout);
  world.arsenal = createArsenal(opts.strikeLevels);
  world.ship = createGunShip(world.arena, SHIP.places);
  world.player = createPlayer(...(world.again && map.anchors.again || map.anchors.landing || map.anchors.player), world);
  yield;
  world.nav = yield* buildNav(world);
  yield;
  setupDirector(world, { mods, campaignSeed: opts.seed, giant: opts.giant });
  createAllies(world);
  manObjective(world);
  return world;
}

/** Advance one fixed step. */
export function stepWorld(world: World, input: Input, dt: number) {
  const over = world.status !== 'running';
  if (over && !world.ending) return;
  if (world.opening) { updateOpening(world, dt); return; }
  world.time += dt;
  updateCallInput(world, input, dt);
  updatePlayer(world, input, dt);
  updateCaches(world);
  updateZones(world, dt);
  updateRespawn(world, dt);
  updateGunnery(world, dt);
  updateBeacons(world, dt);
  updateStrikes(world, dt);
  updateFields(world, dt, input);
  updateWrecks(world);
  updateSentries(world, dt);
  updateWings(world, dt);
  updateFleet(world, dt);
  updateCarriers(world, dt);
  updatePickups(world, dt);
  mendDomes(world, dt);
  if (!over) updateDirector(world, dt, input); // nothing of the night itself goes on
  updateTide(world, dt);
  world.nav.update(world, dt);
  updateAllies(world, dt);
  updateResidents(world, dt);
  updateEnemies(world, dt);
  updatePeople(world, dt);
  updateWard(world, dt);
  updateEnemyShots(world, dt);
  updateHazards(world, dt);
  updatePendingBlasts(world, dt);
  if (world.embers.length) updateEmbers(world, dt);
  updateBullets(world, dt);
  tellOwnFire(world);
  if (world.wreck) world.wreck.t += dt;
  if (world.decals.length > 400) world.decals.splice(0, world.decals.length - 400);
}
