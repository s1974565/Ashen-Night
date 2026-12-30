// The wall of the first night as it gives way (sim/director/rampart.ts): from the moment little is left of a piece (RAMPART.wear.groans) its whole mass groans, louder and louder, and its concrete snaps faster and
// faster, so that one hears where the swarm will come through; then it goes. It does so only under a load: a piece that nothing wears on any more stands still and is silent. The first blow of the fall is the explosion 'rampart' (explosions.ts), what comes down after it is from here.
// All of it is on the bus of the great bombardments, which the radio pushes aside.
import type { Loop, SoundContext } from './types.ts';
import type { EventPayloads, World } from '../sim/types.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addThump, ad, Biquad, brownGen, press, wander } from './dsp.ts';
import { RAMPART } from '../config/index.ts';
import { clamp, lerp } from '../core/math.ts';
import { LOW, mono } from './synth.ts';

/** Generated samples for this module. */
export const WALL_SAMPLES: Recipes = {
  // thousands of tonnes leaning: friction that sticks and slips, through what is far too large to ring
  wallStrain: { ...LOW, seconds: 7, loop: 0.8, peak: 0.8, make([samples], sampleRate, random) {
    const voices = [[74, 6], [121, 6], [196, 5], [318, 4]].map(([frequency, resonance]) => ({
      f: frequency * random.range(0.95, 1.05), q: resonance, bq: new Biquad(sampleRate),
      bend: wander(random, sampleRate, 1.3)
    }));
    const brown = brownGen(random), rumble = new Biquad(sampleRate).set('bp', 90, 0.6), slip = wander(random, sampleRate, 6), lean = wander(random, sampleRate, 0.9);
    let phase = 0;
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      phase = (phase + (6 + 15 * slip()) / sampleRate) % 1;
      const pull = random() * Math.exp(-phase * 7) * (0.35 + lean());
      for (const resonator of voices) {
        const bend = resonator.bend();
        if ((stepIndex & 63) === 0) resonator.bq.set('bp', resonator.f * (0.82 + 0.36 * bend), resonator.q);
        samples[stepIndex] += resonator.bq.run(pull) * 1.6;
      }
      samples[stepIndex] += rumble.run(brown()) * 0.7;
    }
  } },
  // concrete a metre thick that snaps: a short dull report, and what trickles from the gap
  wallCrack: mono(1.3, 5, (samples, sampleRate, random) => {
    const factor = random.range(0.85, 1.15);
    addThump(samples, sampleRate, 0, { f: 210 * factor, f2: 62, glide: 0.022, attack: 0.001, decay: 0.09, gain: 1.4, drive: 2.4 });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 520 * factor, f2: 230, q: 0.6, attack: 0.0008, decay: 0.05, gain: 6, gen: random, drive: 2.4 });
    addBurst(samples, sampleRate, random.range(0.05, 0.11), { type: 'bp', f: 380 * factor, f2: 190, q: 0.6, attack: 0.001, decay: 0.07, gain: 3, gen: random, drive: 2 });
    addGrains(
      samples, sampleRate, random, 34, 0.08, 1.1, 1.7,
      (fraction) => ({ type: 'bp', f: random.range(280, 1100), q: 1.2, attack: 0.0006, decay: 0.012, gain: 0.9 * (1 - fraction), gen: random })
    );
    press(samples, 1.6);
  }, LOW),
  // a stretch as long as a street that lies down over its own foot: slab after slab, and the earth under them
  wallDown: mono(7.5, 2, (samples, sampleRate, random) => {
    const brown = brownGen(random), lp = new Biquad(sampleRate).set('bp', 210, 0.5), swell = wander(random, sampleRate, 5);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) samples[stepIndex] = lp.run(brown()) * ad(stepIndex / sampleRate, 0.25, 1.7) * (0.5 + 0.8 * swell()) * 1.6;
    for (let time = 0.1, gain = 1; time < 5.2; time += random.range(0.12, 0.34) * (1 + time * 0.35), gain = Math.exp(-time * 0.62)) {
      const frequency = random.range(130, 210);
      addThump(samples, sampleRate, time, { f: frequency, f2: frequency * 0.42, glide: 0.04, attack: 0.002, decay: 0.16, gain: 1.1 * gain, drive: 2 });
      addBurst(samples, sampleRate, time, { type: 'bp', f: random.range(340, 620), f2: 210, q: 0.5, attack: 0.002, decay: 0.13, gain: 9 * gain, gen: random, drive: 2 });
    }
    addGrains(
      samples, sampleRate, random, 260, 0.2, 6.6, 1.5,
      (fraction) => ({ type: 'bp', f: random.range(220, 900), q: 1, attack: 0.0008, decay: 0.018, gain: 1.1 * (1 - fraction), gen: random })
    );
    press(samples, 1.8);
  }, LOW),
};

