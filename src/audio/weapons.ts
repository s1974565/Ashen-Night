// Fire that lands, and the small guns: the pilot's sidearm, rocket salvos, hit confirms (with a sharper crit layer on weak points)
// flames taking hold, and impacts on walls and on the ground by surface. The mech's gatling lives in cannon.ts, its other main guns in
// mainguns.ts, allied guns in guns.ts, turrets in turret.ts.
import type { Player, EventPayloads } from '../sim/types.ts';
import type { Space, SoundContext } from './types.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addDrop, addThump, addModes, pinkGen, Biquad, onePole, ad, scatter } from './dsp.ts';
import { TAU } from '../core/math.ts';
import { PLAYER } from '../config/index.ts';
import { LOW } from './synth.ts';
import { createCannon } from './cannon.ts';
import { createMainGuns } from './mainguns.ts';

/** Generated samples for this module. */
export const WEAPON_SAMPLES: Recipes = {
  // a muzzle blast from the chest, under the sidearm
  pistolBlast: { seconds: 0.6, variants: 5, make([samples], sampleRate, random) {
    const pink = pinkGen(random);
    addThump(samples, sampleRate, 0, { f: random.range(130, 160), f2: 46, glide: 0.03, decay: 0.085, gain: 0.9, drive: 2.5 });
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 2600, f2: 280, q: 0.7, attack: 0.001, decay: 0.07, gain: 0.9, gen: pink, drive: 2 });
    addBurst(samples, sampleRate, 0.004, { type: 'bp', f: random.range(560, 720), f2: 240, q: 1.4, attack: 0.002, decay: 0.11, gain: 0.5, gen: random });
  } },
  // a deep body thump reused by heavy things (rate < 1 makes it bigger)
  subThump: { ...LOW, seconds: 0.8, variants: 4, make([samples], sampleRate, random) {
    addThump(samples, sampleRate, 0, { f: random.range(84, 96), f2: 34, glide: 0.06, attack: 0.003, decay: 0.16, gain: 1, drive: 1.5 });
  } },
  pistolCrack: { seconds: 0.25, variants: 5, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 2800, attack: 0.0002, decay: 0.004, gain: 1, gen: random, drive: 2 });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: random.range(1600, 2100), q: 1, attack: 0.0005, decay: 0.025, gain: 0.7, gen: random });
    addThump(samples, sampleRate, 0, { f: 260, f2: 110, glide: 0.01, decay: 0.03, gain: 0.5 });
    addBurst(samples, sampleRate, 0.003, { type: 'bp', f: 900, q: 0.7, attack: 0.002, decay: 0.06, gain: 0.25, gen: random });
  } },
  rocketIgnite: { seconds: 0.25, variants: 4, make([samples], sampleRate, random) {
    addThump(samples, sampleRate, 0, { f: 320, f2: 80, glide: 0.015, decay: 0.025, gain: 0.8, drive: 2 });
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 1800, attack: 0.0005, decay: 0.015, gain: 0.8, gen: random, drive: 2 });
    addGrains(samples, sampleRate, random, 8, 0.01, 0.12, 1.5, () => ({ type: 'hp', f: 4000, attack: 0.0002, decay: 0.002, gain: 0.3 }));
  } },
  // motor roar receding: bandpass sweeping down with a crackling motor flutter
  rocketWhoosh: { seconds: 1.3, variants: 4, make([samples], sampleRate, random) {
    const filter = new Biquad(sampleRate), roar = new Biquad(sampleRate).set('lp', 320, 0.7), flutter = onePole(sampleRate, 70);
    const f0 = random.range(1300, 1700);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      if ((stepIndex & 31) === 0) filter.set('bp', f0 * Math.exp(-time * 1.6) + 260, 1.3);
      const am = 0.55 + 0.9 * Math.abs(flutter(random()));
      const whiteSample = random();
      samples[stepIndex] = (filter.run(whiteSample) * 1.4 + roar.run(whiteSample) * 0.8) * am * ad(time, 0.02, 0.38);
    }
  } },
  // the hit confirm: a crisp short tick the player learns to love
  hitTick: { seconds: 0.07, variants: 3, make([samples], sampleRate, random) {
    const frequency = random.range(1850, 2000);
    addModes(samples, sampleRate, 0, [[frequency, 0.012, 0.7], [frequency * 2.01, 0.008, 0.35]]);
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 6000, attack: 0.0002, decay: 0.0015, gain: 0.4, gen: random });
  } },
  // round into chitin
  chitinHit: { seconds: 0.2, variants: 5, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'bp', f: random.range(1900, 2600), q: 1.5, attack: 0.0004, decay: 0.012, gain: 0.8, gen: random, drive: 2 });
    addBurst(samples, sampleRate, 0.002, { type: 'bp', f: random.range(600, 800), q: 1, attack: 0.001, decay: 0.02, gain: 0.6, gen: random });
    addThump(samples, sampleRate, 0, { f: 190, f2: 90, glide: 0.01, decay: 0.02, gain: 0.4 });
  } },
  // weak point: the plate gives way: a hard brittle snap, a spray of cracking shell, a dull knock into the body
  critCrack: { seconds: 0.35, variants: 4, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 3000, attack: 0.0002, decay: 0.004, gain: 1, gen: random, drive: 3 });
    addBurst(samples, sampleRate, 0.0005, { type: 'bp', f: random.range(3800, 4800), q: 2, attack: 0.0003, decay: 0.01, gain: 0.7, gen: random, drive: 2 });
    addGrains(samples, sampleRate, random, 22, 0.002, 0.06, 1.6, (fraction) => ({
      type: 'bp', f: random.range(1500, 5500), q: 1.4, attack: 0.0002, decay: random.range(0.0015, 0.004), gain: (1 - fraction) * random.range(0.3, 0.8),
    }));
    addThump(samples, sampleRate, 0.004, { f: 150, f2: 70, glide: 0.012, decay: 0.035, gain: 0.7, drive: 1.5 });
  } },
  // the crit confirm inside the helmet: a bright double tick a fifth above the hit tick
  critTick: { seconds: 0.12, variants: 2, make([samples], sampleRate, random) {
    const frequency = random.range(2850, 2950);
    addModes(samples, sampleRate, 0, [[frequency, 0.01, 0.6], [frequency * 1.5, 0.008, 0.35], [frequency * 2.02, 0.006, 0.2]]);
    addModes(samples, sampleRate, 0.032, [[frequency * 1.335, 0.016, 0.55], [frequency * 2.67, 0.009, 0.25]]);
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 7000, attack: 0.0002, decay: 0.0012, gain: 0.45, gen: random });
  } },
  // a round into soil: thud, clods pattering back down, a puff of dust
  impactDirt: { seconds: 0.7, variants: 5, make([samples], sampleRate, random) {
    addThump(samples, sampleRate, 0, { f: random.range(120, 150), f2: 55, glide: 0.015, decay: 0.04, gain: 0.8 });
    addBurst(samples, sampleRate, 0, { type: 'lp', f: random.range(500, 700), q: 0.7, attack: 0.001, decay: 0.035, gain: 0.9, gen: random });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 1800, q: 0.8, attack: 0.0004, decay: 0.006, gain: 0.5, gen: random });
    addGrains(samples, sampleRate, random, 26, 0.06, 0.55, 1.3, (fraction) => ({
      type: 'bp', f: random.range(500, 2400), q: 1.1, attack: 0.0005, decay: random.range(0.003, 0.008), gain: (1 - fraction) * random.range(0.08, 0.3),
    }));
    addBurst(samples, sampleRate, 0.01, { type: 'hp', f: 2500, attack: 0.02, decay: 0.08, gain: 0.12, gen: random });
  } },
  // a round into asphalt or concrete: a hard crack, a chip ring, grit spraying out
  impactHard: { seconds: 0.5, variants: 5, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 2200, attack: 0.0002, decay: 0.004, gain: 1, gen: random, drive: 2.5 });
    const factor = random.range(0.9, 1.12);
    addModes(samples, sampleRate, 0.0005, [[880 * factor, 0.012, 0.45], [1720 * factor, 0.008, 0.3], [3150 * factor, 0.005, 0.2]]);
    addThump(samples, sampleRate, 0, { f: 220, f2: 110, glide: 0.008, decay: 0.015, gain: 0.4 });
    scatter(random, 16, 0.004, 0.3, 1.8, (time, stepIndex, fraction) => addModes(samples, sampleRate, time, [[random.range(2200, 6500), 0.004, (1 - fraction) * 0.2]]));
    addBurst(samples, sampleRate, 0.003, { type: 'hp', f: 4500, attack: 0.004, decay: 0.03, gain: 0.25, gen: random });
  } },
  // a round into water: a plop that rises, the splash, droplets falling back
  impactWater: { seconds: 0.9, variants: 5, make([samples], sampleRate, random) {
    const sampleCount = Math.floor(0.05 * sampleRate), f0 = random.range(380, 520);
    let phase = 0;
    for (let stepIndex = 0; stepIndex < sampleCount; stepIndex++) { const time = stepIndex / sampleRate; phase += TAU * f0 * (1 + 2.2 * time / 0.05) / sampleRate; samples[stepIndex] += Math.sin(phase) * ad(time, 0.002, 0.014) * 0.7; }
    addBurst(samples, sampleRate, 0.002, { type: 'bp', f: random.range(1300, 1900), q: 0.7, attack: 0.003, decay: 0.07, gain: 0.8, gen: random });
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 400, attack: 0.002, decay: 0.03, gain: 0.5, gen: random });
    scatter(random, 24, 0.08, 0.7, 1.3, (time, stepIndex, fraction) => {
      addDrop(samples, sampleRate, time, { f: random.range(900, 3000), dur: 0.015, attack: 0.0008, decay: 0.004, gain: (1 - fraction) * 0.25 });
    });
  } },
  // a round into snow: muffled pff, a soft thump, powder settling
  impactSnow: { seconds: 0.6, variants: 4, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'lp', f: random.range(800, 1100), q: 0.6, attack: 0.002, decay: 0.03, gain: 0.8, gen: random });
    addThump(samples, sampleRate, 0, { f: 95, f2: 50, glide: 0.01, decay: 0.03, gain: 0.5 });
    addBurst(samples, sampleRate, 0.01, { type: 'hp', f: 3000, attack: 0.03, decay: 0.12, gain: 0.15, gen: random });
    addGrains(samples, sampleRate, random, 14, 0.01, 0.2, 1, (fraction) => ({ type: 'bp', f: random.range(2000, 3200), q: 4, attack: 0.001, decay: 0.004, gain: (1 - fraction) * 0.2 }));
  } },
  // round off steel or stone: spark ping and a whizz
  ricochet: { seconds: 0.6, variants: 4, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 2500, attack: 0.0003, decay: 0.004, gain: 0.8, gen: random });
    const frequency = random.range(2400, 3800);
    addModes(samples, sampleRate, 0.002, [[frequency, 0.05, 0.3], [frequency * 1.48, 0.035, 0.2]]);
    const filter = new Biquad(sampleRate);
    const sampleCount = Math.floor(0.4 * sampleRate), f0 = random.range(4500, 6000);
    for (let stepIndex = 0; stepIndex < sampleCount; stepIndex++) {
      const time = stepIndex / sampleRate;
      if ((stepIndex & 31) === 0) filter.set('bp', f0 * (1 - 0.55 * time / 0.4), 8);
      samples[stepIndex + Math.floor(0.01 * sampleRate)] += filter.run(random()) * ad(time, 0.03, 0.08) * 0.9;
    }
  } },
};

