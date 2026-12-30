// Mission beats outside the fight: side objectives (a sonar ping toward the objective, a done chime, a fail tone), perk
// picks (an offer shimmer, a pick confirm) and the free-play extraction: the radio call, a dropship heard far off that
// grows louder with doppler as it decelerates in, the landing roar, idle engines and pad pings while boarding, then the
// lift-off with the extracted stinger, or the ship leaving without you.
import type { Loop, SampleOptions, Score, SoundContext } from './types.ts';
import type { EventPayloads, World } from '../sim/types.ts';
import type { Point } from '../core/math.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addThump, addModes, brownGen, Biquad, wander, ad, scatter } from './dsp.ts';
import { clamp, lerp, smoothstep, TAU } from '../core/math.ts';
import { playScore } from './playback.ts';
import { LOW, mono } from './synth.ts';

/** Bell-like note (modal partials) at time t. */
const chime = (samples: Float32Array, sampleRate: number, time: number, frequency: number, levelGain: number, decay = 0.4) => addModes(
  samples, sampleRate, time,
  [[frequency, decay, levelGain], [frequency * 2.01, decay * 0.5, levelGain * 0.35], [frequency * 3.02, decay * 0.25, levelGain * 0.12]]
);

/** Generated samples for this module. */
export const MISSION_SAMPLES: Recipes = {
  // sonar-like ping with its own echoes: "something over there needs you"
  sidePing: mono(1.6, 1, (samples, sampleRate) => {
    for (const [time, levelGain] of [[0, 1], [0.21, 0.35], [0.42, 0.14]]) addModes(
      samples, sampleRate, time,
      [[1318, 0.32, 0.5 * levelGain], [2637, 0.1, 0.12 * levelGain], [659, 0.18, 0.15 * levelGain]]
    );
  }),
  sideDone: mono(1.4, 1, (samples, sampleRate, random) => {
    [784, 988, 1319].forEach((frequency, index) => chime(samples, sampleRate, index * 0.09, frequency, 0.45 - index * 0.05, 0.5));
    scatter(random, 24, 0.2, 1, 1.4, (time, index, fraction) => addModes(samples, sampleRate, time, [[random.range(4000, 8000), 0.02, (1 - fraction) * 0.05]]));
  }),
  sideFail: mono(1, 1, (samples, sampleRate) => {
    const lp = new Biquad(sampleRate).set('lp', 1600, 0.7);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, frequency = time < 0.22 ? 466 : 349, phase = (time * frequency) % 1;
      samples[index] = lp.run(Math.abs(phase * 4 - 2) - 1) * (time < 0.22 ? ad(time, 0.006, 0.12) : ad(time - 0.22, 0.006, 0.28)) * 0.7;
    }
  }),
  // perk offer: a rising glassy arpeggio over a soft swell with sparkle
  perkShimmer: mono(1.6, 1, (samples, sampleRate, random) => {
    [1047, 1319, 1568, 1976, 2349, 2637].forEach((frequency, index) => chime(samples, sampleRate, index * 0.07, frequency, 0.16 + index * 0.015, 0.45));
    const bp = new Biquad(sampleRate);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate;
      if ((index & 31) === 0) bp.set('bp', 2500 + 3000 * Math.min(1, time / 0.6), 3);
      samples[index] += bp.run(random()) * Math.sin(Math.PI * Math.min(1, time / 1.2)) * 0.1;
    }
    scatter(random, 40, 0.05, 1.3, 1.2, (time, index, fraction) => addModes(samples, sampleRate, time, [[random.range(5000, 10000), 0.015, (1 - fraction) * 0.06]]));
  }),
  // perk taken: a warm full chord struck once, with a low seat of weight under it
  perkPick: mono(1.4, 1, (samples, sampleRate, random) => {
    [523, 659, 784, 1047].forEach((frequency, index) => chime(samples, sampleRate, index * 0.012, frequency, 0.28, 0.7));
    addThump(samples, sampleRate, 0, { f: 140, f2: 70, glide: 0.02, decay: 0.08, gain: 0.5 });
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 5000, attack: 0.0005, decay: 0.006, gain: 0.25, gen: random });
  }),
  // dropship engines: two turbine whines beating, broadband jet roar and a slow thrust throb
  dropshipEngine: { seconds: 3, loop: 0.25, peak: 0.8, make([samples], sampleRate, random) {
    const roar = new Biquad(sampleRate).set('bp', 750, 0.6), low = new Biquad(sampleRate).set('lp', 180, 0.7), hiss = new Biquad(sampleRate).set('hp', 3500, 0.6);
    const brown = brownGen(random), gust = wander(random, sampleRate, 1.5);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, throb = 0.8 + 0.2 * Math.sin(TAU * 7.5 * time), whiteSample = random();
      const whine = Math.sin(TAU * 1870 * time) * 0.12 + Math.sin(TAU * 1912 * time) * 0.1 + Math.sin(TAU * 3790 * time) * 0.05;
      samples[index] = whine + roar.run(whiteSample) * 0.9 * (0.85 + 0.3 * gust()) + low.run(brown()) * 1.6 * throb + hiss.run(whiteSample) * 0.15;
    }
  } },
  // thrusters braking for the landing (or lifting off): a roar swelling and opening up, sub rumble, ground wash
  dropshipRoar: mono(3.4, 2, (samples, sampleRate, random) => {
    const brown = brownGen(random), lp = new Biquad(sampleRate), sub = new Biquad(sampleRate).set('lp', 90, 0.7), flutter = wander(random, sampleRate, 12);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, swell = Math.sin(Math.PI * Math.min(1, time / 3)) ** 0.7;
      if ((index & 31) === 0) lp.set('lp', 400 + 2600 * swell, 0.7);
      samples[index] = (lp.run(random()) * 0.9 * (0.8 + 0.4 * flutter()) + sub.run(brown()) * 2.2) * swell;
    }
    addGrains(samples, sampleRate, random, 60, 0.6, 2.8, 1, () => ({ type: 'bp', f: random.range(1500, 4000), q: 1, attack: 0.0004, decay: 0.004, gain: 0.15 })); // grit
  }, LOW),
};

