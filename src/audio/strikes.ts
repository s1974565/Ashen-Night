import type { EventPayloads, World } from '../sim/types.ts';
import type { SoundContext } from './types.ts';
import { STRIKES } from '../config/index.ts';
import { createArrivals } from './strikes/arrivals.ts';
import { createBeacons } from './strikes/beacons.ts';
import { createFields } from './strikes/fields.ts';
import { createFleetSounds } from './strikes/fleet.ts';
import { createFlyby } from './strikes/flyby.ts';
import { createShipSounds } from './strikes/ship.ts';
import { placedVoices } from './playback.ts';

export { FLEET_SAMPLES } from './strikes/fleetsamples.ts';
export { STRIKE_SAMPLES } from './strikes/samples.ts';

type Incoming = ReturnType<typeof import('./creatures/attacks.ts').createAttacks>['incoming'];
type Blast = ReturnType<typeof import('./explosions.ts').createExplosions>['blast'];
export type FlightSounds = SoundContext & {
  at: ReturnType<typeof placedVoices>;
  ship: ReturnType<typeof createShipSounds>;
  incoming: Incoming;
};
export type StrikeSounds = FlightSounds & { defOf: (id: string) => World['arsenal'][string] };
export type ScheduledSounds = {
  flyby: ReturnType<typeof createFlyby>;
  agenda: Pick<ReturnType<typeof createAgenda>, 'later'>;
};

// Sounds still to come, started one by one when they are due, so that a long barrage holds no voices for later.

function createAgenda(engine: SoundContext['E']) {
  const due: { at: number; play: (late: number) => void }[] = []; // {at: time, play(s too late)}

  return {
    later: (time: number, play: (late: number) => void) => due.push({ at: time, play }),
    /** Every frame: play what is due. */
    tend() {
      const now = engine.ac.currentTime;
      for (let stepIndex = due.length - 1; stepIndex >= 0; stepIndex--) {
        if (due[stepIndex].at > now) continue;
        const [{ at: time, play }] = due.splice(stepIndex, 1);
        play(now - time);
      }
    },
    /** The mission stood still for `secs`: so did everything on its way. */
    postpone(seconds: number) { for (const scheduled of due) scheduled.at += seconds; },
    clear() { due.length = 0; },
  };
}

export function createStrikes({ E: engine, S: sound, blast, incoming }: SoundContext & { blast: Blast; incoming: Incoming }) {
  const strikeSettings = sound.strikes;
  let arsenal: World['arsenal'] = STRIKES; // the player's own, upgrades and all, from the first update on
  const defOf = (id: string) => arsenal[id];
  const at = placedVoices(engine, sound, { er: 0.4, bus: 'strikes' });
  const agenda = createAgenda(engine);
  const context = { E: engine, S: sound, at };
  const ship = createShipSounds(context);
  const flights = { ...context, ship, incoming, defOf };
  const flyby = createFlyby(flights);
  const scheduled = { ...flights, flyby, agenda };
  const arrivals = createArrivals(scheduled), fleet = createFleetSounds(scheduled);
  const beacons = createBeacons(context), fields = createFields(context);

  return {
    update(world: World) {
      ({ arsenal } = world);
      ship.follow(world);
      flyby.follow(world);
      agenda.tend();
      fleet.follow(world);
      beacons.follow(world.beacons);
      fields.follow(world.fields);
    },
    postpone: agenda.postpone,
    /** Drop every field loop and everything still to come (mission end). */
    clear() {
      fields.clear();
      beacons.clear();
      fleet.clear();
      agenda.clear();
    },
    on: {
      ...ship.on,
      ...arrivals.on,
      ...fields.on,
      ...fleet.on,
      jet: flyby.cross,
      throw() {
        const voice = engine.voice({ prio: 4, bus: 'strikes', len: 0.4 });
        if (!voice) return;
        const { arm, air } = strikeSettings.throwing;
        engine.noise(voice, voice.t, 0.16, { freq: 700, type: 'bandpass', q: 1.2, peak: arm, attack: 0.05, sweep: 3 }); // the arm swings round
        engine.noise(voice, voice.t + 0.05, 0.22, { freq: 2400, type: 'bandpass', q: 2.5, peak: air, sweep: 0.4 });
        engine.sample(voice, 'hydraulic', voice.t, { gain: arm, rate: 1.3 });
      },
      strafe(event: EventPayloads['strafe']) { // one round of a gun run, heard as one sees it land
        const voice = at(event.x, event.y, 'large', 3, 0.6, { er: 0.9 });
        if (!voice) return;
        engine.sample(voice, 'blastCrack', voice.t, { gain: strikeSettings.strafeHit, rate: 1.4 });
        engine.sample(voice, 'subThump', voice.t, { gain: strikeSettings.strafeHit * 0.8, rate: 1.5 });
        engine.sample(voice, 'blastBody', voice.t, { gain: strikeSettings.strafeHit * 0.5, rate: 2, dur: 0.4, fadeOut: 0.2 });
      },
      rail(event: EventPayloads['rail']) {
        const voice = at(event.x, event.y, 'sky', 9, 3.2, { lag: true, er: 1.2, wet: 1.4 });
        if (!voice) return;
        const { gain, deeper, layers } = strikeSettings.rail, rate = 1 - (event.n ?? 0) * deeper; // each shot lands heavier than the one before
        for (const [name, level, pitch] of layers) engine.sample(voice, name, voice.t, { gain: gain * level, rate: pitch * rate });
        engine.duck(sound.duck.rail, 0.3, 1, 'strikes');
        if (voice.dist < strikeSettings.railMuffle) engine.muffle(1 - voice.dist / strikeSettings.railMuffle);
      },
      emp(event: EventPayloads['emp']) {
        const voice = at(event.x, event.y, 'large', 6, 2.6, { lag: true, er: 0.8 });
        if (voice) engine.sample(voice, 'empZap', voice.t, { gain: strikeSettings.emp });
      },
      pod(event: EventPayloads['pod']) {
        const voice = blast(event.x, event.y, { radius: event.big ? 140 : 75, big: !!event.big, noDebris: !event.big, bus: 'strikes' });
        if (!voice) return;
        engine.sample(voice, 'podClang', voice.t + 0.04, { gain: strikeSettings.podClang });
        engine.sample(voice, 'hydraulic', voice.t + 0.55, { gain: strikeSettings.podClang * 0.6 });
      },
    },
  };
}
