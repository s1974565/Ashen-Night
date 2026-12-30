// Contracts shared by the sample renderer, mixer and the world listeners.
import type { SOUND } from '../config/presentation/audio.ts';
import type { Point } from '../core/math.ts';
import type { createBank } from './synth.ts';
import type { createEngine } from './engine.ts';
import type { createMixer } from './engine/mixer.ts';
import type { createNodes } from './nodes.ts';
import type { createPlayback, placedVoices } from './playback.ts';
import type { createVoices } from './engine/voices.ts';
import type { createRoom } from './engine/room.ts';
import type { createSpace } from './space.ts';

export type Sound = typeof SOUND;
export type Volumes = Record<keyof Sound['volume'], number>;
export type VolumeChange = Partial<Volumes> & { reduceShake?: boolean };
export type Range = keyof Sound['ranges'];
export type Environment = keyof Sound['envs'];
export type Pair = readonly [number, number];
export type Score = readonly (readonly [sample: string, after: number, gain: number, rate?: number, duration?: number])[];
export type Listener = Point & { z: number; fall: number; yaw: number };
export type Bank = ReturnType<typeof createBank>;
export type Engine = ReturnType<typeof createEngine>;
export type Nodes = ReturnType<typeof createNodes>;
export type Mixer = ReturnType<typeof createMixer>;
export type Room = ReturnType<typeof createRoom>;
export type Bus = keyof Mixer['buses'];
export type Space = ReturnType<typeof createSpace>;
export type VoicePool = ReturnType<typeof createVoices>;
export type Playback = ReturnType<typeof createPlayback>;
export type Loop = NonNullable<ReturnType<Playback['loop']>>;
export type Layers = NonNullable<ReturnType<Playback['layers']>>;
export type Stream = NonNullable<ReturnType<Playback['stream']>>;
export type Bed = NonNullable<ReturnType<Playback['bed']>>;
export type Placed = ReturnType<typeof placedVoices>;
export type SoundContext = { E: Engine; S: Sound };
export type AudioSetup = { ac: BaseAudioContext; S: Sound };

export interface VoiceSpec {
  x?: number; y?: number; h?: number; range?: number; level?: number; prio?: number; len?: number;
  lag?: boolean; lagMax?: number; wet?: number; er?: number; pan?: number; bus?: Bus;
  track?: boolean; occlusion?: boolean; at?: number; yields?: boolean;
}
export interface Voice {
  t: number; end: number; score: number; prio: number; stream: boolean;
  srcs: AudioScheduledSourceNode[]; nodes: AudioNode[]; out: AudioNode; spat: GainNode;
  lp: BiquadFilterNode; pan: StereoPannerNode; wet: GainNode | null; er: GainNode | null;
  x?: number; y?: number; h: number; occlusion: boolean; range: number;
  level: number; bus: Bus; track: boolean; wetMul: number; dist: number;
  occ: boolean; dead: boolean; onEnd: (() => void) | null;
}
export interface SampleOptions {
  rate?: number; vary?: number; gain?: number; gainVary?: number; offset?: number | 'random';
  dur?: number; fadeIn?: number; fadeOut?: number; lp?: number; hp?: number; bp?: number;
  q?: number; pan?: number; loop?: boolean; detune?: number;
}
export type Tone = { freq?: number; type?: OscillatorType; peak?: number; attack?: number; slide?: number; detune?: number };
export type Noise = { color?: string; freq?: number; type?: BiquadFilterType; q?: number; peak?: number; attack?: number; sweep?: number };
