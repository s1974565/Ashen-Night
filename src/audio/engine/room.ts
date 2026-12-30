// The acoustic space: two convolvers that cross-fade when the place changes, and a tap network for the early reflections.
import type { Environment, Bank, Nodes, Mixer, AudioSetup } from '../types.ts';
import { lerp } from '../../core/math.ts';

export function createRoom({ ac: audioContext, bank, S: sound, nodes, mixer }: AudioSetup & { bank: Bank; nodes: Nodes; mixer: Mixer }) {
  const { gainNode, filterNode } = nodes;

  const verbIn = gainNode(1);
  mixer.outsideSend.connect(verbIn);
  const verbOut = gainNode(1);
  verbOut.connect(mixer.rest);
  const verbs = [0, 1].map(() => {
    const convolver = audioContext.createConvolver();
    convolver.normalize = false;
    const levelNode = gainNode(0);
    verbIn.connect(convolver).connect(levelNode).connect(verbOut);
    return { c: convolver, g: levelNode, env: null as string | null };
  });
  let active = 0;
  const musicVerb = gainNode(sound.mix.musicVerb);
  mixer.buses.music.connect(musicVerb).connect(verbIn);

  const erLp = filterNode('lowpass', 4500, 0.5), erHp = filterNode('highpass', 90, 0.5);
  mixer.erSend.connect(gainNode(1)).connect(erHp).connect(erLp);
  const erOut = gainNode(1);
  erOut.connect(mixer.outside);
  const taps = Array.from({ length: sound.reflections.taps }, (_, index) => {
    const delay = audioContext.createDelay(2);
    const levelNode = gainNode(0);
    const panNode = audioContext.createStereoPanner();
    panNode.pan.value = (index % 2 ? 1 : -1) * (0.35 + 0.5 * ((index * 0.37) % 1));
    erLp.connect(delay).connect(levelNode).connect(panNode).connect(erOut);
    return { d: delay, g: levelNode };
  });

  /** Cross-fade to the impulse response `ir`. */
  function switchTo(ir: string, time: number) {
    const next = verbs[1 - active], current = verbs[active];
    if (next.env !== ir) { next.c.buffer = bank.get(ir)[0]; next.env = ir; }
    current.g.gain.setTargetAtTime(0, time, sound.mix.envFade / 3);
    next.g.gain.setTargetAtTime(1, time, sound.mix.envFade / 3);
    active = 1 - active;
  }

  const room = {
    verbIn,
    env: null as Environment | null, // key of SOUND.envs
    wet: 0, er: 0, // how much of a sound goes to the reverb and to the reflections here

    /** Switch the acoustic space: name keys SOUND.envs (reverb IR + reflection pattern), cross-faded. */
    setEnv(name: Environment, openness = 1) {
      const environment = sound.envs[name];
      if (!environment) return;
      if (!bank.ready(environment.ir)) { bank.warm([environment.ir], true); return; } // switch once its impulse response exists
      const time = audioContext.currentTime, near = 1 - openness; // closer walls: earlier, louder reflections
      if (room.env !== name) {
        room.env = name;
        switchTo(environment.ir, time);
      }
      room.wet = environment.wet;
      room.er = environment.er * lerp(1, sound.reflections.closeBoost, near);
      taps.forEach((tap, index) => {
        const [delay, gain] = environment.taps[index] || [0.05, 0];
        tap.d.delayTime.setTargetAtTime(delay * lerp(1, sound.reflections.closeDelay, near), time, 0.4);
        tap.g.gain.setTargetAtTime(gain, time, 0.4);
      });
      erLp.frequency.setTargetAtTime(environment.erCut, time, 0.4);
    },
  };
  return room;
}
