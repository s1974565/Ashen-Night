// The engine every sound runs through: mixer, acoustic space, the voice pool with its places, and what plays in a voice (playback.js).
import { createFaders } from './engine/faders.js';
import { createMixer } from './engine/mixer.js';
import { createMuffle } from './engine/muffle.js';
import { createNodes } from './nodes.js';
import { createPlaces } from './engine/places.js';
import { createRoom } from './engine/room.js';
import { createVoices } from './engine/voices.js';
import { createPlayback } from './playback.js';

/**
 * @param {BaseAudioContext} ac
 * @param {ReturnType<import('./synth.js').createBank>} bank
 * @param {typeof import('../config/audio.js').SOUND} S
 */
export function createEngine(ac, bank, S) {
  const L = { x: 0, y: 0, z: 0, yaw: 0, fall: 0 }; // the listener; fall: how high over the ground they still are in the opening drop
  const nodes = createNodes(ac);
  const mixer = createMixer({ ac, S, nodes }), faders = createFaders({ ac, S, mixer });
  const room = createRoom({ ac, bank, S, nodes, mixer });
  const { locate, side, setOcclusion } = createPlaces({ S, L, room });
  const buses = { ...mixer.buses, verbIn: room.verbIn };
  const voices = createVoices({ ac, S, nodes, buses, sendsOf: mixer.sendsOf, room, locate });
  const { voice, release, clear, retrack } = voices;
  const playback = createPlayback({ ac, bank, S, gainNode: nodes.gainNode, filterNode: nodes.filterNode, voice, buses });
  const { muffle, deafen } = createMuffle({ ac, S, lowpass: mixer.muffleLp, voice, tone: playback.tone, reduced: () => faders.reduce });
  const { duck, dip, hush, part, yieldBy, hold, setCockpit, setVolume, setTrial } = faders;

  return {
    ac, bank, L, buses,
    ...playback, voice, release, clear, retrack, locate, side, setOcclusion,
    setEnv: room.setEnv, duck, dip, hush, part, yieldBy, muffle, deafen, hold, setCockpit, setVolume, setTrial,
    get env() { return room.env; },
    get volume() { return faders.volume; },
    /** Live (not stolen or stopping) voices. */
    get voices() { return voices.count(); },
    get reduce() { return faders.reduce; },
  };
}