type Piece = NonNullable<World['rampart']>['pieces'][number];
export function createWall({ E: engine, S: sound }: SoundContext) {
  const { strain, crack, rest, ram, plate, down } = sound.wall, going = new Map<Piece, { groan: Loop | null; next: number; hp: number; worn: number }>(); // piece of which little is left -> {groan (loop), next (s of the world: its next crack), hp (as last seen), worn (s of the world: when it last lost some)}

  function letGo(piece: Piece, fade: number) {
    engine.stopLoop(going.get(piece)!.groan, fade);
    going.delete(piece);
  }

  /** u: how far gone it is, 0..1. */
  function tend(piece: Piece, now: number, fraction: number) {
    const { hp } = piece.wall;
    let strainState = going.get(piece);
    if (!strainState) going.set(piece, strainState = { groan: null, next: now, hp, worn: now });
    if (hp < strainState.hp) strainState.worn = now;
    strainState.hp = hp;
    if (now - strainState.worn > rest) {
      engine.stopLoop(strainState.groan, strain.fade);
      strainState.groan = null;
      return;
    }
    const level = lerp(...strain.level, fraction * fraction), { x, y } = piece;
    if (engine.alive(strainState.groan)) strainState.groan.v.level = level;
    else strainState.groan = engine.loop(
      'wallStrain',
      { x, y, range: sound.ranges[strain.range], prio: strain.prio, level, bus: 'siege', occlusion: false, er: 0.7, wet: 1.1 },
      { rate: strain.rate, fadeIn: strain.fade }
    );
    if (now < strainState.next) return;
    strainState.next = now + lerp(...crack.every, fraction) * (0.6 + 0.8 * Math.random());
    const off = () => (Math.random() - 0.5) * crack.spread, voice = engine.voice({
      x: x + off(), y: y + off(), range: sound.ranges[crack.range], prio: crack.prio, len: 1.4, bus: 'siege',
      lag: true, occlusion: false, er: 0.9, wet: 1.2
    });
    if (voice) engine.sample(voice, 'wallCrack', voice.t, { gain: lerp(...crack.gain, fraction) * (0.7 + 0.3 * Math.random()), rate: lerp(...crack.rate, fraction), vary: 0.1 });
  }

  return {
    update(world: World) {
      const { groans } = RAMPART.wear, weak = (world.rampart?.pieces ?? []).filter((piece) => !piece.down && piece.wall.hp < piece.wall.maxHp * groans);
      for (const piece of weak) tend(piece, world.time, clamp(1 - piece.wall.hp / (piece.wall.maxHp * groans), 0, 1));
      for (const piece of going.keys()) if (!weak.includes(piece)) letGo(piece, 0.5);
    },
    clear() { for (const piece of [...going.keys()]) letGo(piece, 0.3); },
    on: {
      wallRam({ x, y }: EventPayloads['wallRam']) {
        const voice = engine.voice({ x, y, range: sound.ranges[ram.range], prio: ram.prio, len: 2.4, bus: 'siege', lag: true, occlusion: false, er: 1, wet: 1.3 });
        if (voice) engine.sample(voice, 'wallCrack', voice.t, { gain: ram.gain, rate: ram.rate, vary: 0.12 });
      },
      plateFalls({ x, y }: EventPayloads['plateFalls']) {
        const voice = engine.voice({ x, y, range: sound.ranges[plate.range], prio: plate.prio, len: 2, bus: 'siege', lag: true, occlusion: false, er: 1, wet: 1.2 });
        if (voice) engine.sample(voice, 'wallCrack', voice.t, { gain: plate.gain, rate: plate.rate, vary: 0.15 });
      },
      wallBreaks({ x, y }: EventPayloads['wallBreaks']) {
        const voice = engine.voice({ x, y, range: sound.ranges[down.range], prio: down.prio, len: 7.5, bus: 'siege', lag: true, occlusion: false, er: 1, wet: 1.4 });
        if (voice) engine.sample(voice, 'wallDown', voice.t + down.after, { gain: down.gain });
        for (const [bus, least] of Object.entries(down.dip)) engine.dip(bus as Parameters<typeof engine.dip>[0], least, down.hold);
        engine.duck(sound.duck.huge, down.hold, 1.5);
      },
    },
  };
}
