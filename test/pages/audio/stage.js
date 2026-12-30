// What the audio pages play on: a stand-in world, events and scripted scenes rendered offline.
import { createAudio } from '../../../src/audio/index.ts';
import { SURFACE_ID } from '../../../src/config/world/catalog.ts';
import { SR, channels } from './analysis.js';

const L = { x: 0, y: 0, yaw: 0 };
export const FRAME = 128 * 6 / SR; // s between frames of a scene (62.5 per second)

/** True in the one frame of a scene that reaches time s. */
export const at = (t, s) => t >= s && t < s + FRAME;

export async function renderEvents(events, secs, opts = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * secs), SR);
  const audio = createAudio({ context: ctx });
  audio.resume(); // build the graph at t = 0: compressors need a moment to settle
  if (opts.world) { audio.setVolume({ ambience: 0 }); audio.update(opts.world, L, 1 / 60); }
  // the context's dynamics start settled only after a moment: fire events from 0.3 s
  for (const ev of events) ctx.suspend(Math.round(((ev.at || 0) + 0.3) * SR / 128) * 128 / SR).then(() => { audio.play(ev, L); ctx.resume(); });
  const buf = await ctx.startRendering();
  return { chs: channels(buf), audio };
}

export function fakeWorld(map, extra = {}) {
  return {
    arena: map.arena, map, boss: null, fields: [], beacons: [], trucks: [], trains: [], enemies: [], allies: [], sentries: [], carriers: [], wings: [], pickups: [],
    player: { x: 1500, y: 1500, vx: 0, vy: 0, mode: 'mech', hp: 600, maxHp: 600, overcharge: 0 }, ...extra,
  };
}

/** A flat map of one surface kind around the listener (ground-hit renders; on foot, so no reactor hum underneath). */
export function surfaceWorld(name) {
  const cols = 40, data = new Uint8Array(cols * cols).fill(SURFACE_ID[name]);
  const map = { arena: { w: 2000, h: 2000 }, obstacles: [], zones: [], surface: { x0: -2000, y0: -2000, cell: 100, cols, rows: cols, data } };
  return fakeWorld(map, { player: { x: 0, y: 0, vx: 0, vy: 0, mode: 'pilot', hp: 130, maxHp: 130 } });
}

/** A held trigger: calls fire() for every round due by time t while `on`. */
export function trigger(rate) {
  let next = 0;
  return (t, on, fire) => {
    if (!on) next = Math.max(next, t);
    else for (; next <= t; next += 1 / rate) fire();
  };
}

/**
 * Run a scripted scene: every frame script(t, world, audio, listener) fires events, then update() runs, or hold() where paused(t).
 * @returns {{chs, log, maxVoices, sources}} sources: buffer sources started per second at the busiest
 */
export async function scene(secs, world, script, { yaw = () => 0, music = true, mute = null, paused = () => false } = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * secs), SR), audio = createAudio({ context: ctx });
  const make = ctx.createBufferSource.bind(ctx), started = [];
  ctx.createBufferSource = () => { const k = Math.floor(ctx.currentTime); started[k] = (started[k] || 0) + 1; return make(); };
  if (mute) audio.setVolume(mute);
  const log = [];
  let maxVoices = 0;
  for (let t = FRAME; t < secs - FRAME; t += FRAME) {
    ctx.suspend(t).then(() => {
      const l = { x: world.player.x, y: world.player.y, yaw: yaw(t) };
      script(t, world, audio, l);
      if (paused(t)) audio.hold(); else audio.update(world, l, FRAME);
      const d = audio.debug;
      maxVoices = Math.max(maxVoices, d.voices);
      if (t % 1 < FRAME) log.push({ t: +t.toFixed(1), env: d.space.env, open: +d.space.openness.toFixed(2), zone: d.space.zoneKind, music: +d.music.toFixed(2), voices: d.voices, surface: d.space.surface });
      ctx.resume();
    });
  }
  if (music) audio.startMusic('combat');
  const buf = await ctx.startRendering();
  return { chs: channels(buf), log, maxVoices, sources: Math.max(...Array.from(started, (n) => n || 0)) };
}
