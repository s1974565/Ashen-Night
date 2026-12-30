// Walls with gates. The player's three lines (sim/director/defence.ts): their energy curtains hum, crackle under blows and die; an alarm where
// a gate is going, the great horn that calls everybody back and the chime of the next line standing. The swarm's walls (sim/director/breach.ts):
// darker screens that hum and die alike, push back who leans on them, and the horn that rises when one of its lines is broken.
import type { Score, Loop, Voice, SoundContext } from './types.ts';
import type { Modes, RandomSource } from './dsp.ts';
import type { EventPayloads, World } from '../sim/types.ts';
import type { Gate, Structure } from '../sim/director.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addModes, addThump, pinkGen, brownGen, Biquad, ad, press, sat, wander } from './dsp.ts';
import { PROPS } from '../config/index.ts';
import { besideGate } from '../core/world/gate.ts';
import { TAU } from '../core/math.ts';
import { playScore } from './playback.ts';
import { LOW, mono } from './synth.ts';

const saw = (phase: number) => 2 * (phase % 1) - 1;

/** A ship's brass: calls [[at, Hz, s held], ...], each swelling open and dying away. */
function brassInto(samples: Float32Array, sampleRate: number, random: RandomSource, calls: Modes) {
  for (const [at, frequency, duration] of calls) {
    const lp = new Biquad(sampleRate), phases = [1, 1.004, 0.996, 1.5, 2.003].map((stepIndex) => [stepIndex, random.next01()]);
    for (let stepIndex = Math.floor(at * sampleRate); stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate - at, open = Math.min(1, time / 0.35) * (time < duration ? 1 : Math.exp(-(time - duration) / 0.35));
      if ((stepIndex & 31) === 0) lp.set('lp', 90 + 1150 * open, 1.1);
      let x = 0;
      for (const partial of phases) { partial[1] += (frequency * partial[0] * (1 - 0.03 * Math.exp(-time * 6))) / sampleRate; x += saw(partial[1]); }
      samples[stepIndex] += sat(lp.run(x * 0.22) * open * 1.5, 1.6);
    }
  }
}

