// Audio entry: builds the engine, the sound bank and every domain module on the first user gesture, routes events,
// and runs the per-frame world listener (space, swarm, mech, squad, turrets, supply station, escorts, gates, extraction,
// fields, convoy, ambience, adaptive score).
import { SOUND } from '../config/audio.js';
import { clamp } from '../core/math.js';
import { playScore } from './playback.js';
import { createBank } from './synth.js';
import { createEngine } from './engine.js';
import { SAMPLES } from './samples.js';
import { createSpace } from './space.js';
import { createWeapons } from './weapons.js';
import { createExplosions } from './explosions.js';
import { createCreatures } from './creatures.js';
import { createStrikes } from './strikes.js';
import { createWorldSounds } from './world.js';
import { createMech } from './mech.js';
import { createSquad } from './squad.js';
import { createTurrets } from './turret.js';
import { createStation } from './station.js';
import { createEscorts } from './escorts.js';
import { createCarriers } from './carriers.js';
import { createGates } from './gates.js';
import { createBases } from './bases.js';
import { createMission } from './mission.js';
import { createAmbience } from './ambience.js';
import { createMusic } from './music.js';
import { createOpeningSounds } from './opening.js';
import { createUi } from './ui.js';

/** The modules with loops or sounds still to come, in the order they are cleared. */
const LASTING = [
  'ambience', 'strikes', 'world', 'mech', 'opening', 'squad', 'turrets', 'station', 'escorts', 'gates', 'mission', 'creatures', 'weapons',
];

/** Opens a render worker from its bundled source; null where the browser has none or refuses it. */
function openWorker(code) {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try { return new Worker(url); } catch { return null; } finally { setTimeout(() => URL.revokeObjectURL(url), SOUND.workers.urlLife); }
}

/** How the sound bank renders: in a few workers beside the page, when the build brought their source. */
const workers = (code) => code && globalThis.Worker
  ? { open: () => openWorker(code), count: clamp((navigator.hardwareConcurrency || 2) - SOUND.workers.spareCores, 1, SOUND.workers.max) } : null;

/**
 * Throttle key of an event: explosions by what made them where that has a gap of its own, hits split by kind (a crit or a ground hit
 * is never swallowed by a body hit), those of others apart from the player's.
 */
function throttleKey(ev) {
  if (ev.type === 'structureHit' && ev.kind === 'gate') return 'gateHit'; // rate-limited gate by gate (gates.js)
  if (ev.type === 'hit' && ev.owner && ev.owner !== 'player') return 'hit:other';
  if (ev.type === 'explosion') return SOUND.throttle[`explosion:${ev.source}`] ? `explosion:${ev.source}` : ev.type;
  const flags = SOUND.throttleBy[ev.type];
  if (flags) for (const k of flags) if (ev[k]) return `${ev.type}:${k}`;
  return ev.type;
}

/**
 * Creates the audio system; nothing is built until resume() (or the first event) runs after a user gesture.
 * opts.workerCode: source of the bundled ./worker.js, so the sounds are made beside the page instead of in its idle time.
 * opts.context: an existing (Offline)AudioContext (offline tests render scenes through it).
 */
