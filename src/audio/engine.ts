// The engine every sound runs through: mixer, acoustic space, the voice pool with its places, and what plays in a voice (playback.ts).
import type { Sound, Bank } from './types.ts';
import { createFaders } from './engine/faders.ts';
import { createMixer } from './engine/mixer.ts';
import { createMuffle } from './engine/muffle.ts';
import { createNodes } from './nodes.ts';
import { createPlaces } from './engine/places.ts';
import { createRoom } from './engine/room.ts';
import { createVoices } from './engine/voices.ts';
import { createPlayback } from './playback.ts';

export function createEngine(audioContext: BaseAudioContext, bank: Bank, sound: Sound) {
  const listener = { x: 0, y: 0, z: 0, yaw: 0, fall: 0 }; // the listener; fall: how high over the ground they still are in the opening drop
  const nodes = createNodes(audioContext);
  const mixer = createMixer({ ac: audioContext, S: sound, nodes }), faders = createFaders({ ac: audioContext, S: sound, mixer });
  const room = createRoom({ ac: audioContext, bank, S: sound, nodes, mixer });
  const { locate, side, setOcclusion } = createPlaces({ S: sound, L: listener, room });
  const buses = { ...mixer.buses, verbIn: room.verbIn };
  const voices = createVoices({ ac: audioContext, S: sound, nodes, buses, sendsOf: mixer.sendsOf, room, locate });
  const { voice, release, clear, retrack } = voices;
  const playback = createPlayback({ ac: audioContext, bank, S: sound, gainNode: nodes.gainNode, filterNode: nodes.filterNode, voice, buses });
  const { muffle, deafen } = createMuffle({ ac: audioContext, S: sound, lowpass: mixer.muffleLp, voice, tone: playback.tone, reduced: () => faders.reduce });
  const { duck, dip, hush, part, yieldBy, hold, setCockpit, setVolume, setTrial } = faders;

  return {
    ac: audioContext, bank, L: listener, buses,
    ...playback, voice, release, clear, retrack, locate, side, setOcclusion,
    setEnv: room.setEnv, duck, dip, hush, part, yieldBy, muffle, deafen, hold, setCockpit, setVolume, setTrial,
    get env() { return room.env; },
    get volume() { return faders.volume; },
    /** Live (not stolen or stopping) voices. */
    get voices() { return voices.count(); },
    get reduce() { return faders.reduce; },
  };
}