/** Generated samples for this module. */
export const GATE_SAMPLES: Recipes = {
  // something hits the curtain: a short arc, the field ringing after it
  gateZap: mono(0.5, 4, (samples, sampleRate, random) => {
    const bp = new Biquad(sampleRate).set('bp', random.range(1100, 1700), 1.4), hum = random.range(105, 130), ring = random.range(620, 820);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      samples[stepIndex] = bp.run(Math.sign(Math.sin(TAU * hum * time)) * (0.5 + 0.9 * random())) * ad(time, 0.0015, 0.055)
        + Math.sin(TAU * ring * time * (1 - 0.35 * time)) * ad(time, 0.004, 0.09) * 0.4;
    }
    addGrains(samples, sampleRate, random, 16, 0, 0.22, 1.6, (fraction) => ({ type: 'hp', f: 3200, attack: 0.0002, decay: 0.002, gain: (1 - fraction) * 0.5 }));
  }),
  // two falling notes of a hoarse siren, three times
  gateAlarm: mono(1.7, 1, (samples, sampleRate) => {
    const lp = new Biquad(sampleRate).set('lp', 2400, 0.8), body = new Biquad(sampleRate).set('peak', 900, 1.2, 5);
    let phase = 0;
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate, fraction = time % 0.5, high = fraction < 0.2;
      phase += (high ? 622 : 466) / sampleRate;
      const gate = time < 1.5 ? Math.min(1, fraction / 0.008) * Math.min(1, Math.max(0, 0.42 - fraction) / 0.03) : 0;
      samples[stepIndex] = body.run(lp.run(saw(phase) + saw(phase * 1.005) * 0.6)) * gate;
    }
  }),
  // the fall-back horn: two long low calls of a ship's brass, the second one lower
  fallHorn: mono(6.5, 1, (samples, sampleRate, random) => brassInto(samples, sampleRate, random, [[0, 73.4, 1.7], [2.3, 55, 2.4]]), LOW),
  // its answer when a line of the swarm's is broken: the same brass climbing, a fifth and the octave, which it holds
  riseHorn: mono(4.8, 1, (samples, sampleRate, random) => brassInto(samples, sampleRate, random, [[0, 73.4, 0.4], [0.55, 110, 0.4], [1.1, 146.8, 1.9]]), LOW),
  // a screen pushes back who leans on it: a soft swell of its hum under a short prickle
  screenPush: mono(0.42, 4, (samples, sampleRate, random) => {
    const frequency = random.range(128, 150);
    let phase = 0;
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      phase += TAU * frequency * (1 + 0.5 * Math.exp(-time * 18)) / sampleRate;
      samples[stepIndex] = (Math.sin(phase) + Math.sin(phase * 2) * 0.35 + Math.sin(phase * 3.01) * 0.15) * ad(time, 0.012, 0.07) * 0.8;
    }
    addGrains(samples, sampleRate, random, 14, 0, 0.16, 1.5, (fraction) => ({ type: 'bp', f: random.range(1300, 3000), q: 1.6, attack: 0.0004, decay: 0.004, gain: (1 - fraction) * 1.1 }));
  }),
  // the curtain dies: its hum slides away under a storm of arcs
  gateDown: mono(2.6, 2, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 1800, attack: 0.0004, decay: 0.03, gain: 0.8, gen: random, drive: 2 });
    addThump(samples, sampleRate, 0, { f: 120, f2: 34, glide: 0.09, decay: 0.4, gain: 1, drive: 1.6 });
    let phase = 0;
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      phase += (40 + 400 * Math.exp(-time * 2.2)) / sampleRate;
      samples[stepIndex] += (Math.sin(TAU * phase) * 0.45 + Math.sin(TAU * phase * 1.5) * 0.3 + Math.sign(Math.sin(TAU * phase * 0.5)) * 0.12) * ad(time, 0.01, 0.75);
    }
    addGrains(samples, sampleRate, random, 90, 0, 1.7, 1.7, (fraction) => ({ type: 'bp', f: random.range(1800, 6000), q: 2, attack: 0.0002, decay: 0.003, gain: (1 - fraction) * 0.6 }));
  }),
  // the steel leaf of a flood door coming loose: a hundred tonnes twisting in their frame, in jerks that come faster, with the pitch of something as large as a house
  leafGroan: mono(2.3, 2, (samples, sampleRate, random) => {
    const voices = [[92, 9], [147, 8], [233, 7], [391, 6]].map(([frequency, resonance]) => ({
      f: frequency * random.range(0.95, 1.05), q: resonance, bq: new Biquad(sampleRate),
      bend: wander(random, sampleRate, 3)
    }));
    const pink = pinkGen(random), slip = wander(random, sampleRate, 24);
    let phase = 0;
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate, fraction = time / 2.3;
      phase = (phase + (7 + 16 * fraction + 6 * slip()) / sampleRate) % 1; // it sticks and slips
      const pull = pink() * (0.25 + 1.6 * Math.exp(-phase * 5));
      for (const value of voices) {
        const bend = value.bend();
        if ((stepIndex & 63) === 0) value.bq.set('bp', value.f * (0.86 + 0.4 * bend - 0.12 * fraction), value.q);
        samples[stepIndex] += value.bq.run(pull);
      }
      samples[stepIndex] *= 0.35 + 0.65 * fraction;
    }
    press(samples, 2.2);
  }, LOW),
  // and all of it flat on the rock: one blow, the clatter of what springs off it, and the valley that gives it back three times
  leafSlam: mono(6, 2, (samples, sampleRate, random) => {
    const pink = pinkGen(random), count = Math.floor(0.9 * sampleRate), blow = new Float32Array(count);
    addThump(blow, sampleRate, 0, { f: 230, f2: 48, glide: 0.05, attack: 0.002, decay: 0.24, gain: 2, drive: 3 });
    addBurst(blow, sampleRate, 0, { type: 'bp', f: 330, f2: 150, q: 0.45, attack: 0.002, decay: 0.16, gain: 12, gen: pink, drive: 2.8 });
    addBurst(blow, sampleRate, 0, { type: 'bp', f: 1300, f2: 500, q: 0.5, attack: 0.0008, decay: 0.035, gain: 2.4, gen: random, drive: 2 });
    addModes(blow, sampleRate, 0.002, [[71, 0.3, 0.6], [113, 0.24, 0.5], [187, 0.18, 0.4], [269, 0.13, 0.3]]); // its plate, too large and too heavy to ring
    for (const [time, levelGain] of [[0.13, 0.35], [0.24, 0.22], [0.39, 0.14]]) addBurst(
      blow, sampleRate, time,
      { type: 'bp', f: random.range(400, 700), q: 0.8, attack: 0.001, decay: 0.05, gain: 5 * levelGain, gen: random, drive: 2 }
    );
    press(blow, 2.6);
    for (const [after, gain, cut] of [[0, 1, 9000], [0.95, 0.34, 750], [1.75, 0.24, 520], [2.9, 0.15, 380]]) {
      const lp = new Biquad(sampleRate).set('lp', cut, 0.6), i0 = Math.floor(after * sampleRate);
      for (let stepIndex = 0; stepIndex < sampleRate * 1.6 && i0 + stepIndex < samples.length; stepIndex++) samples[i0 + stepIndex] += lp.run(blow[stepIndex] ?? 0) * gain;
    }
    const brown = brownGen(random), roll = new Biquad(sampleRate).set('bp', 150, 0.5), swell = wander(random, sampleRate, 4);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) samples[stepIndex] += roll.run(brown()) * 0.8 * ad(stepIndex / sampleRate, 0.3, 1.3) * (0.3 + swell());
  }, LOW),
  // the next line stands: a warm rising fourth and octave, struck like a bell
  lineUp: mono(1.8, 1, (samples, sampleRate) => {
    for (const [at, frequency, levelGain] of [[0, 294, 0.45], [0.16, 392, 0.45], [0.32, 587, 0.5]]) {
      addModes(samples, sampleRate, at, [[frequency, 0.42, levelGain], [frequency * 2.01, 0.2, levelGain * 0.3], [frequency / 2, 0.3, levelGain * 0.45]]);
    }
  }),
};

