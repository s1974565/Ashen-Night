// The mixing desk: the buses, and the master chain they run into (muffle, glue, make-up gain, limiter, soft clip). Only nodes and
// their wiring; faders.ts moves them.
import type { Nodes, AudioSetup } from '../types.ts';

/** Soft clip: unity gain up to 70% of `ceiling`, then a tanh knee that never reaches it. */
function softClipCurve(ceiling: number) {
  const curveSize = 8192, curve = new Float32Array(curveSize), factor = ceiling * 0.7, room = ceiling - factor;
  for (let index = 0; index < curveSize; index++) {
    const x = (index / (curveSize - 1)) * 2 - 1, magnitude = Math.abs(x);
    curve[index] = Math.sign(x) * (magnitude <= factor ? magnitude : factor + room * Math.tanh((magnitude - factor) / room));
  }
  return curve;
}

export function createMixer({ ac: audioContext, S: sound, nodes }: AudioSetup & { nodes: Nodes }) {
  const { gainNode, filterNode, compressorNode } = nodes;

  // master chain, from its end
  const out = gainNode(sound.volume.master);
  out.connect(audioContext.destination);
  const clip = audioContext.createWaveShaper();
  clip.curve = softClipCurve(sound.mix.ceiling);
  clip.oversample = '2x';
  clip.connect(out);
  const limiter = compressorNode(sound.mix.limiter);
  limiter.connect(clip);
  const field = gainNode(1); // the whole battle and its score as they are heard, after what evens them out: turned down before the glue, a bombardment would be lifted again by it (yieldBy())
  field.connect(limiter);
  const makeup = gainNode(sound.mix.makeup);
  makeup.connect(field);
  const glue = compressorNode(sound.mix.glue);
  glue.connect(makeup);
  const muffleLp = filterNode('lowpass', 20000, 0.5);
  muffleLp.connect(glue);
  const pre = gainNode(1);
  pre.connect(muffleLp);

  // everything outside the helmet, and what it sends to the reverb, passes a gain that hold() shuts
  const outside = gainNode(1), outsideSend = gainNode(1);
  const rest = gainNode(1); // all of that with its echoes, for the one sound that everything else makes way for (part())
  outside.connect(rest).connect(pre);
  const alone = gainNode(1); // which itself passes by what would press it into the mix, the muffle and the glue; shut by hold() too
  alone.connect(limiter);
  // the effects, in the groups the player sets: each has its fader, and its sends to the reverb and the reflections follow that
  const erSend = gainNode(1);
  type FaderGroup = { dry: GainNode; wet: GainNode; er: GainNode; great?: GainNode; song?: GainNode };
  const group = (key: 'sfx' | 'weapons' | 'strikes'): FaderGroup => {
    const [dry, wet, er] = [outside, outsideSend, erSend].map((to) => {
      const fader = gainNode(sound.volume[key]);
      fader.connect(to);
      return fader;
    });
    return { dry, wet, er };
  };
  const groups = { sfx: group('sfx'), weapons: group('weapons'), strikes: group('strikes') };
  const great = groups.strikes.great = gainNode(sound.volume.strikes); // the round of the ark, under the strikes' fader
  great.connect(alone);
  const song = groups.sfx.song = gainNode(sound.volume.sfx); // the song of the last night, under the effects' fader
  song.connect(alone);
  const trial = gainNode(1); // a sample for the settings, heard while the world is held
  trial.connect(pre);
  const musicDuck = gainNode(1), music = gainNode(sound.volume.music);
  music.connect(musicDuck).connect(pre);
  // what goes on and on has its own buses under those faders, so that others can push it aside: the allies' gunfire and the mech's for blasts and warnings,
  // the great bombardment and the air-raid sirens for the radio
  const guns = gainNode(1), cannon = gainNode(1), siege = gainNode(1), alarm = gainNode(1);
  guns.connect(groups.sfx.dry);
  cannon.connect(groups.weapons.dry);
  siege.connect(groups.strikes.dry);
  alarm.connect(groups.sfx.dry);
  const ambDuck = gainNode(1), ambCab = filterNode('lowpass', 20000, 0.5), amb = gainNode(sound.volume.ambience);
  amb.connect(ambCab).connect(ambDuck).connect(outside);
  const ui = gainNode(sound.volume.sfx * sound.mix.ui);
  ui.connect(limiter); // HUD and UI sounds are "inside the helmet": never muffled or reverberated

  const sends: Record<string, FaderGroup> = {
    ...groups, cannon: groups.weapons, siege: groups.strikes, great: groups.strikes,
  };

  return {
    out, muffleLp, pre, field, rest, alone, outside, outsideSend, musicDuck, ambDuck, ambCab, erSend, groups,
    buses: { sfx: groups.sfx.dry, weapons: groups.weapons.dry, strikes: groups.strikes.dry, guns, cannon, siege, alarm, great, song, music, amb, ui, trial },
    /** The sends {wet, er} of a voice on bus `name`; null for what has no place in the world. */
    sendsOf: (name: string) => name === 'ui' || name === 'trial' || name === 'song' ? null : sends[name] ?? groups.sfx,
  };
}
