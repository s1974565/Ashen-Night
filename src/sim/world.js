// World: creates the simulation state for one mission and advances it by fixed steps.
// Pure logic, no DOM, so it runs in tests. Rendering and audio read world state and drain world.events.
import { MISSIONS, DIFFICULTY, PLAYER, ENEMY_AI, FIRST_LOADOUT, FIRST_WEAPON, UPGRADES, STRIKES, STORM, WEAPONS } from '../config/index.js';
import { ALL_ABILITIES } from '../core/campaign.js';
import { createArsenal, rocketReload } from '../core/arsenal.js';
import { createRng } from '../core/rng.js';
import { runNow } from '../core/tasks.js';
import { SpatialGrid } from '../core/spatial.js';
import { EventQueue } from '../core/events.js';
import { createPlayer, updateOpening, updatePlayer, updateRespawn } from './player.js';
import { updateCaches, updateZones } from './finds.js';
import { createCallState, updateCallInput, updateBeacons, updateStrikes, updateFields } from './calls.js';
import { createGunShip, updateGunnery } from './gunnery.js';
import { updateSentries } from './sentries.js';
import { updateWings } from './wing.js';
import { updateCarriers } from './carriers.js';
import { updatePickups } from './supply.js';
import { updateEnemies, updateHazards, updateEnemyShots } from './enemies.js';
import { createAllies, updateAllies } from './allies.js';
import { buildNav } from './nav.js';
import { updateBullets, updatePendingBlasts } from './combat.js';
import { buildMapSteps, skirmishRecipe, skirmishArena } from './worldgen/index.js';
import { manStand, pitchFirstCamp, setupDirector, updateDirector } from './director.js';
import { openLedger } from './salvage.js';

/**
 * An input with nothing pressed; the app fills one of these each step. Free play adds `extract` (pressed this step:
 * call the dropship when world.canExtract) and `pick` (0..2 takes that perk offer from world.picks, -1 none). `skip`: anything at all was pressed.
 */
export function emptyInput() {
  return { mx: 0, my: 0, ax: 0, ay: 0, tx: undefined, ty: undefined, yaw: 0, pitch: 0, fire: false, alt: false, dash: false, jump: false,
    codes: [], throwPressed: false, cancel: false, extract: false, pick: -1, skip: false };
}

const lvl = (upgrades, id) => upgrades?.[id] || 0;

const NIGHT_SALT = 7919; // spreads one campaign seed over the nights

/** The rng seed of a mission: a per-campaign (or per-skirmish) seed mixed with the night, or a fixed one per night. */
function worldSeed(missionId, seed) {
  const night = typeof missionId === 'number' ? missionId : 0;
  if (seed === undefined) return (night || 1) * NIGHT_SALT;
  return (Math.imul(seed | 0, 2654435761) ^ Math.imul(night + 1, NIGHT_SALT)) >>> 0;
}

/** Free play's maps come from the seed as it is, which the share codes players have passed on rely on. */
const mapSeed = (missionId, seed) => (missionId === 'skirmish' && seed !== undefined ? seed : worldSeed(missionId, seed));

/** The mission with the building the player chose to stand by. */
const tonight = (missionId, mods) => ({ ...MISSIONS[missionId], ...(mods?.defendTarget && { defendTarget: mods.defendTarget }) });

/**
 * Step generator: the battlefield of buildWorld(missionId, opts), from opts.seed, opts.skirmish and what opts.mods say is defended. It has an rng of its own, so the
 * fight on it is the same whether the map is made ahead (and passed as opts.map) or by buildWorld.
 */
export function buildMissionMap(missionId, { seed, skirmish, mods } = {}) {
  const mission = tonight(missionId, mods), rng = createRng(mapSeed(missionId, seed)), free = missionId === 'skirmish';
  const source = free ? skirmishRecipe(skirmish, rng) : mission.recipe ?? missionId;
  const [w, h] = free ? skirmishArena(skirmish?.size) : mission.arena;
  return buildMapSteps(source, rng, { w, h }, mission);
}

