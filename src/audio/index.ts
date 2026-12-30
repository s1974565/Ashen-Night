// Audio entry: builds the engine, the sound bank and every domain module on the first user gesture, routes events,
// and runs the per-frame world listener (space, swarm, mech, squad, turrets, supply station, escorts, gates, extraction,
// fields, convoy, ambience, adaptive score).
import type { Volumes, VolumeChange, Bank, Engine, Space } from './types.ts';
import type { World, EventPayloads } from '../sim/types.ts';
import type { Point } from '../core/math.ts';
import type { MusicKind } from './music.ts';
import { SOUND } from '../config/presentation/audio.ts';
import { clamp } from '../core/math.ts';
import { fallOf } from '../core/flight/opening.ts';
import { playScore } from './playback.ts';
import { createBank } from './synth.ts';
import { createEngine } from './engine.ts';
import { SAMPLES } from './samples.ts';
import { createSpace } from './space.ts';
import { createWeapons } from './weapons.ts';
import { createExplosions } from './explosions.ts';
import { createCreatures } from './creatures.ts';
import { createStrikes } from './strikes.ts';
import { createWorldSounds } from './world.ts';
import { createMech } from './mech.ts';
import { createSquad } from './squad.ts';
import { createTurrets } from './turret.ts';
import { createSiegeGuns } from './siegeguns.ts';
import { createStill } from './still.ts';
import { createStation } from './station.ts';
import { createEscorts } from './escorts.ts';
import { createCarriers } from './carriers.ts';
import { createEvacuation } from './evacuation.ts';
import { createSiren, createWorksSounds } from './works.ts';
import { createRaid } from './raid.ts';
import { createThunder } from './thunder.ts';
import { createRailway } from './railway.ts';
import { createGates } from './gates.ts';
import { createBases } from './bases.ts';
import { createScream } from './scream.ts';
import { createSignals } from './signals.ts';
import { createSong } from './song.ts';
import { createDam } from './dam.ts';
import { createWall } from './wall.ts';
import { createLiftSounds, createMission } from './mission.ts';
import { createAmbience } from './ambience.ts';
import { createMusic } from './music.ts';
import { createOpeningSounds } from './opening.ts';
import { createUi } from './ui.ts';

type Payloads = EventPayloads & Record<'ui' | 'hover' | 'choice', object>;
type AudioName = keyof Payloads;
type AudioEvent<Name extends AudioName = AudioName> = { [Key in Name]: Payloads[Key] & { type: Key } }[Name];
type Handler<Name extends AudioName> = (event: AudioEvent<Name>) => void;
type Routes = { [Name in AudioName]?: Handler<Name> };

const isRoute = (on: Routes, key: string): key is AudioName => Object.hasOwn(on, key);
declare global {
  var webkitAudioContext: typeof AudioContext | undefined;
}
type ListenerInput = Point & { z?: number; fall?: number; yaw?: number; aim?: number };
type AudioOptions = { workerCode?: string; song?: string; context?: AudioContext | OfflineAudioContext };
const throttle: Record<string, number> = SOUND.throttle;

function createModules(audioEngine: Engine, space: Space, song?: string) {
  const context = { E: audioEngine, S: SOUND };
  const spatial = { ...context, space };
  const explosions = createExplosions(context);
  const still = createStill(context);
  const creatures = createCreatures(context);
  const squad = createSquad(spatial);
  const music = createMusic(context);
  const modules = {
    weapons: createWeapons(spatial),
    squad,
    turrets: createTurrets(context),
    siegeGuns: createSiegeGuns({ ...context, blast: explosions.blast }),
    station: createStation(context),
    escorts: createEscorts(context),
    carriers: createCarriers(context),
    railway: createRailway(context),
    evacuation: createEvacuation(context),
    still,
    works: createWorksSounds({ ...context, still }),
    siren: createSiren(context),
    raid: createRaid(context),
    thunder: createThunder(context),
    gates: createGates(context),
    bases: createBases(context),
    scream: createScream(context),
    signals: createSignals(context),
    song: createSong({ ...context, file: song }),
    dam: createDam(context),
    wall: createWall(context),
    mission: createMission({ ...context, music, radio: squad.radio }),
    explosions,
    creatures,
    strikes: createStrikes({ ...context, blast: explosions.blast, incoming: creatures.incoming }),
    world: createWorldSounds(spatial),
    mech: createMech(spatial),
    opening: createOpeningSounds(context),
    lift: createLiftSounds(context),
    ambience: createAmbience({ ...spatial, still }),
    ui: createUi({ ...context, music }),
  };
  return { modules, music };
}

