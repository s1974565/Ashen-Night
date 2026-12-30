// The player's body: mech footfalls by surface (sub weight + material + frame clank + hydraulics), servo whine when
// turning, reactor hum with speed, cockpit alarms on low armour, dash thrusters and what they ram, eject and embark sequences, hull hits
// from a direction. On foot the pilot is small and exposed: light steps, a heartbeat when hurt, no cockpit shell.
import type { Point } from '../core/math.ts';
import type { Loop, Space, SoundContext } from './types.ts';
import type { EventPayloads, World } from '../sim/types.ts';
import type { Recipes } from './synth.ts';
import { PLAYER, SURFACE } from '../config/index.ts';
import { addBurst, addGrains, addDrop, addThump, addModes, brownGen, Biquad, wander, ad, scatter } from './dsp.ts';
import { clamp, angleDiff, lerp, TAU } from '../core/math.ts';
import { healthStage } from '../core/battle/health.ts';
import { LOW, mono } from './synth.ts';

/** Generated samples for this module. */
export const MECH_SAMPLES: Recipes = {
  mechStep: mono(1, 4, (samples, sampleRate, random) => {
    addThump(samples, sampleRate, 0, { f: random.range(58, 66), f2: 30, glide: 0.05, attack: 0.004, decay: 0.2, gain: 1, drive: 2 });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: random.range(220, 280), q: 1.2, attack: 0.002, decay: 0.05, gain: 0.6, gen: random, drive: 1.5 });
  }, LOW),
  stepAsh: mono(0.5, 4, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 1500, attack: 0.003, decay: 0.05, gain: 0.7, gen: random });
    addGrains(samples, sampleRate, random, 30, 0.005, 0.15, 1.3, (fraction) => ({ type: 'bp', f: random.range(1500, 4000), q: 1, attack: 0.0004, decay: 0.003, gain: (1 - fraction) * 0.3 }));
    addBurst(samples, sampleRate, 0.02, { type: 'hp', f: 3500, attack: 0.03, decay: 0.1, gain: 0.15, gen: random }); // ash puff
  }),
  stepEarth: mono(0.5, 4, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 650, attack: 0.002, decay: 0.04, gain: 0.9, gen: random });
    addGrains(
      samples, sampleRate, random, 25, 0.01, 0.18, 1.2,
      (fraction) => ({ type: 'hp', f: random.range(3000, 6000), attack: 0.001, decay: 0.006, gain: (1 - fraction) * 0.25 })
    ); // grass
  }),
  stepHard: mono(0.5, 4, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 1800, attack: 0.0003, decay: 0.006, gain: 0.7, gen: random, drive: 2 });
    addModes(samples, sampleRate, 0, [[random.range(280, 340), 0.03, 0.5], [random.range(680, 760), 0.02, 0.3], [1500, 0.01, 0.15]]);
    scatter(random, 10, 0.01, 0.25, 1.5, (time, stepIndex, fraction) => addModes(samples, sampleRate, time, [[random.range(1800, 4500), 0.006, (1 - fraction) * 0.15]])); // grit
  }),
  stepCrunch: mono(0.5, 4, (samples, sampleRate, random) => {
    addGrains(samples, sampleRate, random, 70, 0, 0.16, 1.2, (fraction) => ({
      type: 'bp', f: random.range(900, 4000), q: 1.2, attack: 0.0004, decay: 0.004, gain: (1 - fraction * 0.7) * random.range(0.2, 0.7),
    }));
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 800, attack: 0.002, decay: 0.03, gain: 0.5, gen: random });
  }),
  stepSnow: mono(0.5, 4, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 1200, attack: 0.01, decay: 0.05, gain: 0.6, gen: random });
    // squeak
    addGrains(samples, sampleRate, random, 40, 0.01, 0.2, 1, (fraction) => ({
      type: 'bp', f: random.range(2200, 3200), q: 4, attack: 0.001, decay: 0.005, gain: (1 - fraction) * 0.4,
    }));
  }),
  stepWet: mono(0.6, 4, (samples, sampleRate, random) => {
    const lp = new Biquad(sampleRate).set('lp', 700, 1.5), wob = wander(random, sampleRate, 30);
    for (let stepIndex = 0; stepIndex < Math.floor(0.25 * sampleRate); stepIndex++) samples[stepIndex] += lp.run(random()) * ad(stepIndex / sampleRate, 0.01, 0.06) * (0.5 + wob());
    scatter(random, 8, 0.02, 0.25, 1, (time) => addModes(samples, sampleRate, time, [[random.range(250, 700), 0.012, 0.3]]));
    addThump(samples, sampleRate, 0.16, { f: 420, f2: 180, glide: 0.01, decay: 0.015, gain: 0.3 }); // suction pop
  }),
  stepSplash: mono(0.8, 4, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0, { type: 'bp', f: random.range(1200, 1800), q: 0.7, attack: 0.002, decay: 0.08, gain: 0.9, gen: random });
    addThump(samples, sampleRate, 0, { f: 150, f2: 70, glide: 0.02, decay: 0.05, gain: 0.4 });
    scatter(
      random, 30, 0.03, 0.6, 1.4,
      (time, stepIndex, fraction) => addDrop(samples, sampleRate, time, { f: random.range(700, 2400), rise: 0.8, dur: 0.02, decay: 0.005, gain: (1 - fraction) * 0.3 })
    );
  }),
  stepIce: mono(0.5, 4, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 3000, attack: 0.0002, decay: 0.005, gain: 0.8, gen: random });
    addModes(samples, sampleRate, 0, [[random.range(1800, 2400), 0.06, 0.3], [random.range(3500, 4200), 0.04, 0.2]]);
    addBurst(samples, sampleRate, 0.02, { type: 'hp', f: 5000, attack: 0.02, decay: 0.08, gain: 0.15, gen: random }); // slide
  }),
  stepMetal: mono(1, 4, (samples, sampleRate, random) => {
    const factor = random.range(0.9, 1.1);
    addModes(samples, sampleRate, 0, [[86 * factor, 0.5, 0.5], [141 * factor, 0.4, 0.35], [233 * factor, 0.3, 0.25], [372 * factor, 0.2, 0.2], [940 * factor, 0.06, 0.15]]);
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 1100, q: 1, attack: 0.0005, decay: 0.01, gain: 0.5, gen: random });
  }),
  frameClank: mono(0.45, 4, (samples, sampleRate, random) => {
    const factor = random.range(0.92, 1.08);
    addModes(samples, sampleRate, 0, [[182 * factor, 0.08, 0.3], [413 * factor, 0.06, 0.25], [961 * factor, 0.04, 0.2], [1704 * factor, 0.03, 0.15]]);
  }),
  hydraulic: mono(0.9, 4, (samples, sampleRate, random) => {
    addModes(samples, sampleRate, 0, [[random.range(2800, 3400), 0.008, 0.4]]); // valve
    addBurst(samples, sampleRate, 0.01, { type: 'hp', f: random.range(2600, 3400), attack: 0.03, decay: 0.12, gain: 0.7, gen: random });
    addBurst(samples, sampleRate, 0.01, { type: 'bp', f: 6000, q: 2, attack: 0.03, decay: 0.08, gain: 0.3, gen: random });
  }),
  // electric drive whine of the torso servos
  servoLoop: { seconds: 2, loop: 0.1, peak: 0.8, make([samples], sampleRate, random) {
    const gear = new Biquad(sampleRate).set('bp', 1900, 3), wob = wander(random, sampleRate, 5);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate, frequency = 340 * (1 + 0.01 * (wob() - 0.5));
      samples[stepIndex] = Math.sin(TAU * frequency * time) * 0.4 + Math.sin(TAU * frequency * 2 * time) * 0.25 + Math.sin(TAU * frequency * 3.02 * time) * 0.12 + gear.run(random()) * 0.35;
    }
  } },
  reactorHum: { ...LOW, seconds: 3, loop: 0.3, peak: 0.8, make([samples], sampleRate, random) {
    const fan = new Biquad(sampleRate).set('bp', 620, 1.5), brown = brownGen(random), lo = new Biquad(sampleRate).set('lp', 120, 0.7);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      samples[stepIndex] = Math.sin(TAU * 46 * time) * 0.5 + Math.sin(TAU * 92.3 * time) * 0.3 + Math.sin(TAU * 138 * time) * 0.12 * (0.7 + 0.3 * Math.sin(TAU * 0.4 * time))
        + fan.run(random()) * 0.25 + lo.run(brown()) * 0.4;
    }
  } },
  alarmBeep: mono(0.5, 1, (samples, sampleRate) => {
    const bp = new Biquad(sampleRate).set('bp', 1400, 0.8);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate, frequency = time < 0.14 ? 880 : time < 0.28 ? 660 : 0;
      samples[stepIndex] = frequency ? bp.run(Math.sign(Math.sin(TAU * frequency * time))) * (time % 0.14 < 0.12 ? 1 : 0) : 0;
    }
  }),
  dashBurst: mono(1, 3, (samples, sampleRate, random) => {
    const bp = new Biquad(sampleRate), lo = new Biquad(sampleRate).set('lp', 220, 0.7), brown = brownGen(random);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      if ((stepIndex & 31) === 0) bp.set('bp', 600 + 1400 * Math.min(1, time / 0.12) * Math.exp(-time * 2), 0.9);
      samples[stepIndex] = (bp.run(random()) * 1.2 + lo.run(brown()) * 1.4) * ad(time, 0.015, 0.22);
    }
    addThump(samples, sampleRate, 0, { f: 140, f2: 55, glide: 0.02, decay: 0.08, gain: 0.7, drive: 2 });
  }),
  ejectBang: mono(0.8, 1, (samples, sampleRate, random) => {
    for (const time of [0, 0.045, 0.09]) addBurst(samples, sampleRate, time, { type: 'hp', f: 1500, attack: 0.0002, decay: 0.01, gain: 1, gen: random, drive: 3 });
    addThump(samples, sampleRate, 0, { f: 120, f2: 50, glide: 0.03, decay: 0.12, gain: 0.8 });
    addModes(samples, sampleRate, 0.12, [[310, 0.15, 0.3], [740, 0.1, 0.2]]); // canopy away
  }),
  seatRocket: mono(2, 1, (samples, sampleRate, random) => {
    const bp = new Biquad(sampleRate);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      if ((stepIndex & 31) === 0) bp.set('bp', 400 + 1500 * Math.min(1, time / 0.6), 0.8);
      samples[stepIndex] = bp.run(random()) * ad(time, 0.03, 0.6) * 1.3;
    }
  }),
  embarkSeq: mono(2.3, 1, (samples, sampleRate, random) => {
    addModes(samples, sampleRate, 0, [[96, 0.25, 0.5], [210, 0.18, 0.35], [520, 0.1, 0.2]]); // hatch
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 900, attack: 0.001, decay: 0.03, gain: 0.6, gen: random });
    addBurst(samples, sampleRate, 0.3, { type: 'hp', f: 5000, attack: 0.05, decay: 0.15, gain: 0.35, gen: random }); // seals
    const lp = new Biquad(sampleRate);
    let phase = 0;
    for (let stepIndex = Math.floor(0.5 * sampleRate); stepIndex < Math.floor(2 * sampleRate); stepIndex++) { // reactor spooling up
      const time = stepIndex / sampleRate - 0.5, fraction = time / 1.5;
      if ((stepIndex & 63) === 0) lp.set('lp', 300 + 2500 * fraction, 1.5);
      phase = (phase + (70 + 830 * fraction * fraction) / sampleRate) % 1;
      samples[stepIndex] += lp.run(2 * phase - 1) * 0.35 * Math.sin(Math.PI * Math.min(1, fraction * 1.2)) ** 0.5;
    }
    for (const [time, frequency] of [[1.95, 1760], [2.05, 2349]]) addModes(samples, sampleRate, time, [[frequency, 0.05, 0.2]]); // HUD online
  }),
  hullHit: mono(1, 5, (samples, sampleRate, random) => {
    const factor = random.range(0.85, 1.15);
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 1200, q: 0.7, attack: 0.0003, decay: 0.015, gain: 1, gen: random, drive: 3 });
    addModes(samples, sampleRate, 0, [[312 * factor, 0.25, 0.35], [497 * factor, 0.18, 0.3], [781 * factor, 0.12, 0.25], [1243 * factor, 0.08, 0.2], [1987 * factor, 0.05, 0.12]]);
    addThump(samples, sampleRate, 0, { f: 120, f2: 50, glide: 0.02, decay: 0.08, gain: 0.8, drive: 1.5 });
  }),
  fleshHit: mono(0.4, 4, (samples, sampleRate, random) => {
    addThump(samples, sampleRate, 0, { f: 110, f2: 60, glide: 0.02, decay: 0.05, gain: 0.9 });
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 900, attack: 0.001, decay: 0.03, gain: 0.6, gen: random });
    addBurst(samples, sampleRate, 0.005, { type: 'hp', f: 2500, attack: 0.002, decay: 0.02, gain: 0.2, gen: random }); // cloth
  }),
  heartbeat: mono(0.8, 1, (samples, sampleRate) => {
    addThump(samples, sampleRate, 0, { f: 62, f2: 40, glide: 0.03, attack: 0.008, decay: 0.06, gain: 1 });
    addThump(samples, sampleRate, 0.24, { f: 58, f2: 38, glide: 0.03, attack: 0.008, decay: 0.05, gain: 0.7 });
  }),
};