export function createAudio(opts = {}) {
  let ac = null, E = null, bank = null, space = null, music = null;
  let mods = null, handlers = null, world = null, lastUpdate = 0, retrackAt = 0, watchdog = 0;
  const pendingVol = { ...SOUND.volume };
  let pendingReduce = false, wantMusic = null;
  const lastAt = {};
  const listener = { x: 0, y: 0, z: 0, yaw: 0 };

  function ensure() {
    if (ac) return true;
    const AC = opts.context ? null : (globalThis.AudioContext || globalThis.webkitAudioContext);
    if (!opts.context && !AC) return false;
    ac = opts.context || new AC({ latencyHint: 'interactive' });
    bank = createBank(ac, SAMPLES, workers(opts.workerCode));
    E = createEngine(ac, bank, SOUND);
    E.setVolume({ ...pendingVol, reduceShake: pendingReduce });
    space = createSpace(E, SOUND);
    const explosions = createExplosions({ E, S: SOUND });
    const creatures = createCreatures({ E, S: SOUND });
    const squad = createSquad({ E, S: SOUND, space });
    music = createMusic({ E, S: SOUND });
    mods = {
      weapons: createWeapons({ E, S: SOUND, space }),
      squad,
      turrets: createTurrets({ E, S: SOUND }),
      station: createStation({ E, S: SOUND }),
      escorts: createEscorts({ E, S: SOUND }),
      carriers: createCarriers({ E, S: SOUND }),
      gates: createGates({ E, S: SOUND }),
      bases: createBases({ E, S: SOUND }),
      mission: createMission({ E, S: SOUND, music, radio: squad.radio }),
      explosions,
      creatures,
      strikes: createStrikes({ E, S: SOUND, blast: explosions.blast, incoming: creatures.incoming }),
      world: createWorldSounds({ E, S: SOUND, space }),
      mech: createMech({ E, S: SOUND, space }),
      opening: createOpeningSounds({ E, S: SOUND }),
      ambience: createAmbience({ E, S: SOUND, space }),
      ui: createUi({ E, S: SOUND, music }),
    };
    handlers = {};
    for (const m of Object.values(mods)) for (const type in m.on || {}) (handlers[type] ||= []).push(m.on[type]);
    if (opts.context) bank.prepare(); // offline renders: everything up front, deterministic
    else {
      bank.warm(SOUND.warmFirst);
      bank.warm();
      watchdog = setInterval(idleCheck, SOUND.idleCheck);
    }
    if (wantMusic) music.start(wantMusic);
    return true;
  }

  const running = () => ac && (opts.context || ac.state === 'running');

  function setListener(l) {
    listener.x = l.x;
    listener.y = l.y;
    listener.z = l.z ?? 0;
    listener.yaw = l.yaw ?? l.aim ?? listener.yaw;
    if (E) { E.L.x = listener.x; E.L.y = listener.y; E.L.z = listener.z; E.L.yaw = listener.yaw; }
  }

  /** The frame loop stopped calling update (menus, results): let the world's sounds go. */
  function idleCheck() {
    if (world && ac.currentTime - lastUpdate > SOUND.idleAfter) setWorld(null);
  }

  function setWorld(w) {
    if (w === world) return;
    const left = world;
    world = w;
    if (!E) return;
    space.setWorld(w);
    for (const k of LASTING) mods[k].clear();
    if (left) E.clear(); // not on the way in: the first events of a new world sound before its first update
  }

  /**
   * Per frame while the mission is paused, in place of update(): the world falls silent where it stands, the score plays on quietly.
   * update() brings it back; without either the watchdog lets the world go.
   */
  function hold() {
    if (!world || !running()) return;
    const now = ac.currentTime;
    mods.strikes.postpone(now - lastUpdate);
    lastUpdate = now;
    E.hold(true);
    music.hold(true);
  }

  /** Play the sound for a simulation or UI event. listener: {x, y, yaw}. */
  function play(ev, l) {
    if (l) setListener(l);
    if (!ensure() || !running()) return;
    music.heat(ev.type);
    const now = ac.currentTime, key = throttleKey(ev), gap = SOUND.throttle[key];
    if (gap) {
      if (now - (lastAt[key] ?? -1) < gap) return;
      lastAt[key] = now;
    }
    const hs = handlers[ev.type];
    if (hs) for (const h of hs) h(ev);
  }

  /**
   * Per frame during a mission: re-reads the place, swarm, player state, squad, extraction, fields, convoy and ambience, steers the
   * score by threat, and re-spatializes long sounds. listener defaults to the player (yaw from the last event).
   */
  function update(w, l, dt = 1 / 60) {
    if (!w || !ensure() || !running()) return;
    if (w !== world) setWorld(w);
    E.hold(false);
    music.hold(false);
    setListener(l || { x: w.player.x, y: w.player.y, yaw: listener.yaw });
    lastUpdate = ac.currentTime;
    space.update();
    const threat = mods.creatures.update(w);
    mods.weapons.update(w.player);
    mods.mech.update(w, dt);
    mods.opening.update(w);
    mods.squad.update(w, dt);
    mods.turrets.update(w);
    mods.station.update(w);
    mods.escorts.update(w);
    mods.carriers.update(w, dt);
    mods.gates.update(w);
    mods.mission.update(w, dt);
    mods.strikes.update(w);
    mods.world.update(w);
    mods.ambience.update(dt, w.player.mode === 'mech' || !!w.opening);
    const p = w.player, frac = p.maxHp ? p.hp / p.maxHp : 1;
    const M = SOUND.music;
    const boss = !!w.boss && !w.boss.dead; // world.boss outlives its machine
    music.setBoss(boss);
    const least = w.horde && !w.dawn ? M.horde : w.defence?.phase === 'fallback' ? M.fallBack : 0;
    music.setThreat(clamp(Math.max(least, threat) + (boss ? M.bossAdd : 0) + Math.max(0, M.lowArmourFrom - frac) * M.lowArmourAdd, 0, 1));
    if (ac.currentTime >= retrackAt) { retrackAt = ac.currentTime + SOUND.space.retrack; E.retrack(); }
    music.tick();
  }

  return {
    play, update, hold,
    /** Start the 'combat' or 'story' score (remembered until audio can start). */
    startMusic(kind) { wantMusic = kind; if (ensure()) music.start(kind); },
    stopMusic() { wantMusic = null; music?.stop(); },
    /** Steps that end once every sound is made, so none has to be made in a fight. */
    * prepare() { if (ensure()) yield* bank.finish(); },
    resume() { if (ensure() && ac.state === 'suspended' && !opts.context) ac.resume(); },
    /** Set any of {master, music, weapons, strikes, sfx, ambience}; reduceShake also softens the close-blast muffle (other keys ignored). */
    setVolume(v) {
      for (const k in pendingVol) if (typeof v[k] === 'number') pendingVol[k] = v[k];
      if (typeof v.reduceShake === 'boolean') pendingReduce = v.reduceShake;
      E?.setVolume(v);
    },
    /** One sample of the volume `key` (weapons or strikes) as loud as it is now, also while the world is held. */
    trial(key) {
      if (!ensure() || !running()) return;
      const { gun, strike, away, radius } = SOUND.trial, row = SOUND.weapons.guns[gun], { L } = E;
      E.setTrial(key);
      if (key === 'strikes') {
        mods.explosions.blast(L.x + Math.cos(L.yaw) * away, L.y + Math.sin(L.yaw) * away, { radius, big: true, kind: strike, bus: 'trial' });
        return;
      }
      const v = E.voice({ bus: 'trial', prio: 9, len: 2 });
      if (v) v.lp.frequency.value = row.cut;
      playScore(E, v, row.score);
    },
    get volume() { return E ? E.volume : { ...pendingVol }; },
    /** Debug/test view: context, engine, bank, space state, music intensity, active voices. */
    get debug() { return ac ? { ac, E, bank, space: space.state, music: music.intensity, voices: E.voices } : null; },
    dispose() { clearInterval(watchdog); music?.stop(); setWorld(null); },
  };
}
