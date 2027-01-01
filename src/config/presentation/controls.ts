// Input bindings, mouse feel, player settings, HUD layout.
import { STORED } from '../trial.ts';
import { cm } from '../game.ts';

/** Key codes (KeyboardEvent.code) for each action. Arrows only enter strike codes; they never move. */
export const CONTROLS = {
  move: { forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'] },
  codes: { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R' },
  dash: ['ShiftLeft', 'ShiftRight'],
  jump: ['Space'],
  cancel: ['KeyX'],
  pause: ['Escape', 'KeyP'],
  skipStory: ['Escape'],
  map: ['Tab', 'KeyM'], // held: full tactical map
  extract: ['KeyV'], // free play: call the extraction dropship when it is offered
  pick: [['Digit1', 'Numpad1'], ['Digit2', 'Numpad2'], ['Digit3', 'Numpad3']], // free play breathers: perk card 1 / 2 / 3
  seatPromptAfter: 0.8, // s without the pointer before the mission asks for a click
  lockGrace: 1200, // ms: a pointer lock lost this soon after asking for it (fullscreen switch) is retried, not a pause
  lookRadPerPx: 0.0022, // mouse look at sensitivity 1
  maxMovePx: 250, // ignore larger single mouse deltas (browsers spike on lock)
  // rad (pitch > 0 looks up). From the mech eye (PLAYER.eye.mech = 44) -1.45 meets the ground 5 units out, inside the
  // hull, so a mite at the feet (≈ 35 out, -51°) sits well inside the range, and from the brim of a wall of Reedwater so does whoever is at its foot (-76°); +1.0 (57°) keeps a flyer at its top
  // altitude (110, 66 over the eye) in the crosshair down to 42 units away. Pilot eye 17 needs less of either, the same range is fine.
  pitchMin: -1.45,
  pitchMax: 1.0,
  aimDist: 500, // input.ax/ay: player + forward * aimDist
  throwFallback: 900, // as far as a beacon flies: input.tx/ty when the renderer has no ground hit
  // keys taken by navigator.keyboard.lock() in fullscreen where a browser has it: Esc pauses without leaving fullscreen, and a
  // walking key pressed with a stray modifier is no browser shortcut
  lockKeys: ['Escape', 'KeyW', 'KeyA', 'KeyS', 'KeyD'],
};

/** Player settings: defaults, ranges and the localStorage key. Volumes default to SOUND.volume in config/presentation/audio.ts. */
export const SETTINGS = {
  storageKey: `${STORED}-settings-v2`,
  benchmarkKey: `${STORED}-benchmark-offered`,
  defaults: { sensitivity: 1, invertY: false, fov: 78, quality: 'medium' as const, reduceShake: false, fullscreen: true, perf: false, swarm: 1, allModes: false },
  sensitivity: { min: 0.2, max: 3, step: 0.05 },
  fov: { min: 60, max: 100, step: 1 },
  swarm: { min: 0.5, max: 1.5, step: 0.1 }, // machines that come and that stand at once on both sides, × the usual (core/battle/heads.ts, sim/crowd.ts); each of the swarm's pays as much less or more (worthNow, sim/enemies/body.ts)
  volume: { min: 0, max: 1, step: 0.05 },
};

/** In-mission HUD layout and timings. */
export const HUD = {
  radar: { size: 184, range: 1200, enemyMin: 1.5, enemyScale: 0.08, enemyMax: 7 },
  marker: { side: 70, top: 96, bottom: 150, minDist: 60, headroom: 1.25 }, // screen insets for edge arrows (px); headroom × radius = label height
  hitMarker: 0.12, // s
  killMarker: 0.28,
  hurtFlash: 0.25, // s the edge of the view stays red after a hit
  damageArc: 1.4,
  damageArcs: 6, // pooled arc elements
  radioLife: 10, // s a radio line stays
  radioMax: 2,
  bannerLife: 3.2,
  noticeLife: 4.5,
  noticeMax: 3,
  feedFade: 0.8, // s of fading at the end of a radio line's or notice's life (CSS .fade)
  unitsPerMetre: cm(100),
  coarse: { from: 100, step: 10 }, // distances from 100 m on are shown to the next 10 m
  compass: { width: 460, height: 38, fov: 2.2, step: 15 }, // fov: radians of heading shown across the strip; step: tick degrees
  // held-map size: fraction of the smaller screen side, sim margin, cap (CSS px); ms per frame spent on redrawing it after a resize
  tacMap: { fill: 0.82, margin: 260, maxPx: 820, rebuildMs: 1 },
  threat: { range: 900, refRadius: 14, levels: [0, 10, 32, 80] }, // weighted nearby enemies from which on each of T.hud.threat is said
};