export function createMech({ E: engine, S: soundConfig, space }: SoundContext & { space: Space }) {
  const mech = soundConfig.mech;
  let foot = 1, servo: Loop | null = null, hum: Loop | null = null, lastYaw: number | null = null, mode: string | null = null;
  let stage = 0, stageAt = 0, warnAt = 0; // how hurt the player is, since when, and when that sounds next

  const stepSample = (event: Point & { surface?: string | number }) => {
    let surface = event.surface;
    if (typeof surface === 'number') surface = SURFACE[surface];
    if (!surface) surface = space.surfaceAt(event.x, event.y) || 'ash';
    return mech.surfaces[surface as keyof typeof mech.surfaces] || 'stepEarth';
  };

  function footstep(event: EventPayloads['footstep']) {
    const mat = stepSample(event);
    foot = -foot;
    if (event.mode !== 'mech') {
      const voice = engine.voice({ prio: 3, len: 0.5, pan: foot * 0.12, er: 0.3 });
      if (voice) engine.sample(voice, mat, voice.t, { gain: mech.pilotStep, rate: mech.pilotRate });
      return;
    }
    const voice = engine.voice({ prio: 5, len: 1.1, pan: foot * mech.stepPan, er: 0.9, wet: 0.8 });
    if (!voice) return;
    engine.sample(voice, 'mechStep', voice.t, { gain: mech.step });
    engine.sample(voice, mat, voice.t + 0.005, { gain: mech.material });
    engine.sample(voice, 'frameClank', voice.t + 0.02, { gain: mech.clank });
    if (Math.random() < mech.hydraulicChance) engine.sample(voice, 'hydraulic', voice.t + 0.09, { gain: mech.hydraulic });
  }

  function hurt(event: EventPayloads['hurt']) {
    const pan = engine.side(event.fromX, event.fromY) * mech.hitPan, damageFraction = event.frac || 0.05;
    const voice = engine.voice({ prio: 7, len: 1.1, pan, er: 0.3 });
    if (!voice) return;
    const levelGain = clamp(Math.sqrt(damageFraction / mech.hurtRef), 0.35, 1.3);
    if (mode === 'mech') {
      engine.sample(voice, 'hullHit', voice.t, { gain: mech.hull * levelGain });
      engine.sample(voice, 'subThump', voice.t, { gain: mech.hull * levelGain * 0.3, rate: 1.1 });
      if (damageFraction > mech.alarmHit) engine.sample(voice, 'alarmBeep', voice.t + 0.12, { gain: mech.alarm * 0.8, dur: 0.15 });
    } else {
      engine.sample(voice, 'fleshHit', voice.t, { gain: mech.flesh * levelGain });
      engine.sample(voice, 'subThump', voice.t, { gain: mech.flesh * levelGain * 0.5, rate: 1.6 });
    }
    if (damageFraction > mech.muffleHit) engine.muffle(clamp(damageFraction * 1.6, 0, 0.6), 0.8);
  }

  /** A take-off or landing: [sample, gain, rate] layers, and what the feet push off or meet, `force` as hard as a full jump. */
  function leap(event: EventPayloads['jump' | 'land'], layers: Record<string, readonly (readonly [string, number, number?])[]>, force: number) {
    const voice = engine.voice({ prio: 6, len: 1.1, er: 0.9, wet: 0.5 }), factor = Math.sqrt(force);
    if (!voice) return;
    for (const [name, gain, rate] of layers[event.mode] ?? []) engine.sample(voice, name, voice.t, { gain: gain * factor, rate });
    const pilot = event.mode === 'pilot';
    engine.sample(voice, event.height > 0 ? mech.perch : stepSample(event), voice.t, { gain: (pilot ? mech.pilotStep : mech.material) * factor, rate: pilot ? mech.pilotRate : 1 });
  }

  /** Thrusters lift the mech once more in mid-air, or the pilot. */
  function thrust({ mode }: EventPayloads['jump']) {
    const voice = engine.voice({ prio: 6, len: 1.4, er: 0.8 });
    if (voice) for (const [name, gain, rate] of mech.boost[mode as keyof typeof mech.boost]) engine.sample(voice, name, voice.t, { gain, rate });
  }

  /** The dashing mech rams a machine. */
  function shove(event: EventPayloads['shove']) {
    const voice = engine.voice({ x: event.x, y: event.y, range: soundConfig.ranges.medium, prio: event.blocked ? 6 : 4, len: 1.2, er: 0.5 });
    if (voice) for (const [name, gain, rate] of mech.shove[event.blocked ? 'blocked' : 'light']) engine.sample(voice, name, voice.t, { gain, rate });
  }

  /** The cockpit's alarm or the pilot's heart: at once when it gets worse, quicker by stage, and quieter once a stage has lasted. */
  function warn(world: World, now: number) {
    const was = stage, warnings = mech.warning;
    stage = healthStage(world, was);
    if (stage !== was) stageAt = now;
    if (stage > was) warnAt = now;
    const warning = warnings[mode as 'mech' | 'pilot'], sound = warning?.stages?.[stage - 1];
    if (!sound || now < warnAt) return;
    warnAt = now + sound.every;
    const voice = engine.voice({ bus: 'ui', prio: 6, len: 0.8 });
    if (voice) engine.sample(
      voice, warning.sample, voice.t,
      { gain: sound.gain * lerp(1, warnings.settle.to, clamp((now - stageAt - warnings.settle.after) / warnings.settle.over, 0, 1)), vary: 0 }
    );
  }

  /** Loops and warnings that follow the player's state every frame. */
  function update(world: World, delta: number) {
    const player = world.player, now = engine.ac.currentTime, seat = world.opening ? 'mech' : player.mode; // it falls with the player inside
    if (seat !== mode) {
      mode = seat;
      engine.setCockpit(mode === 'mech');
    }
    const inMech = mode === 'mech';
    const yaw = engine.L.yaw;
    const turn = lastYaw === null || delta <= 0 ? 0 : Math.abs(angleDiff(yaw, lastYaw)) / delta;
    lastYaw = yaw;
    const speed = Math.hypot(player.vx || 0, player.vy || 0) / PLAYER.mech.speed;
    if (!engine.alive(servo)) servo = null;
    if (!engine.alive(hum)) hum = null;
    if (inMech && !servo) servo = engine.loop('servoLoop', { prio: 4, level: 0 });
    if (inMech && !hum) hum = engine.loop('reactorHum', { prio: 4, level: mech.hum });
    if (!inMech) { engine.stopLoop(servo, 0.2); engine.stopLoop(hum, 0.6); servo = hum = null; }
    if (servo) {
      const factor = clamp(turn / mech.servoFull, 0, 1);
      servo.v.spat.gain.setTargetAtTime(mech.servo * (factor * factor + speed * 0.12), now, 0.05);
      servo.src.playbackRate.setTargetAtTime(0.8 + 0.45 * factor, now, 0.08);
    }
    if (hum) {
      hum.v.spat.gain.setTargetAtTime(mech.hum * (1 + speed * 0.5), now, 0.3);
      hum.src.playbackRate.setTargetAtTime(1 + speed * 0.06, now, 0.3);
    }
    warn(world, now);
  }

  return {
    update,
    get mode() { return mode; },
    clear() { engine.stopLoop(servo, 0.2); engine.stopLoop(hum, 0.4); servo = hum = null; mode = null; lastYaw = null; stage = 0; engine.setCockpit(false); },
    on: {
      footstep, hurt, shove,
      jump: (event: EventPayloads['jump']) => (event.boost ? thrust(event) : leap(event, mech.jump, 1)),
      land: (event: EventPayloads['land']) => leap(event, mech.land, event.impact),
      dash(event: EventPayloads['dash']) {
        const voice = engine.voice({ prio: 6, len: 1, er: 0.8 });
        if (!voice) return;
        if (event.mode === 'mech') {
          engine.sample(voice, 'dashBurst', voice.t, { gain: mech.dash });
          engine.sample(voice, 'hydraulic', voice.t + 0.25, { gain: mech.hydraulic });
          engine.sample(voice, 'frameClank', voice.t + 0.22, { gain: mech.clank });
        } else engine.noise(voice, voice.t, 0.2, { freq: 1500, type: 'bandpass', q: 2, peak: mech.pilotDash, sweep: 0.4 });
      },
      eject() {
        const voice = engine.voice({ prio: 8, len: 2.2, er: 0.8 });
        if (!voice) return;
        engine.sample(voice, 'ejectBang', voice.t, { gain: mech.eject });
        engine.sample(voice, 'seatRocket', voice.t + 0.06, { gain: mech.eject * 0.8 });
        engine.sample(voice, 'alarmBeep', voice.t, { gain: mech.alarm, dur: 0.3 });
        engine.muffle(0.5, 1);
      },
      embark() {
        const voice = engine.voice({ prio: 7, len: 2.4 });
        if (voice) engine.sample(voice, 'embarkSeq', voice.t, { gain: mech.embark, vary: 0 });
      },
    },
  };
}