/** The modules with loops or sounds still to come, in the order they are cleared. */
const LASTING = [
  'ambience', 'still', 'strikes', 'world', 'railway', 'evacuation', 'siren', 'raid', 'thunder', 'works', 'mech', 'opening', 'squad', 'turrets', 'station', 'escorts', 'carriers', 'lift', 'gates', 'dam', 'wall', 'mission', 'creatures', 'weapons', 'signals', 'song',
] as const;

/** Opens a render worker from its bundled source; null where the browser has none or refuses it. */
function openWorker(code: string) {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try { return new Worker(url); } catch { return null; } finally { setTimeout(() => URL.revokeObjectURL(url), SOUND.workers.urlLife); }
}

/** How the sound bank renders: in a few workers beside the page, when the build brought their source. */
const workers = (code?: string) => code && globalThis.Worker
  ? { open: () => openWorker(code), count: clamp((navigator.hardwareConcurrency || 2) - SOUND.workers.spareCores, 1, SOUND.workers.max) } : null;

/**
 * Throttle key of an event: explosions by what made them where that has a gap of its own, hits split by kind (a crit or a ground hit
 * is never swallowed by a body hit), those of others apart from the player's.
 */
function throttleKey(event: AudioEvent) {
  if (event.type === 'structureHit' && event.kind === 'gate') return 'gateHit'; // rate-limited gate by gate (gates.ts)
  if (event.type === 'hit' && event.owner && event.owner !== 'player') return 'hit:other';
  if (event.type === 'explosion') return throttle[`explosion:${event.source}`] ? `explosion:${event.source}` : event.type;
  if (event.type === 'hit') {
    for (const flag of SOUND.throttleBy.hit) if (event[flag]) return `hit:${flag}`;
  } else if (event.type === 'shove') {
    for (const flag of SOUND.throttleBy.shove) if (event[flag]) return `shove:${flag}`;
  }
  return event.type;
}

/**
 * Creates the audio system; nothing is built until resume() (or the first event) runs after a user gesture.
 * options.workerCode: source of the bundled ./worker.ts, so the sounds are made beside the page instead of in its idle time.
 * options.song: the recording of the song on the last night, base64 (build.mjs).
 * options.context: an existing (Offline)AudioContext (offline tests render scenes through it).
 */
