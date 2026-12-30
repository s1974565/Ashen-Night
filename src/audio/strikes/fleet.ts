// The fleet of the last night (world.fleet), as the ground hears it: the ships that jump in and the horns and drives of them and the ark, the planes that rush over the field, the guns of the two new
// ships, their rail guns across the sky, and the bombardment without end. Near the player each shell is heard by itself (explosions.ts), all the others are the fronts of its waves, a few voices each that move over the field with them.
import type { Loop, VoiceSpec, Voice } from '../types.ts';
import type { EventPayloads, World } from '../../sim/types.ts';
import type { Point } from '../../core/math.ts';
import type { FlightSounds, ScheduledSounds } from '../strikes.ts';
import { arkAt } from '../../core/flight/ark.ts';
import { fleetWays, shipOnWay } from '../../core/flight/fleet.ts';
import { flightTime, planeAt } from '../../core/flight/fleetplanes.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { ARK } from '../../config/fleet/ark.ts';
import { FLEET } from '../../config/fleet/fleet.ts';
import { SHIP } from '../../config/fleet/ship.ts';
import { between } from '../playback.ts';
import { towardShip } from './ship.ts';

const { jumps: JUMPS, time: SAIL } = FLEET.way, { flight: FLIGHT } = SHIP.falls.shell;

