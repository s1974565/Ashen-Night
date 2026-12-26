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
  const makeup = gainNode(S.mix.makeup);
  makeup.connect(limiter);
  const glue = compressorNode(S.mix.glue);
  glue.connect(makeup);
  const muffleLp = filterNode('lowpass', 20000, 0.5);
  muffleLp.connect(glue);
  const pre = gainNode(1);
  pre.connect(muffleLp);

  // everything outside the helmet, and what it sends to the reverb, passes a gain that hold() shuts
  const outside = gainNode(1), outsideSend = gainNode(1);
  outside.connect(pre);
  const sfx = gainNode(S.volume.sfx);
  sfx.connect(outside);
  const musicDuck = gainNode(1), music = gainNode(S.volume.music);
  music.connect(musicDuck).connect(pre);
  // gunfire has its own buses under the sfx fader, so blasts and warnings can push it aside
  const guns = gainNode(1), cannon = gainNode(1);
  guns.connect(sfx);
  cannon.connect(sfx);
  const ambDuck = gainNode(1), ambCab = filterNode('lowpass', 20000, 0.5), amb = gainNode(S.volume.ambience);
  amb.connect(ambCab).connect(ambDuck).connect(outside);
  const ui = gainNode(S.volume.sfx * S.mix.ui);
  ui.connect(limiter); // HUD and UI sounds are "inside the helmet": never muffled or reverberated
  // reverb and reflection sends follow the sfx fader
  const sfxSend = gainNode(S.volume.sfx), erSend = gainNode(S.volume.sfx);
  sfxSend.connect(outsideSend);

  return {
    out, muffleLp, pre, outside, outsideSend, musicDuck, ambDuck, ambCab, sfxSend, erSend,
    buses: { sfx, guns, cannon, music, amb, ui },
  };
}