/** buildMissionMap and buildWorld in one go (tests, dev harnesses). */
export const missionMap = (missionId, opts) => runNow(buildMissionMap(missionId, opts));
export const createWorld = (missionId, opts) => runNow(buildWorld(missionId, opts));

/**
 * Step generator: the simulation state of one mission, ready to step.
 * @param {number|'defence'|'breach'|'skirmish'} missionId 1..7, 'defence' (holding three lines), 'breach' (breaking through three) or
 * 'skirmish' (endless free play)
 * @param {object} opts { seed, difficulty, loadout: string[], weapon (WEAPONS), abilities: string[] (ABILITIES; all without it),
 *   upgrades: {id: level}, strikeLevels: {strike id: level}, mods: {...story effects}, swarm (how many machines come, × the usual),
 *   map (a finalized map to play on), skirmish ({biome, settlement, size, weather, time} for 'skirmish'),
 *   replay (a past night played again: its parts count for nothing),
 *   giant (true / false: the giant comes / stays away, whatever the campaign's seed says) }
 */
export function* buildWorld(missionId, opts = {}) {
  const mods = opts.mods || {}, base = tonight(missionId, mods);
  const mission = { ...base, events: base.events.map((e) => ({ ...e })), sides: (base.sides || []).map((e) => ({ ...e })), phases: base.phases };
  const up = opts.upgrades || {};
  const rng = createRng(worldSeed(missionId, opts.seed));
  const map = opts.map ?? (yield* buildMissionMap(missionId, opts));
  const { w, h } = map.arena;
  mission.arena = [w, h];

  const world = {
    missionId, mission, mods, rng, map, replay: !!opts.replay,
    arena: { w, h },
    diff: DIFFICULTY[opts.difficulty || 'normal'],
    time: 0, status: 'running', nextId: 1,
    reinforce: DIFFICULTY[opts.difficulty || 'normal'].reinforce + (mission.reserve ?? 0), respawn: null, opening: null,
    enemies: [], bigEnemies: [], enemyShots: [], allies: [], bullets: [], hazards: [], beacons: [], strikes: [], fields: [], sentries: [], wings: [], carriers: [], pickups: [],
    structures: [], trucks: [], decals: [], convoy: null, boss: null, bossNext: {}, wreck: null, mechPending: false,
    pendingBlasts: [], // queued chain blasts, falling towers and lightning (combat.updatePendingBlasts)
    obstacleHits: new Map(), // obstacle id -> time of its last obstacleHit event
    zone: { t: 0, current: null, seen: new Map() },
    stormT: STORM.every[0], endless: null,
    heads: null, rally: null, // where the swarm must come from ([[x, y]..]) and where reinforcements drop, if the mission says so
    held: 0, // s dawn is late (director/dawn.js)
    front: null, packs: null, assault: null, // the side the swarm leans on, its stream and its announced or running assault (director/)
    horde: null, // what is on its way of it, and then nothing else sets off (director/horde.js)
    musters: [], burrows: [], // crowds on their way out of the ground: at a distance, near the player
    bases: [], garrisons: [], giant: null, // the swarm's bases, what is dug in around what it holds, and the giant's visits
    defence: null, breach: null, // the lines the player's side holds, or those of the swarm (director/)
    barriers: [], frontier: null, // the swarm's gates; y that nobody on the player's side gets north of while their wall stands
    sides: [], // side objectives (startSide)
    metAt: null, // when the objective of a night without a set length was met
    dawn: null, // {t, left, limit} once nothing new comes any more
    extract: null, canExtract: false, extractRetry: 0, // free-play dropship
    picks: null, perks: {}, // free-play perk offer and taken levels (applyPerk)
    events: new EventQueue(),
    grid: new SpatialGrid(w + 400, h + 400, ENEMY_AI.gridCell, -200, -200),
    // killsBy: kills by what dealt them; env is chain blasts, falling towers, lightning and bursting machines
    stats: {
      kills: 0, killsBy: { player: 0, strike: 0, sentry: 0, ally: 0, wing: 0, env: 0 }, salvage: openLedger(), damageTaken: 0, strikesCalled: 0,
      ejects: 0, allyLosses: 0, wrecked: 0, caches: 0, bases: 0, bosses: 0, bossesPaid: 0, sides: 0, sideScore: 0,
    },
    weapon: WEAPONS[opts.weapon] ?? WEAPONS[FIRST_WEAPON],
    abilities: new Set(opts.abilities ?? ALL_ABILITIES),
    // derived multipliers (upgrades and story effects)
    mechMaxHp: PLAYER.mech.hp * (1 + UPGRADES.armor.per * lvl(up, 'armor')) * (mods.armorMult || 1),
    pilotMaxHp: PLAYER.pilot.hp * (1 + UPGRADES.pilot.per * lvl(up, 'pilot')) * (mods.pilotMult || 1),
    cannonMult: 1 + UPGRADES.cannon.per * lvl(up, 'cannon'),
    rocketCooldown: rocketReload(lvl(up, 'rockets')),
    cooldownMult: (1 - UPGRADES.uplink.per * lvl(up, 'uplink')) * (mods.cooldownMult || 1) * DIFFICULTY[opts.difficulty || 'normal'].cooldown,
    recallTime: PLAYER.mechRecall.base * (1 - UPGRADES.pilot.recall * lvl(up, 'pilot')),
    wallMult: 1 + UPGRADES.walls.per * lvl(up, 'walls'),
    regenMult: mods.regenMult || 1,
    spawnMult: mods.spawnMult || 1,
    swarm: opts.swarm ?? 1, // the player may change it in the middle of a fight
    bossHpMult: mods.bossHpMult || 1,
    // free-play perks (sim/perks.js applyPerk) change these
    critMult: 1, cannonRateMult: 1, speedMult: 1, dashCdMult: 1, squadBonus: 0, rocketCount: PLAYER.mech.rockets.count,
    inArena: (x, y, m = 0) => x > -m && y > -m && x < w + m && y < h + m,
  };
  // large enemies are tested directly; the grid holds everything else
  world.forEnemiesNear = (x, y, r, fn) => {
    world.grid.query(x, y, r, fn);
    for (const e of world.bigEnemies) if (!e.dead) fn(e);
  };

  const loadout = (opts.loadout || FIRST_LOADOUT).filter((id) => STRIKES[id]);
  world.call = createCallState(loadout);
  world.arsenal = createArsenal(opts.strikeLevels);
  world.ship = createGunShip(world.arena);
  world.player = createPlayer(map.anchors.player[0], map.anchors.player[1], world);
  yield;
  world.nav = yield* buildNav(world);
  yield;
  setupDirector(world, { mods, campaignSeed: opts.seed, giant: opts.giant });
  createAllies(world);
  if (world.defence) manStand(world);
  if (world.breach) pitchFirstCamp(world);
  return world;
}

/** Advance one fixed step. */
export function stepWorld(world, input, dt) {
  if (world.status !== 'running') return;
  if (world.opening) { updateOpening(world, input, dt); return; }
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
  updateSentries(world, dt);
  updateWings(world, dt);
  updateCarriers(world, dt);
  updatePickups(world, dt);
  updateDirector(world, dt, input);
  world.nav.update(world, dt);
  updateAllies(world, dt);
  updateEnemies(world, dt);
  updateEnemyShots(world, dt);
  updateHazards(world, dt);
  updatePendingBlasts(world, dt);
  updateBullets(world, dt);
  if (world.wreck) world.wreck.t += dt;
  if (world.decals.length > 400) world.decals.splice(0, world.decals.length - 400);
}