export function createFleetSounds({ E: engine, S: sound, at, ship, flyby, incoming, agenda }: FlightSounds & ScheduledSounds) {
  const fleetMix = sound.fleet, bombardment = fleetMix.bombard, { later } = agenda;
  type Vessel = number | 'ark';
  let world: World | null = null, fleet: World['fleet'] = null, ways: ReturnType<typeof fleetWays> = [];
  const drives = new Map<Vessel, Loop | null>(); // loops: of each ship that comes ('ark' or its number) -> its handle
  const moving: { v: Voice; place: (voice: Voice) => void }[] = []; // voices that go somewhere: {v, place(v, now (world.time))}
  let gunsAt: number[] = []; // of each ship: when its guns were last heard
  let deafened = false; // by the first round of the ark; one gets used to the others
  let wave: { bed: Loop | null; whistleAt: number; from: number; until: number } | null = null; // the bombardment under way {bed, whistleAt, from, until}
  const point = {};

  const now = () => engine.ac.currentTime;

  /** Ship i, 0 our own, or the 'ark', at `t` s after the fleet showed. */
  function placeOf(shipId: Vessel) {
    if (!world || !fleet) return null;
    const time = world.time - fleet.t0;
    if (shipId === 'ark') return arkAt(world.arena, time, point);
    if (!shipId) return ship.place();
    return shipOnWay(ways[shipId - 1], shipId - 1, time, fleet.call?.t ?? 0, point);
  }

  /** A voice in the direction of ship i, `far` away. */
  function fromShip(shipId: Vessel, far: number, priority: number, durationSeconds: number, extra?: VoiceSpec) {
    const position = placeOf(shipId);
    if (!position) return null;
    const { x, y, h: height } = towardShip({ E: engine, S: sound }, position, far);
    return at(x, y, 'sky', priority, durationSeconds, { h: height, occlusion: false, ...extra });
  }

  // ---------------------------------------------------------------- they come

  /** A horn over the land, and what comes back of it. */
  function horn([shipId, share, rate, level]: typeof fleetMix.horns.calls[number]) {
    const { gain, far, len: durationSeconds, echo } = fleetMix.horns, voice = fromShip(shipId, lerp(...far, share), 9, durationSeconds / rate + 3, { wet: 1.8, er: 0.6 });
    if (!voice) return;
    engine.sample(voice, 'shipHorn', voice.t, { gain: gain * level, rate, vary: 0 });
    for (const [after, part, lp] of echo) engine.sample(voice, 'shipHorn', voice.t + after, { gain: gain * level * part, rate, lp, vary: 0 });
    engine.duck(fleetMix.horns.duck, durationSeconds / rate * 0.5, 2, 'strikes');
    engine.hush(...fleetMix.horns.hush, 'strikes');
  }

  /** The ark is there: the deepest horn of all, and everything else falls silent for it. */
  function arkHorn() {
    const { gain, len: durationSeconds, layers, hush } = fleetMix.ark.horn, voice = fromShip('ark', fleetMix.ark.near, 9, durationSeconds * 2 + 1, { wet: 1.8, er: 0.8 });
    if (!voice) return;
    for (const [rate, level] of layers) engine.sample(voice, 'shipHorn', voice.t, { gain: gain * level, rate, vary: 0 });
    engine.duck(fleetMix.horns.duck, durationSeconds, 2, 'strikes');
    engine.hush(...hush, 'strikes');
  }

  /** One of them jumps in: as our own does (ship.ts), × `gain` and `rate`: lower the larger it is. */
  function jump(shipId: Vessel, { gain, rate, near }: { gain: number; rate: number; near: number }) {
    const voice = fromShip(shipId, near, 8, 5, { wet: 1.6 });
    if (!voice) return;
    const arrivals: readonly (readonly [string, number, number, number, number?])[] = sound.strikes.ship.arrive;
    for (const [id, after, level, pitch, duration] of arrivals) {
      engine.sample(voice, id, voice.t + after / rate, {
        gain: level * gain, rate: pitch * rate, vary: 0,
        ...(duration && { dur: duration / rate, fadeOut: 0.4 }),
      });
    }
  }

  /** The drive of ship i at `level` of its loudness; 0 lets it die away. */
  function drive(shipId: Vessel, level: number, { rate }: { rate: number }, far: number) {
    const driveSettings = fleetMix.drive, handle = drives.get(shipId);
    if (level <= 0.01) {
      if (handle) { engine.stopLoop(handle, driveSettings.fade); drives.delete(shipId); }
      return;
    }
    const position = placeOf(shipId);
    if (!position) return;
    const { x, y, h: high } = towardShip({ E: engine, S: sound }, position, far);
    if (engine.alive(handle)) Object.assign(handle.v, { x, y, h: high, level });
    else drives.set(shipId, engine.loop(
      'shipDrive',
      { x, y, h: high, range: sound.ranges.sky, prio: 6, level, bus: 'strikes', occlusion: false, wet: 1.3 },
      { rate, fadeIn: driveSettings.fade }
    ));
  }

  /** The two ships are heard as they go ahead after the beacon, loudest where they pass; the ark all the while it creeps on. */
  function sail(time: number, fraction: number) {
    const driveSettings = fleetMix.drive;
    const work = driveSettings.gain * smoothstep(0, driveSettings.peak, fraction) * (1 - smoothstep(driveSettings.peak, 1, fraction));
    ways.forEach((_, shipId) => drive(shipId + 1, work, { rate: driveSettings.rate[shipId] ?? 1 }, lerp(...driveSettings.far, clamp(fraction / driveSettings.peak, 0, 1))));
    drive('ark', fleetMix.ark.drive.gain * smoothstep(0.5, 3, time) * (1 - smoothstep(fleetMix.ark.drive.rest, ARK.way.over, time)), fleetMix.ark.drive, fleetMix.ark.near);
  }

  // ---------------------------------------------------------------- the planes

  /** Planes come over (wingRun, planeRun): the rush of each that is heard by itself, on its own way, and the whistle of a few bombs. */
  function planes(event: EventPayloads['planeRun' | 'wingRun']) {
    const planesMix = fleetMix.planes, heard = event.n > 1 ? planesMix.wing.voices.map((fraction) => Math.round(fraction * (event.n - 1))) : [0], plane = event.n > 1 ? planesMix.wing : planesMix.one;
    const nearest = event.bombs.toSorted((left, right) => Math.hypot(left.x - engine.L.x, left.y - engine.L.y) - Math.hypot(right.x - engine.L.x, right.y - engine.L.y));
    later(now() + Math.max(0, event.lead - planesMix.before), () => {
      for (const shipId of heard) flyby.along(
        plane, (time, _, out) => planeAt(event, shipId, time, out), Math.max(0, event.lead - planesMix.before),
        Math.min(flightTime(event), event.lead + event.dur + planesMix.after)
      );
      for (const bomb of nearest.slice(0, planesMix.whistles)) incoming(bomb.x, bomb.y, bomb.at - Math.max(0, event.lead - planesMix.before), { f0: 1300, f1: 450, bus: 'strikes' });
    });
  }

  // ---------------------------------------------------------------- the guns of the ships

  /** The guns of a ship, rolling: far more shots than anybody could tell apart. */
  function thunder(shipId: number, level = 1, priority = 4) {
    const { gain, far, rate } = fleetMix.guns, voice = fromShip(shipId, far, priority, 3, { wet: 1.5, yields: priority < 9, bus: 'siege' });
    if (voice) engine.sample(voice, 'shipGuns', voice.t, { gain: gain * level, rate: between(rate) });
  }

  /** A shot of a rail gun, heard from the ship to what it hits. */
  function rail({ ship: shipId, x, y, lift = 0 }: EventPayloads['fleetSalvo']) {
    const { gain, far, cross, len: durationSeconds, duck } = fleetMix.rail, voice = fromShip(shipId, far, 7, durationSeconds, { wet: 1.5, er: 0.8, track: false });
    if (!voice) return;
    engine.sample(voice, 'skyRent', voice.t, { gain });
    const to = engine.locate(x, y, sound.ranges.sky, false, lift);
    voice.pan.pan.setValueAtTime(voice.pan.pan.value, voice.t);
    voice.pan.pan.linearRampToValueAtTime(to.pan, voice.t + cross);
    engine.duck(duck, 0.15, 0.6, 'strikes');
  }

  // ---------------------------------------------------------------- the ark

  /** A wave of small ships leaves its hangars: the clamps let go, the drives catch. */
  function launch() {
    const { gain, rate, len: durationSeconds, clamp: thud, clamps, gap } = fleetMix.ark.launch, voice = fromShip('ark', fleetMix.ark.near * 1.6, 5, durationSeconds, { wet: 1.4 });
    if (!voice) return;
    for (let index = 0; index < clamps; index++) engine.sample(voice, 'subThump', voice.t + index * gap, { gain: thud, rate: 0.7 });
    engine.sample(voice, 'gunshipDrive', voice.t + 0.3, { gain, rate, loop: true, dur: durationSeconds - 0.4, fadeIn: 0.5, fadeOut: durationSeconds * 0.6 });
  }

  /** What the ark does to the air, at (x, y): on a bus of its own (`great`), for which everything else has made way. */
  function great(
    x: number, y: number,
    { gain, prio: priority, len: durationSeconds, rate, dur: duration }: { gain: number; prio?: number; len?: number; rate?: number; dur?: number },
    lag = 0
  ) {
    const voice = engine.voice({ bus: 'great', prio: priority, len: durationSeconds, at: now() + lag, pan: engine.side(x, y) * fleetMix.ark.shot.lean });
    if (voice) engine.sample(voice, 'arkBlast', voice.t, { gain, rate, vary: 0.02, gainVary: 0, ...(duration && { dur: duration, fadeOut: duration * 0.8 }) });
  }

  /** Its gun fires at (x, y): a blow far above and the whole sky torn open; what it does where it strikes is heard seconds later (arkBlow). */
  function arkShot({ x, y }: Point) {
    const { shot: { rent, rate, len: durationSeconds }, gun } = fleetMix.ark;
    great(x, y, gun);
    engine.part(gun.least, gun.way);
    const voice = engine.voice({ bus: 'great', prio: 10, len: durationSeconds, at: now(), pan: engine.side(x, y) * fleetMix.ark.shot.lean });
    if (voice) engine.sample(voice, 'skyRent', voice.t, { gain: rent, rate });
  }

  /** It has struck: light, and then, as the cloud rises, with the front that runs over the land, the blow; everything falls silent just ahead of that. The first one takes the hearing. */
  function arkBlow({ x, y }: Point) {
    const { blow } = fleetMix.ark, lag = clamp(Math.hypot(x - engine.L.x, y - engine.L.y) / blow.speed, ...blow.lag);
    great(x, y, blow, lag);
    if (!deafened) engine.deafen(lag);
    deafened = true;
    later(now() + Math.max(0, lag - blow.quiet), () => {
      engine.part(blow.least, blow.way);
      engine.duck(blow.least, blow.way.hold, 2.5, 'strikes');
    });
  }

  // ---------------------------------------------------------------- the great bombardment

  /** One wave of it, from now on: its front rolls over the band from end to end, a row of voices that move with it. */
  function rollOver(scene: World, { x: x0, y: y0, dirX, dirY, length, roll }: EventPayloads['fleetWave']) {
    const { front } = bombardment, t0 = scene.time;
    const heavy = (index: number) => (index % front.heavy === 0 ? front.more : 1);
    for (const side of front.parts) {
      const place = (voice: Pick<Voice, "x" | "y" | "level">) => { // abreast of the player
        const along = clamp((scene.time - t0) / roll, 0, 1) * length, dx = engine.L.x - x0, dy = engine.L.y - y0, across = -dx * dirY + dy * dirX + side * front.apart;
        const off = Math.abs(along - dx * dirX - dy * dirY);
        Object.assign(voice, {
          x: x0 + dirX * along - dirY * across, y: y0 + dirY * along + dirX * across,
          level: bombardment.level * lerp(1, front.least, smoothstep(front.near, front.far, off))
        });
      };
      const spot = { x: 0, y: 0, level: 0 };
      place(spot);
      const voice = at(spot.x, spot.y, front.range, 9, roll + 2, { er: 1, wet: 1.3, occlusion: false, track: true, level: spot.level, bus: 'siege' });
      if (!voice) continue;
      for (let index = 0, time = Math.random() / front.rate; time < roll; index++, time += between([0.6, 1.4]) / front.rate) {
        const gain = front.gain * heavy(index + side) * between([0.75, 1]), pitch = between(front.pitch) / (heavy(index + side) > 1 ? 1.15 : 1);
        engine.sample(voice, 'blastSlam', voice.t + time, { gain, rate: pitch });
        engine.sample(voice, 'blastBody', voice.t + time, { gain: gain * front.body, rate: pitch, hp: front.floor });
      }
      moving.push({ v: voice, place });
    }
  }

  /** The first shell leaves; it is there in `flight` s. */
  function begin(time: number, flight: number) {
    const start = now(), { peak, freq: frequency, sweep, over } = bombardment.rush, voice = engine.voice({ prio: 7, bus: 'strikes', len: flight + over });
    for (const [shipId, after, level] of bombardment.salute) later(start + after, () => thunder(shipId, level * 1.4, 9));
    if (voice) engine.noise(voice, voice.t, over, { color: 'pink', type: 'bandpass', q: 0.6, freq: frequency, peak, attack: flight, sweep });
    engine.hush(...bombardment.hush, 'strikes');
    engine.duck(bombardment.duck, flight, 1.5, 'strikes');
    return { bed: null, from: time + flight - 0.4, until: 0, whistleAt: 0 };
  }

  /** What goes on under its waves. */
  function rumble(time: number, current: NonNullable<typeof wave>) {
    const { bed: groundRoll } = bombardment;
    const level = groundRoll.gain * smoothstep(0, groundRoll.rise, time - current.from) * (1 - smoothstep(0, groundRoll.fall, time - current.until));
    if (time > current.until + groundRoll.fall) { engine.stopLoop(current.bed, 0.5); wave = null; return; }
    if (time < current.from) return;
    if (!engine.alive(current.bed)) current.bed = engine.loop('groundRoll', { prio: 8, bus: 'siege', level: 0 }, { gain: 1 });
    current.bed?.v.spat.gain.setTargetAtTime(level, now(), 0.15);
    if (time < current.whistleAt || time > current.until - 1) return;
    current.whistleAt = time + bombardment.whistle * between([0.7, 1.3]);
    const angle = Math.random() * Math.PI * 2, distance = between([400, 1100]);
    incoming(engine.L.x + Math.cos(angle) * distance, engine.L.y + Math.sin(angle) * distance, 0.9, { ...sound.strikes.whistles.barrage, bus: 'strikes' });
  }

  function forget() {
    for (const handle of [...drives.values(), wave?.bed]) if (handle) engine.stopLoop(handle, fleetMix.drive.fade);
    drives.clear(); moving.length = 0; gunsAt = [];
    wave = fleet = null;
    deafened = false;
  }

  return {
    /** Every frame. */
    follow(scene: World) {
      if (scene !== world || scene.fleet !== fleet) {
        if (fleet) forget();
        world = scene;
        fleet = scene.fleet ?? null;
        if (fleet) ways = fleetWays(scene.arena);
      }
      if (!fleet || scene.time < fleet.t0) return;
      sail(scene.time - fleet.t0, (fleet.call?.t ?? 0) / SAIL);
      let live = 0;
      for (const motion of moving) {
        if (motion.v.dead || !(motion.v.end > now())) continue;
        motion.place(motion.v);
        moving[live++] = motion;
      }
      moving.length = live;
      if (wave) rumble(scene.time, wave);
    },
    clear() { forget(); world = null; },
    on: {
      fleetSeen() {
        if (!fleet) return;
        jump('ark', fleetMix.jump.ark);
        JUMPS.forEach((after, shipId) => later(now() + after, () => jump(shipId + 1, fleetMix.jump.ship)));
        later(now() + fleetMix.ark.horn.after, arkHorn);
        for (const call of fleetMix.horns.calls) later(now() + call[1], () => horn(call));
      },
      wingRun: (event: EventPayloads['wingRun']) => { if (fleet) planes(event); },
      planeRun: (event: EventPayloads['planeRun']) => { if (fleet) planes(event); },
      launch() { if (fleet) launch(); },
      arkShot(event: EventPayloads['arkShot']) { if (fleet) arkShot(event); },
      explosion(event: EventPayloads['explosion']) { if (event.source === 'ark') arkBlow(event); },
      fleetWave(event: EventPayloads['fleetWave']) {
        if (!fleet || !world) return;
        wave ??= begin(world.time, FLIGHT);
        wave.until = world.time + FLIGHT + event.roll;
        later(now() + FLIGHT, () => { if (world) rollOver(world, event); });
      },
      fleetSalvo(event: EventPayloads['fleetSalvo']) {
        if (!fleet) return;
        if (event.kind === 'rail') { rail(event); return; }
        if (now() - (gunsAt[event.ship] ?? -9) < fleetMix.guns.every) return;
        gunsAt[event.ship] = now();
        thunder(event.ship);
      },
    },
  };
}