export function createAudio(options: AudioOptions = {}) {
  // Initialized together by ensure() after a gesture.
  let audioContext: AudioContext | OfflineAudioContext, audioEngine: Engine, bank: Bank, space: Space;
  let music: ReturnType<typeof createMusic>, modules: ReturnType<typeof createModules>['modules'];
  const handlers: { [Name in AudioName]?: Handler<Name>[] } = {};
  let world: World | null = null, lastUpdate = 0, retrackAt = 0, watchdog = 0;
  const pendingVol: Volumes = { ...SOUND.volume };
  let pendingReduce = false, wantMusic: MusicKind | null = null;
  const lastAt: Record<string, number> = {};
  const listener = { x: 0, y: 0, z: 0, yaw: 0, fall: 0 };

  function subscribe<Name extends AudioName>(on: Routes, name: Name) {
    const handle = on[name];
    if (!handle) return;
    const listeners: Handler<Name>[] = handlers[name] ??= [];
    listeners.push(handle);
  }

  function ensure() {
    if (audioContext) return true;
    if (options.context) audioContext = options.context;
    else {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) return false;
      audioContext = new Context({ latencyHint: 'interactive' });
    }
    bank = createBank(audioContext, SAMPLES, workers(options.workerCode));
    audioEngine = createEngine(audioContext, bank, SOUND);
    audioEngine.setVolume({ ...pendingVol, reduceShake: pendingReduce });
    space = createSpace(audioEngine, SOUND);
    ({ modules, music } = createModules(audioEngine, space, options.song));
    for (const module of Object.values(modules)) {
      if (!('on' in module)) continue;
      for (const name in module.on) if (isRoute(module.on, name)) subscribe(module.on, name);
    }
    if (options.context) bank.prepare(); // offline renders: everything up front, deterministic
    else {
      bank.warm(SOUND.warmFirst);
      bank.warm();
      watchdog = setInterval(idleCheck, SOUND.idleCheck);
    }
    if (wantMusic) music.start(wantMusic);
    return true;
  }

  const running = () => audioContext && (options.context || audioContext.state === 'running');

  function setListener(input: ListenerInput) {
    listener.x = input.x;
    listener.y = input.y;
    listener.z = input.z ?? 0;
    listener.fall = input.fall ?? 0;
    listener.yaw = input.yaw ?? input.aim ?? listener.yaw;
    if (audioEngine) { audioEngine.L.x = listener.x; audioEngine.L.y = listener.y; audioEngine.L.z = listener.z; audioEngine.L.fall = listener.fall; audioEngine.L.yaw = listener.yaw; }
  }

  /** The frame loop stopped calling update (menus, results): let the world's sounds go. */
  function idleCheck() {
    if (world && audioContext.currentTime - lastUpdate > SOUND.idleAfter) setWorld(null);
  }

  function setWorld(scene: World | null) {
    if (scene === world) return;
    const left = world;
    world = scene;
    if (!audioEngine) return;
    space.setWorld(scene);
    for (const moduleKey of LASTING) modules[moduleKey].clear();
    if (left) audioEngine.clear(); // not on the way in: the first events of a new world sound before its first update
  }

  /**
   * Per frame while the mission is paused, in place of update(): the world falls silent where it stands, the score plays on quietly.
   * update() brings it back; without either the watchdog lets the world go.
   */
  function hold() {
    if (!world || !running()) return;
    const now = audioContext.currentTime;
    modules.strikes.postpone(now - lastUpdate);
    modules.song.postpone(now - lastUpdate);
    lastUpdate = now;
    audioEngine.hold(true);
    music.hold(true);
  }

  /** Play the sound for a simulation or UI event. listener: {x, y, z, yaw, fall}. */
  function play(event: AudioEvent, input?: ListenerInput) {
    if (input) setListener(input);
    if (!ensure() || !running()) return;
    music.heat(event.type);
    const now = audioContext.currentTime, key = throttleKey(event), gap = throttle[key];
    if (gap) {
      if (now - (lastAt[key] ?? -1) < gap) return;
      lastAt[key] = now;
    }
    dispatch(event);
  }

  function dispatch<Name extends AudioName>(event: AudioEvent<Name>) {
    const listeners = handlers[event.type];
    if (listeners) for (const handleEvent of listeners) handleEvent(event);
  }

  /**
   * Per frame during a mission: re-reads the place, swarm, player state, squad, extraction, fields, convoy and ambience, steers the
   * score by threat, and re-spatializes long sounds. listener defaults to the player (yaw from the last event).
   */
  function update(scene: World, input?: ListenerInput, delta = 1 / 60) {
    if (!scene || !ensure() || !running()) return;
    if (scene !== world) setWorld(scene);
    audioEngine.hold(false);
    music.hold(false);
    setListener(input || { x: scene.player.x, y: scene.player.y, yaw: listener.yaw, fall: fallOf(scene) });
    lastUpdate = audioContext.currentTime;
    space.update();
    const threat = modules.creatures.update(scene);
    modules.weapons.update(scene.player);
    modules.mech.update(scene, delta);
    modules.opening.update(scene);
    modules.squad.update(scene, delta);
    modules.turrets.update(scene);
    modules.siegeGuns.update(scene);
    modules.station.update(scene);
    modules.escorts.update(scene);
    modules.carriers.update(scene, delta);
    modules.lift.update(scene);
    modules.railway.update(scene);
    modules.evacuation.update(scene);
    modules.works.update(scene);
    modules.siren.update();
    modules.raid.update(scene);
    modules.thunder.update(scene);
    modules.gates.update(scene);
    modules.dam.update(scene);
    modules.signals.update(scene);
    modules.wall.update(scene);
    modules.song.update();
    modules.mission.update(scene, delta);
    modules.strikes.update(scene);
    modules.world.update(scene);
    modules.ambience.update(delta, scene.player.mode === 'mech' || !!scene.opening || !!scene.lift?.from, !!scene.after?.calm, !!scene.after);
    if (scene.after?.calm && music.kind === 'combat') music.start((wantMusic = 'after'));
    const pilot = scene.player, frac = pilot.maxHp ? pilot.hp / pilot.maxHp : 1;
    const musicSettings = SOUND.music;
    const boss = !!scene.boss && !scene.boss.dead; // world.boss outlives its machine
    music.setBoss(boss);
    const least = scene.horde && !scene.dawn ? musicSettings.horde : scene.defence?.phase === 'fallback' ? musicSettings.fallBack : 0;
    music.setThreat(clamp(Math.max(least, threat) + (boss ? musicSettings.bossAdd : 0) + Math.max(0, musicSettings.lowArmourFrom - frac) * musicSettings.lowArmourAdd, 0, 1));
    if (audioContext.currentTime >= retrackAt) { retrackAt = audioContext.currentTime + SOUND.space.retrack; audioEngine.retrack(); }
    music.tick();
  }

  return {
    play, update, hold,
    /** Start the 'combat' or 'story' score (remembered until audio can start). */
    startMusic(kind: MusicKind) { wantMusic = kind; if (ensure()) music.start(kind); },
    stopMusic() { wantMusic = null; music?.stop(); },
    /** Steps that end once every sound is made, so none has to be made in a fight. */
    * prepare() { if (ensure()) yield* bank.finish(); },
    resume() { if (ensure() && audioContext.state === 'suspended' && !options.context) audioContext.resume(); },
    /** Set any of {master, music, weapons, strikes, sfx, ambience}; reduceShake also softens the close-blast muffle (other keys ignored). */
    setVolume(change: VolumeChange) {
      for (const busKey of Object.keys(pendingVol) as (keyof Volumes)[]) if (typeof change[busKey] === 'number') pendingVol[busKey] = change[busKey];
      if (typeof change.reduceShake === 'boolean') pendingReduce = change.reduceShake;
      audioEngine?.setVolume(change);
    },
    /** One sample of the volume `key` (weapons or strikes) as loud as it is now, also while the world is held. */
    trial(key: 'weapons' | 'strikes') {
      if (!ensure() || !running()) return;
      const { gun, strike, away, radius } = SOUND.trial, row = SOUND.weapons.guns[gun], { L: ear } = audioEngine;
      audioEngine.setTrial(key);
      if (key === 'strikes') {
        modules.explosions.blast(ear.x + Math.cos(ear.yaw) * away, ear.y + Math.sin(ear.yaw) * away, { radius, big: true, kind: strike, bus: 'trial' });
        return;
      }
      const voice = audioEngine.voice({ bus: 'trial', prio: 9, len: 2 });
      if (voice) voice.lp.frequency.value = row.cut;
      playScore(audioEngine, voice, row.score);
    },
    get volume() { return audioEngine ? audioEngine.volume : { ...pendingVol }; },
    /** Debug/test view: context, engine, bank, space state, music intensity, active voices. */
    get debug() { return audioContext ? { ac: audioContext, E: audioEngine, bank, space: space.state, music: music.intensity, voices: audioEngine.voices } : null; },
    dispose() { clearInterval(watchdog); music?.stop(); setWorld(null); },
  };
}