export function createWeapons({ E: engine, S: sound, space }: SoundContext & { space: Space }) {
  const weapons = sound.weapons, cannon = createCannon({ E: engine, S: sound }), guns = createMainGuns({ E: engine, S: sound });
  let mode = 'mech', tickAt = -1, critAt = -1, breakAt = -1; // when the last confirm, weak-point hit and weak-point kill were heard

  function pilotShot() {
    const voice = engine.voice({ prio: weapons.prio, bus: 'weapons', len: 0.3, er: 0.8, wet: 1 });
    if (!voice) return;
    engine.sample(voice, 'pistolCrack', voice.t, { gain: weapons.pilot.crack });
    engine.sample(voice, 'pistolBlast', voice.t, { gain: weapons.pilot.body, rate: 1.9 });
    engine.sample(voice, 'subThump', voice.t, { gain: weapons.pilot.sub, rate: 2.2 });
  }

  function rocketSalvo(count: number, interval: number) {
    const voice = engine.voice({ prio: weapons.prio, bus: 'weapons', len: count * interval + 1.4, er: 0.8, wet: 1 });
    if (!voice) return;
    for (let stepIndex = 0; stepIndex < count; stepIndex++) {
      const at = voice.t + stepIndex * interval, pan = (stepIndex % 2 ? 1 : -1) * weapons.rocketPan;
      engine.sample(voice, 'rocketIgnite', at, { gain: weapons.rocket.ignite, pan });
      const handle = engine.sample(voice, 'rocketWhoosh', at, { gain: weapons.rocket.whoosh, pan, lp: 7000 });
      handle.f!.frequency.setValueAtTime(7000, at);
      handle.f!.frequency.exponentialRampToValueAtTime(900, at + 1.1); // the rocket races away
    }
  }

  /** A round striking the ground where the crosshair pointed: by surface, heavier for the cannon. */
  function groundHit(event: EventPayloads['hit']) {
    const ground = weapons.ground, [name, rate] = ground.surfaces[space.surfaceAt(event.x, event.y) as keyof typeof ground.surfaces] || ground.surfaces.dirt;
    const heavy = mode === 'mech', factor = heavy ? 1 : ground.pilot;
    const voice = engine.voice({ x: event.x, y: event.y, range: sound.ranges.small, prio: 1, len: 0.4, er: 0.3 });
    if (!voice) return;
    engine.sample(voice, name, voice.t, { gain: ground.gain * factor, rate: rate * (heavy ? 1 : ground.pilotRate) });
    if (heavy) engine.sample(voice, 'subThump', voice.t, { gain: ground.sub, rate: 2.2 });
  }

  /** Weak point: a hard snap on the body and a bright double tick in the helmet, on top of the normal hit. */
  function crit(event: EventPayloads['hit'], mine: boolean) {
    const critical = weapons.crit, now = engine.ac.currentTime;
    if (now - critAt < critical.gap) return;
    critAt = now;
    if (mine) {
      const confirmation = engine.voice({ bus: 'ui', prio: 5, len: 0.15 });
      if (confirmation) engine.sample(confirmation, 'critTick', confirmation.t, { gain: critical.tick, vary: 0.01 });
    }
    const voice = engine.voice({ x: event.x, y: event.y, range: sound.ranges.small, prio: mine ? 4 : 2, len: 0.4, er: 0.3 });
    if (voice) engine.sample(voice, 'critCrack', voice.t, { gain: critical.crack });
  }

  return {
    /** Every frame; p: the player. */
    update(pilot: Player) { mode = pilot.mode; cannon.update(pilot); guns.update(pilot); },
    clear() { cannon.clear(); guns.clear(); },
    on: {
      shot(event: EventPayloads['shot']) {
        if (event.mode !== 'mech') pilotShot();
        else if (weapons.guns[event.gun as keyof typeof weapons.guns]) guns.shot(event.gun as keyof typeof weapons.guns, event.side);
        else cannon.shot(event.side);
      },
      rocketSalvo(event: EventPayloads['rocketSalvo']) {
        const rockets = PLAYER.mech.rockets;
        rocketSalvo(event.count ?? rockets.count, rockets.interval);
      },
      hit(event: EventPayloads['hit']) {
        if (event.ground) return groundHit(event);
        if (event.wall) {
          const voice = engine.voice({ x: event.x, y: event.y, range: sound.ranges.small, prio: 1, len: 0.6, er: 0.3 });
          if (voice) engine.sample(voice, Math.random() < weapons.ricochetChance ? 'ricochet' : 'chipStone', voice.t, { gain: weapons.wallHit });
          return;
        }
        const mine = event.owner === 'player', dull = event.bounce ? weapons.bounce : event.part ? weapons.part : null;
        if (mine && engine.ac.currentTime - tickAt > weapons.tickGap) { // the confirm tick is duller the less got through: the ear learns shell from flesh from weak point
          tickAt = engine.ac.currentTime;
          const confirmation = engine.voice({ bus: 'ui', prio: 4, len: 0.1 });
          if (confirmation) engine.sample(confirmation, 'hitTick', confirmation.t, dull ? { gain: weapons.hitTick * dull.tick, rate: dull.tickRate } : { gain: weapons.hitTick });
        }
        const voice = engine.voice({ x: event.x, y: event.y, range: sound.ranges.small, prio: mine ? 3 : 1, len: event.bounce ? 0.6 : 0.25, er: 0.2 });
        if (voice && event.bounce) engine.sample(voice, 'ricochet', voice.t, { gain: mine ? weapons.bounce.ring : weapons.bounce.others, rate: weapons.bounce.rate });
        else if (voice) engine.sample(voice, 'chitinHit', voice.t, { gain: (mine ? weapons.hit : weapons.hit * 0.6) * (event.part ? weapons.part.body : 1) });
        if (event.crit) crit(event, mine);
      },
      kill(event: EventPayloads['kill']) { // a weak-point kill breaks the shell open
        if (!event.crit || engine.ac.currentTime - breakAt < weapons.crit.gap) return;
        breakAt = engine.ac.currentTime;
        const voice = engine.voice({ x: event.x, y: event.y, range: sound.ranges.small, prio: 3, len: 0.8, er: 0.3 });
        if (!voice) return;
        engine.sample(voice, 'critCrack', voice.t, { gain: weapons.crit.kill, rate: 0.75 });
        engine.sample(voice, 'crunchBig', voice.t + 0.01, { gain: weapons.crit.kill * 0.8, rate: 1.25 });
      },
    },
  };
}