export function createMission({ E: audioEngine, S: sound, music, radio }: SoundContext & {
  music: ReturnType<typeof import('./music.ts').createMusic>;
  radio: ReturnType<typeof import('./squad.ts').createSquad>['radio']
}) {
  const extraction = sound.extract, objectives = sound.objectives;
  type Dropship = Point & {
    sx: number; sy: number; eta: number; left: number; phase: 'inbound' | 'landed' | 'leaving';
    h: Loop | null; d: number | null; leaveT: number;
  };
  let ship: Dropship | null = null, call: (Point & { t: number }) | null = null;
  let lastT: number | null = null, up = false, pingAt = 0, arena: World['arena'] | null = null;

  const ui = (name: string, gain: number, options: SampleOptions & { delay?: number } = {}, length = 1.6) => {
    const voice = audioEngine.voice({ bus: 'ui', prio: 5, len: length, pan: options.pan });
    if (voice) audioEngine.sample(voice, name, voice.t + (options.delay || 0), { gain, rate: options.rate, vary: 0 });
  };

  /** Seconds until touchdown from world.extract, whether its t counts down to it or up to total. */
  function remaining(ex: NonNullable<World['extract']>) {
    if (lastT === null) up = !!ex.total && ex.t < ex.total * 0.5; // a fresh countdown starts near total
    else if (ex.t !== lastT) up = ex.t > lastT;
    lastT = ex.t;
    return Math.max(0, up && ex.total ? ex.total - ex.t : ex.t);
  }

  /** The ship starts far out beyond the landing zone (away from the arena centre) and high up. */
  function launch(x: number, y: number, eta: number) {
    const cx = arena ? arena.w / 2 : x, cy = arena ? arena.h / 2 : y;
    let dx = x - cx, dy = y - cy, distance = Math.hypot(dx, dy);
    if (distance < 1) { dx = 1; dy = 0; distance = 1; }
    ship = { x, y, sx: x + (dx / distance) * extraction.from, sy: y + (dy / distance) * extraction.from, eta: Math.max(1, eta), left: eta, phase: 'inbound', h: null, d: null, leaveT: 0 };
  }

  function engine(ship: Dropship) {
    if (audioEngine.alive(ship.h)) return ship.h;
    const { sx: x, sy: y } = ship;
    const place = { x, y, h: extraction.height, range: sound.ranges.sky, prio: 5, level: extraction.engine, occlusion: false, er: 0.3, wet: 1.3 };
    ship.h = audioEngine.loop('dropshipEngine', place, { fadeIn: 1 });
    ship.d = null;
    return ship.h;
  }

  /** Move the engine voice to (x, y, h) and pitch it by its closing speed (doppler) times the engine's own rate. */
  function place(ship: Dropship, x: number, y: number, height: number, rate: number, level: number, delta: number) {
    const hd = engine(ship);
    if (!hd) return;
    hd.v.x = x; hd.v.y = y; hd.v.h = height; hd.v.level = level;
    const distance = Math.hypot(x - audioEngine.L.x, y - audioEngine.L.y, height), soundSpeed = sound.space.speed;
    const vr = ship.d === null || delta <= 0 ? 0 : (distance - ship.d) / delta; // + receding
    ship.d = distance;
    hd.src.playbackRate.setTargetAtTime(rate * clamp(soundSpeed / (soundSpeed + vr), extraction.doppler[0], extraction.doppler[1]), audioEngine.ac.currentTime, 0.12);
  }

  function fly(active: Dropship, world: World, delta: number) {
    const ex = world.extract;
    if (active.phase === 'inbound') {
      active.left = ex && ex.state === 'inbound' ? remaining(ex) : Math.max(0, active.left - delta);
      const fraction = clamp(1 - active.left / active.eta, 0, 1), progress = 1 - (1 - fraction) ** extraction.ease;
      const height = lerp(extraction.height, extraction.hover, smoothstep(0, 0.9, fraction));
      const rate = lerp(1, extraction.hoverRate, smoothstep(0.7, 1, fraction)), level = extraction.engine * lerp(1, extraction.hoverBoost, smoothstep(0.6, 1, fraction));
      place(active, lerp(active.sx, active.x, progress), lerp(active.sy, active.y, progress), height, rate, level, delta);
    } else if (active.phase === 'landed') {
      place(active, active.x, active.y, extraction.hover * 0.3, extraction.idleRate, extraction.engine * extraction.idle, delta);
      const now = audioEngine.ac.currentTime;
      if (ex?.state === 'boarding' && now > pingAt) {
        if (ex.holding) { // on the pad: helmet pings quicken and rise with boarding progress
          const boarding = clamp(ex.board || 0, 0, 1);
          pingAt = now + lerp(extraction.boardGap[0], extraction.boardGap[1], boarding);
          const confirmation = audioEngine.voice({ bus: 'ui', prio: 4, len: 0.3 });
          if (confirmation) audioEngine.sample(confirmation, 'beaconBeep', confirmation.t, { gain: extraction.boardPing, rate: lerp(1, extraction.boardRise, boarding), vary: 0 });
        } else { // the pad calls you in
          pingAt = now + extraction.pingGap;
          const voice = audioEngine.voice({ x: active.x, y: active.y, range: sound.ranges.medium, prio: 3, len: 0.4 });
          if (voice) audioEngine.sample(voice, 'beaconBeep', voice.t, { gain: extraction.ping, rate: 0.8 });
        }
      }
    } else { // leaving: up and out, engines spooling up, then gone
      active.leaveT += delta;
      const fraction = active.leaveT / extraction.leaveTime;
      if (fraction >= 1) { audioEngine.stopLoop(active.h, 1.5); ship = null; return; }
      const x = active.x + (active.sx - active.x) * fraction * fraction, y = active.y + (active.sy - active.y) * fraction * fraction;
      place(
        active, x, y, extraction.hover + extraction.height * fraction,
        lerp(extraction.idleRate, extraction.leaveRate, Math.min(1, fraction * 3)),
        extraction.engine * extraction.hoverBoost * (1 - fraction), delta
      );
    }
  }

  function roar(gain: number, rate: number) {
    const voice = audioEngine.voice({
      x: ship?.x ?? audioEngine.L.x, y: ship?.y ?? audioEngine.L.y, range: sound.ranges.huge, prio: 7, len: 4,
      er: 1, wet: 1.3, lag: true, occlusion: false
    });
    if (!voice) return null;
    audioEngine.sample(voice, 'dropshipRoar', voice.t, { gain, rate });
    audioEngine.sample(voice, 'dustHiss', voice.t + 0.8, { gain: gain * 0.4, rate: 1.1 });
    return voice;
  }

  function land(event: Point) {
    if (!ship && event?.x !== undefined) launch(event.x, event.y, 1); // the call was missed: it is here now
    if (ship?.phase !== 'inbound') return;
    ship.phase = 'landed';
    pingAt = audioEngine.ac.currentTime + 2;
    const voice = roar(extraction.roar, 1);
    if (!voice) return;
    audioEngine.sample(voice, 'subThump', voice.t + 2.2, { gain: extraction.gear, rate: 0.6 }); // skids take the weight
    audioEngine.sample(voice, 'frameClank', voice.t + 2.25, { gain: extraction.gear * 0.6, rate: 0.6 });
    audioEngine.sample(voice, 'hydraulic', voice.t + 2.9, { gain: extraction.gear * 0.5, rate: 0.7 }); // ramp coming down
    audioEngine.sample(voice, 'stepMetal', voice.t + 3.5, { gain: extraction.gear * 0.5, rate: 0.8 });
    if (voice.spat.gain.value > extraction.duckFrom) audioEngine.duck(sound.duck.big, 1, 1.5);
  }

  function leave(made: boolean) {
    if (ship && ship.phase !== 'leaving') { ship.phase = 'leaving'; ship.leaveT = 0; roar(extraction.roar * (made ? 1 : 0.7), made ? 1.1 : 1.2); }
    lastT = null;
    call = null;
  }

  return {
    update(world: World, delta: number) {
      const ex = world.extract;
      arena = world.arena || null;
      if (!ship && ex && (ex.state === 'inbound' || call)) launch(ex.x, ex.y, remaining(ex));
      else if (!ship && call) launch(call.x, call.y, call.t);
      call = null;
      if (!ship) return;
      if (ex?.state === 'boarding') land(ex); // the state is the truth if an event was missed
      else if (ex?.state === 'done' || ex?.state === 'failed') leave(ex.state === 'done');
      fly(ship, world, delta);
    },
    clear() { if (ship) audioEngine.stopLoop(ship.h, 0.5); ship = call = lastT = null; },
    on: {
      sideStart: (event: EventPayloads['sideStart']) => ui('sidePing', objectives.ping, { pan: audioEngine.side(event.x, event.y) * objectives.lean }),
      sideDone: () => ui('sideDone', objectives.done),
      sideFail: () => ui('sideFail', objectives.fail),
      picksOffer: () => ui('perkShimmer', objectives.offer),
      picked: () => ui('perkPick', objectives.pick),
      extractCall(event: EventPayloads['extractCall']) {
        radio(extraction.callChirps, { gain: sound.squad.radio.gain * extraction.radio });
        if (!ship) call = { x: event.x ?? audioEngine.L.x, y: event.y ?? audioEngine.L.y, t: event.t ?? extraction.eta };
      },
      extractArrive: land,
      extracted() { // missionWon follows with the helmet chimes; the score resolves here (once, if both sting)
        leave(true);
        music.sting('won');
      },
      extractFail() {
        leave(false);
        ui('sideFail', objectives.fail, { rate: 0.8 });
      },
    },
  };
}
// The way home (world.lift): the carrier's beacon calling from where it waits, its cables coming down and taking hold, and the lift.

export function createLiftSounds({ E: engine, S: sound }: SoundContext) {
  const liftSettings = sound.lift;
  let next = 0; // when the beacon calls again

  const play = (score: Score) => playScore(engine, engine.voice({ prio: 9, len: 4, er: 0.8 }), score, { vary: 0 });

  return {
    update({ lift, player }: World) {
      const now = engine.ac.currentTime, { sample, every, gain, rate, second, near } = liftSettings.call;
      if (lift?.state !== 'waiting' || now < next) return;
      next = now + every;
      if (Math.hypot(player.x - lift.x, player.y - lift.y) < near) return;
      const voice = engine.voice({ x: lift.x, y: lift.y, h: 60, range: sound.ranges.huge, prio: 3, len: 2, wet: 1.4, occlusion: false });
      if (voice) for (const [after, factor] of [[0, 1], [second, 1.26]]) engine.sample(voice, sample, voice.t + after, { gain, rate: rate * factor, vary: 0 });
    },
    clear() { next = 0; },
    on: { liftGrab: () => play(liftSettings.grab), liftLatch: () => play(liftSettings.latch), liftAway: () => play(liftSettings.away) },
  };
}
