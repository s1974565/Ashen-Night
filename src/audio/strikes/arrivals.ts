// What a landed beacon has called, heard before it is there: guns and whistles of a salvo, planes on their way in, the pod's roar,
// the capacitors and the beam charging.
import type { EventPayloads, PackedDef, World } from '../../sim/types.ts';
import type { StrikeByKind } from '../../config/index.ts';
import type { StrikeSounds, ScheduledSounds } from '../strikes.ts';
import { PLAYER, STRIKE_RULES } from '../../config/index.ts';
import { flightTime } from '../../core/flight/ship.ts';
import { wayOf } from '../../sim/reach.ts';
import { isJet, isPacked, jetApproach, jetLead, opensAt, packedWith, passStarts, salvoCount, salvoSpan } from '../../sim/salvo.ts';
import { motifOf } from '../motifs.ts';
import { playScore } from '../playback.ts';

export function createArrivals({ E: engine, S: sound, at, ship, flyby, incoming, defOf, agenda }: StrikeSounds & ScheduledSounds) {
  const strikeSettings = sound.strikes, { later } = agenda;

  /** Guns and whistles of a salvo, all its passes long, whose first shell lands at time `first`; the guns rest between two passes. */
  function salvo(event: EventPayloads['beacon'], definition: StrikeByKind['fire' | 'barrage' | 'carpet'], first: number) {
    const span = salvoSpan(definition), starts = passStarts(definition), flight = flightTime('shell'), [x, y] = ship.falling(event.x, event.y);
    for (let stepIndex = 0, count = Math.max(1, Math.round(span / strikeSettings.whistleEvery)); stepIndex < count; stepIndex++) {
      const lands = first + (stepIndex ? (stepIndex - Math.random() * 0.5) / count * span : 0);
      later(lands - flight, (late) => incoming(x, y, Math.max(0.2, flight - late), { ...strikeSettings.whistles[definition.kind], bus: 'strikes' }));
    }
    for (const start of starts) {
      for (let time = 0; time < span - starts[starts.length - 1]; time += strikeSettings.ship.gunEvery) later(
        first + start + time - flight, () => ship.thump(strikeSettings.ship.guns, 0.9 + Math.random() * 0.2)
      );
    }
  }

  /** The carriers of a salvo that comes packed, bursting open one by one, and in each pass the air torn by all that races down out of them, and the blow of it all. */
  function packsOpen(event: EventPayloads['beacon'], definition: PackedDef, first: number) {
    const { peak, freq: frequency, sweep, over } = strikeSettings.packRush, { fall } = definition.split;
    for (const start of passStarts(definition)) {
      later(first + start - fall, () => {
        const voice = at(event.x, event.y, 'huge', 4, fall + over, { lag: true, er: 0.6 });
        if (voice) engine.noise(voice, voice.t, over, { color: 'pink', type: 'bandpass', q: 0.8, freq: frequency, peak, attack: fall, sweep });
      });
      // a voice of its own: single rounds are small, many of them go unheard, and none is louder than the guns
      later(first + start, () => {
        const voice = at(event.x, event.y, 'huge', 9, 2, { lag: true, er: 1, wet: 1.2 }), { score, dip } = strikeSettings.packBlow;
        playScore(engine, voice, score);
        if (voice) for (const [bus, level] of Object.entries(dip.levels)) engine.dip(bus as Parameters<typeof engine.dip>[0], level, dip.hold, 'strikes');
      });
    }
    for (let stepIndex = 0, carrier = 0; stepIndex < salvoCount(definition); stepIndex++) {
      if (stepIndex % definition.count === 0) carrier = 0; // the first of a pass
      if (stepIndex !== packedWith(definition, stepIndex) || carrier++ % strikeSettings.packEvery) continue;
      later(first + opensAt(definition, stepIndex), () => {
        const voice = at(event.x, event.y, 'large', 3, 0.5, { lag: true, er: 0.6 });
        if (voice) for (const [sample, gain, rate] of strikeSettings.packOpen) engine.sample(voice, sample, voice.t, { gain, rate });
      });
    }
  }

  /** The thunder of a carpet of bombs rolling off, pass by pass. */
  function carpetRoll(event: EventPayloads['beacon'], definition: PackedDef, first: number) {
    for (const after of passStarts(definition)) {
      later(first + after, () => {
        const voice = at(event.x, event.y, 'huge', 4, 6, { lag: true, er: 1, wet: 1.4 });
        if (voice) engine.sample(voice, 'blastTail', voice.t + 0.2, { gain: strikeSettings.carpetRoll, rate: 0.8 });
      });
    }
  }

  /** A pod that lands at (x, y) in T s: let go high above, then its roar. */
  function podFall(x: number, y: number, delay: number) {
    const length = Math.min(delay, 3), now = engine.ac.currentTime;
    later(now + delay - flightTime('pod', delay), () => ship.thump(strikeSettings.ship.release));
    const voice = at(...ship.falling(x, y), 'huge', 4, delay + 0.2, { at: now + delay - length, occlusion: false });
    if (voice) engine.sample(voice, 'podFall', voice.t, { gain: strikeSettings.podFall, offset: 3 - length });
  }

  /** What strike `def` sounds like in the T s until it is there, by its kind. */
  const approach: Record<string, (event: EventPayloads['beacon'], definition: World['arsenal'][string], delay: number) => void> = {
    rail(event, definition, delay) {
      const voice = at(event.x, event.y, 'large', 5, delay + 0.2, { at: engine.ac.currentTime + 0.2 });
      if (voice) engine.sample(voice, 'railCharge', voice.t, { gain: strikeSettings.railCharge, rate: 1.6 / Math.max(0.4, delay - 0.2) });
    },
    emp(event, definition, delay) {
      const voice = at(event.x, event.y, 'medium', 3, delay + 0.2);
      if (!voice) return;
      engine.tone(voice, voice.t, 0.05, { freq: 40, type: 'sawtooth', peak: strikeSettings.empHum, attack: delay, slide: 10 });
      engine.sample(voice, 'arcBuzz', voice.t + delay * 0.4, { gain: strikeSettings.empHum, dur: delay * 0.6, fadeIn: delay * 0.5 });
    },
    wing: (event, definition, delay) => later(engine.ac.currentTime + delay, () => ship.takeOff(STRIKE_RULES.wing.arrive * 0.5)),
    lance(event, definition, delay) {
      const voice = at(event.x, event.y, 'huge', 4, delay + 0.5);
      if (!voice) return;
      engine.tone(voice, voice.t, 0.1, { freq: 55, type: 'sawtooth', peak: strikeSettings.lanceCharge, attack: delay, slide: 2 });
      engine.noise(voice, voice.t, 0.1, { color: 'pink', freq: 300, peak: strikeSettings.lanceCharge, attack: delay, sweep: 8 });
    },
  };
  for (const kind of ['sentry', 'resupply', 'squad', 'mechdrop']) approach[kind] = (event, definition, delay) => podFall(event.x, event.y, delay);

  /** A beacon bites into the ground, says what it is for, and what it summons is heard before it lands. */
  function announce(event: EventPayloads['beacon']) {
    const definition = defOf(event.id), voice = at(event.x, event.y, strikeSettings.beacon.range, 5, 1.3, { occlusion: false });
    if (voice) {
      engine.sample(voice, 'beaconLand', voice.t, { gain: strikeSettings.beacon.land });
      engine.sample(voice, motifOf(event.id), voice.t + strikeSettings.beacon.after, { gain: strikeSettings.beacon.motif, vary: 0 });
    }
    if (!definition) return;
    const delay = event.delay, now = engine.ac.currentTime;
    if (isJet(definition)) {
      const out = jetApproach(definition, event.flight), wait = delay - jetLead(definition);
      const start = now + Math.max(0, wait - out), duration = Math.min(wait, out);
      later(start, () => ship.takeOff(duration * 0.5));
      for (const after of passStarts(definition)) later(start + after, late => {
        if (late < duration) flyby.comeIn(event, definition, duration - late);
      });
      return;
    }
    if (wayOf(definition) === 'canister') later(now + delay - flightTime('canister', delay), () => ship.thump(strikeSettings.ship.release, 1.5));
    if (definition.kind === 'barrage' || definition.kind === 'fire' || definition.kind === 'carpet') {
      const first = engine.ac.currentTime + delay;
      salvo(event, definition, first);
      if (isPacked(definition)) {
        packsOpen(event, definition, first);
        carpetRoll(event, definition, first);
      }
    } else approach[definition.kind]?.(event, definition, delay);
  }

  return {
    on: {
      beacon: announce,
      reinforce(event: EventPayloads['reinforce']) { podFall(event.x, event.y, PLAYER.reinforce.delay); },
    },
  };
}
