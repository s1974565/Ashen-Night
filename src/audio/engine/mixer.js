// The mixing desk: the buses, and the master chain they run into (muffle, glue, make-up gain, limiter, soft clip). Only nodes and
// their wiring; faders.js moves them.

/** Soft clip: unity gain up to 70% of `ceiling`, then a tanh knee that never reaches it. */
function softClipCurve(ceiling) {
  const n = 8192, c = new Float32Array(n), k = ceiling * 0.7, room = ceiling - k;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
    c[i] = Math.sign(x) * (a <= k ? a : k + room * Math.tanh((a - k) / room));
  }
  return c;
}

/**
 * @param {{ac: BaseAudioContext, S: object, nodes: ReturnType<import('../nodes.js').createNodes>}} ctx S: SOUND
 */
export function createMixer({ ac, S, nodes }) {
  const { gainNode, filterNode, compressorNode } = nodes;

  // master chain, from its end
  const out = gainNode(S.volume.master);
  out.connect(ac.destination);
  const clip = ac.createWaveShaper();
  clip.curve = softClipCurve(S.mix.ceiling);
  clip.oversample = '2x';
  clip.connect(out);
  const limiter = compressorNode(S.mix.limiter);
  limiter.connect(clip);
  const field = gainNode(1); // the whole battle and its score as they are heard, after what evens them out: turned down before the glue, a bombardment would be lifted again by it (yieldBy())
  field.connect(limiter);
  const makeup = gainNode(S.mix.makeup);
  makeup.connect(field);
  const glue = compressorNode(S.mix.glue);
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
  const group = (key) => {
    const [dry, wet, er] = [outside, outsideSend, erSend].map((to) => {
      const fader = gainNode(S.volume[key]);
      fader.connect(to);
      return fader;
    });
    return { dry, wet, er };
  };
  const groups = { sfx: group('sfx'), weapons: group('weapons'), strikes: group('strikes') };
  const great = groups.strikes.great = gainNode(S.volume.strikes); // the round of the ark, under the strikes' fader
  great.connect(alone);
  const song = groups.sfx.song = gainNode(S.volume.sfx); // the song of the last night, under the effects' fader
  song.connect(alone);
  const trial = gainNode(1); // a sample for the settings, heard while the world is held
  trial.connect(pre);
  const musicDuck = gainNode(1), music = gainNode(S.volume.music);
  music.connect(musicDuck).connect(pre);
  // what goes on and on has its own buses under those faders, so that others can push it aside: the allies' gunfire and the mech's for blasts and warnings,
  // the great bombardment and the air-raid sirens for the radio
  const guns = gainNode(1), cannon = gainNode(1), siege = gainNode(1), alarm = gainNode(1);
  guns.connect(groups.sfx.dry);
  cannon.connect(groups.weapons.dry);
  siege.connect(groups.strikes.dry);
  alarm.connect(groups.sfx.dry);
  const ambDuck = gainNode(1), ambCab = filterNode('lowpass', 20000, 0.5), amb = gainNode(S.volume.ambience);
  amb.connect(ambCab).connect(ambDuck).connect(outside);
  const ui = gainNode(S.volume.sfx * S.mix.ui);
  ui.connect(limiter); // HUD and UI sounds are "inside the helmet": never muffled or reverberated

  return {
    out, muffleLp, pre, field, rest, alone, outside, outsideSend, musicDuck, ambDuck, ambCab, erSend, groups,
    buses: { sfx: groups.sfx.dry, weapons: groups.weapons.dry, strikes: groups.strikes.dry, guns, cannon, siege, alarm, great, song, music, amb, ui, trial },
    /** The sends {wet, er} of a voice on bus `name`; null for what has no place in the world. */
    sendsOf: (name) => (['ui', 'trial', 'song'].includes(name) ? null : groups[{ cannon: 'weapons', siege: 'strikes', great: 'strikes' }[name] ?? name] ?? groups.sfx),
  };
}
