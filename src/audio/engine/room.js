// The acoustic space: two convolvers that cross-fade when the place changes, and a tap network for the early reflections.
import { lerp } from '../../core/math.js';

/**
 * @param {{ac: BaseAudioContext, bank: ReturnType<import('../synth.js').createBank>, S: object,
 *   nodes: ReturnType<import('../nodes.js').createNodes>, mixer: ReturnType<import('./mixer.js').createMixer>}} ctx S: SOUND
 */
export function createRoom({ ac, bank, S, nodes, mixer }) {
  const { gainNode, filterNode } = nodes;

  const verbIn = gainNode(1);
  mixer.outsideSend.connect(verbIn);
  const verbOut = gainNode(1);
  verbOut.connect(mixer.rest);
  const verbs = [0, 1].map(() => {
    const c = ac.createConvolver();
    c.normalize = false;
    const g = gainNode(0);
    verbIn.connect(c).connect(g).connect(verbOut);
    return { c, g, env: null };
  });
  let active = 0;
  const musicVerb = gainNode(S.mix.musicVerb);
  mixer.buses.music.connect(musicVerb).connect(verbIn);

  const erLp = filterNode('lowpass', 4500, 0.5), erHp = filterNode('highpass', 90, 0.5);
  mixer.erSend.connect(gainNode(1)).connect(erHp).connect(erLp);
  const erOut = gainNode(1);
  erOut.connect(mixer.outside);
  const taps = Array.from({ length: S.reflections.taps }, (_, i) => {
    const d = ac.createDelay(2);
    const g = gainNode(0);
    const p = ac.createStereoPanner();
    p.pan.value = (i % 2 ? 1 : -1) * (0.35 + 0.5 * ((i * 0.37) % 1));
    erLp.connect(d).connect(g).connect(p).connect(erOut);
    return { d, g };
  });

  /** Cross-fade to the impulse response `ir`. */
  function switchTo(ir, t) {
    const next = verbs[1 - active], current = verbs[active];
    if (next.env !== ir) { next.c.buffer = bank.get(ir)[0]; next.env = ir; }
    current.g.gain.setTargetAtTime(0, t, S.mix.envFade / 3);
    next.g.gain.setTargetAtTime(1, t, S.mix.envFade / 3);
    active = 1 - active;
  }

  const room = {
    verbIn,
    env: null, // key of SOUND.envs
    wet: 0, er: 0, // how much of a sound goes to the reverb and to the reflections here

    /** Switch the acoustic space: name keys SOUND.envs (reverb IR + reflection pattern), cross-faded. */
    setEnv(name, openness = 1) {
      const e = S.envs[name];
      if (!e) return;
      if (!bank.ready(e.ir)) { bank.warm([e.ir], true); return; } // switch once its impulse response exists
      const t = ac.currentTime, near = 1 - openness; // closer walls: earlier, louder reflections
      if (room.env !== name) {
        room.env = name;
        switchTo(e.ir, t);
      }
      room.wet = e.wet;
      room.er = e.er * lerp(1, S.reflections.closeBoost, near);
      taps.forEach((tap, i) => {
        const [delay, g] = e.taps[i] || [0.05, 0];
        tap.d.delayTime.setTargetAtTime(delay * lerp(1, S.reflections.closeDelay, near), t, 0.4);
        tap.g.gain.setTargetAtTime(g, t, 0.4);
      });
      erLp.frequency.setTargetAtTime(e.erCut, t, 0.4);
    },
  };
  return room;
}