type SoundGate = (Gate | Structure) & { hostile?: boolean; shield?: { hp: number; maxHp: number } | null };

export function createGates({ E: engine, S: sound }: SoundContext) {
  const gateSettings = sound.gates;
  const up = new Set<SoundGate>(); // gates that stand
  const struck = new Map<string, {at: number; n: number}>(); // gate name -> {at: when its next zap may sound, n: blows since the last one}
  const rung = new Map<string, number>(); // gate name and what strikes it -> when that may make it ring again
  let hum: Loop | null = null, humming: SoundGate | null = null; // the loop, and the gate it belongs to
  let slamAt = 0; // when the leaf of a lost door hits the ground
  let leanAt = -1, lean = 1; // when a screen last pushed the player back, and its share of the full sound

  const play = (voice: Voice | null, score: Score, how?: Parameters<typeof playScore>[3] | false) => playScore(engine, voice, score, { vary: 0.01, ...how });

  const dies = (gate: SoundGate) => play(
    engine.voice({ x: gate.x, y: gate.y, range: sound.ranges.large, prio: 6, len: 3, er: 0.8, wet: 1.2 }),
    gateSettings.down, gate.hostile && gateSettings.theirsDown
  );

  /** One of our flood doors is lost: its great leaf tears loose and falls out over the swarm. */
  function leafFalls(gate: SoundGate) {
    const { groan, slam, ahead } = gateSettings.leaf, { leaf, dur: duration } = PROPS.gate.door.fall, lands = leaf + duration, now = engine.ac.currentTime;
    const voice = engine.voice({ x: gate.x, y: gate.y, range: sound.ranges.huge, prio: 7, len: 2.4, er: 0.8, wet: 1.3, occlusion: false });
    if (voice) engine.sample(voice, 'leafGroan', voice.t, { gain: groan });
    const [x, y] = besideGate(gate, 0, -ahead), impactVoice = engine.voice({ x, y, range: sound.ranges.sky, prio: 9, len: 6, at: now + lands, er: 1, wet: 1.6, occlusion: false });
    if (impactVoice) engine.sample(impactVoice, 'leafSlam', impactVoice.t, { gain: slam });
    slamAt = now + lands;
  }

  function nearestUp() {
    let best = null, bd: number = sound.ranges[gateSettings.hum.range];
    for (const gate of up) {
      if (gate.hostile && !gate.shield) continue;
      const distance = Math.hypot(gate.x - engine.L.x, gate.y - engine.L.y);
      if (distance < bd) { bd = distance; best = gate; }
    }
    return best;
  }

  /** Only the nearest gate hums, one of the swarm's darker and only under its shield; a failing one sinks and wavers. */
  function tendHum() {
    const gate = nearestUp(), humSettings = gateSettings.hum, { level, rate, cut }: { level: number; rate: number; cut?: number } = gate?.hostile ? humSettings.theirs : humSettings.ours;
    if (gate !== humming) { engine.stopLoop(hum, humSettings.fade); hum = null; humming = gate; }
    if (!gate) return;
    if (!engine.alive(hum)) hum = engine.loop('shieldHum', { x: gate.x, y: gate.y, range: sound.ranges[humSettings.range], prio: 1, level, er: 0.2 }, { fadeIn: humSettings.fade, lp: cut });
    const now = engine.ac.currentTime, { hp, maxHp } = gate.shield ?? gate, weak = 1 - hp / maxHp;
    hum?.src.playbackRate.setTargetAtTime(rate - humSettings.sag * weak * (1 + humSettings.waver * Math.sin(now * humSettings.waverRate)), now, 0.1);
  }

  return {
    update(world: World) {
      const gates: SoundGate[] | null = world.defence ? world.structures : world.breach ? world.barriers : null;
      if (!gates) return;
      for (const gate of gates) {
        if (!gate.half) continue;
        if (gate.hp > 0) up.add(gate);
        else if (up.delete(gate)) { // broken through, or given up with its line
          dies(gate);
          if (!gate.hostile) leafFalls(gate);
        }
      }
      if (slamAt && engine.ac.currentTime >= slamAt) { // everybody else makes way for it
        slamAt = 0;
        for (const [bus, least] of Object.entries(gateSettings.leaf.dip)) engine.dip(bus as Parameters<typeof engine.dip>[0], least, gateSettings.leaf.hold);
        engine.duck(sound.duck.huge, gateSettings.leaf.hold, 1.5);
      }
      tendHum();
    },
    clear() { engine.stopLoop(hum, gateSettings.hum.fade); hum = humming = null; up.clear(); struck.clear(); rung.clear(); leanAt = -1; slamAt = 0; },
    on: {
      /** The open door of the next line comes down: it groans on its way, hangs half way as long as somebody is on theirs, and slams onto its sill. */
      doorFalls({ x, y }: EventPayloads['doorFalls']) {
        const { groan } = gateSettings.closing, voice = engine.voice({ x, y, range: sound.ranges.huge, prio: 7, len: 2.4, er: 0.8, wet: 1.2, occlusion: false });
        if (voice) engine.sample(voice, 'leafGroan', voice.t, { gain: groan[0], rate: groan[1] });
      },
      doorShut({ x, y }: EventPayloads['doorShut']) {
        const { slam } = gateSettings.closing, voice = engine.voice({ x, y, range: sound.ranges.huge, prio: 8, len: 6, er: 1, wet: 1.4, occlusion: false });
        if (voice) engine.sample(voice, 'leafSlam', voice.t, { gain: slam[0], rate: slam[1] });
      },
      /** A giant's blow on a door: the plate rings through the valley. A beam strikes several times a second, and each ring takes seconds to die away. */
      gateStruck({ name, x, y, share, source }: EventPayloads['gateStruck']) {
        const { gain, rate, gap } = gateSettings.struck, now = engine.ac.currentTime, key = `${name} ${source}`;
        if (now < (rung.get(key) ?? 0)) return;
        rung.set(key, now + gap);
        const voice = engine.voice({ x, y, range: sound.ranges.huge, prio: 7, len: 6, er: 1, wet: 1.4, occlusion: false });
        if (voice) engine.sample(voice, 'leafSlam', voice.t, { gain: gain * Math.min(1, 0.5 + share * 2), rate });
      },
      /** Hundreds may be at a gate at once: one zap every G.zap.gap s, the louder the more blows it stands for. */
      structureHit(event: EventPayloads['structureHit']) {
        if (event.kind !== 'gate') return;
        const now = engine.ac.currentTime, zap = gateSettings.zap, hitState = struck.get(event.name) ?? { at: 0, n: 0 };
        struck.set(event.name, hitState);
        hitState.n++;
        if (now < hitState.at) return;
        const voice = engine.voice({ x: event.x, y: event.y, range: sound.ranges[zap.range], prio: 2, len: 0.6, er: 0.4, yields: true });
        if (voice) engine.sample(voice, 'gateZap', voice.t, { gain: zap.gain * Math.min(1, zap.least + hitState.n * zap.each) });
        hitState.at = now + zap.gap[0] + Math.random() * (zap.gap[1] - zap.gap[0]);
        hitState.n = 0;
      },
      structureDown(event: EventPayloads['structureDown']) {
        if (event.kind === 'gate') play(engine.voice({ x: event.x, y: event.y, range: sound.ranges.huge, prio: 7, len: 5, er: 1, wet: 1.3 }), gateSettings.break);
      },
      gateWarn(event: EventPayloads['gateWarn']) {
        const alarm = gateSettings.alarm.find((row) => event.share <= row.below) ?? gateSettings.alarm.at(-1)!;
        play(engine.voice({ x: event.x, y: event.y, range: sound.ranges.sky, prio: 7, len: 4, er: 0.8, occlusion: false }), alarm.there);
        play(engine.voice({ bus: 'ui', prio: 6, len: 2, pan: engine.side(event.x, event.y) * gateSettings.lean }), alarm.helmet);
      },
      lineFall() {
        play(engine.voice({ prio: 9, len: 7, er: 1, wet: 1.6 }), gateSettings.fall);
        engine.duck(sound.duck.boss, gateSettings.fallHold, 1.5);
      },
      /** One of the swarm's walls comes down, there and then the horn; past the last one it calls a second time, higher. */
      lineBreak(event: EventPayloads['lineBreak']) {
        const { there, horn, hold } = event.last ? gateSettings.lastBroken : gateSettings.broken;
        play(engine.voice({ x: event.x, y: event.y, range: sound.ranges.sky, prio: 8, len: 5, er: 1, wet: 1.4, occlusion: false }), there);
        play(engine.voice({ prio: 9, len: 7, er: 1, wet: 1.6 }), horn);
        engine.duck(sound.duck.big, hold, 1.5);
      },
      /** A further gate of a wall that is broken already: its blast alone. */
      gateOpen(event: EventPayloads['gateOpen']) { play(
        engine.voice({ x: event.x, y: event.y, range: sound.ranges.sky, prio: 7, len: 5, er: 1, wet: 1.4, occlusion: false }),
        gateSettings.broken.there
      ); },
      /** Twice a second for as long as the player leans on a screen: each time softer, until they let go of it for a while. */
      barrierTouch(event: EventPayloads['barrierTouch']) {
        const now = engine.ac.currentTime, push = gateSettings.push;
        lean = leanAt >= 0 && now - leanAt < push.forget ? Math.max(push.least, lean * push.ease) : 1;
        leanAt = now;
        const voice = engine.voice({ x: event.x, y: event.y, range: sound.ranges.tiny, prio: 2.5, len: 0.45, er: 0.2, yields: true });
        if (voice) engine.sample(voice, 'screenPush', voice.t, { gain: push.gain * lean });
      },
      lineReady() { play(engine.voice({ bus: 'ui', prio: 6, len: 2.2 }), gateSettings.ready); },
    },
  };
}
