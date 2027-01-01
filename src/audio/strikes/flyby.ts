// The planes of a pass, heard all along their way (core/flight/sortie.ts): in from the ship, over the battlefield and off again, with their gun run or bombs.
import type { EventPayloads, JetDef, World } from '../../sim/types.ts';
import type { StrikeSounds } from '../strikes.ts';
import { planFlight } from '../../core/flight/sortie.ts';
import { clamp, lerp } from '../../core/math.ts';
import { isJet, jetApproach, jetRun } from '../../sim/salvo.ts';
import { heightAt } from '../../sim/terrain.ts';
import { GUN_RUN } from './samples.ts';

const BURST = GUN_RUN.rounds / GUN_RUN.rate; // s that the sample of a gun run fires for
type FlightPath = (time: number, beside: number, out: typeof here) => import('../../core/curve.ts').Motion;
const here = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, bank: 0, turn: 0 }; // scratch point on a way

export function createFlyby({ E: engine, S: sound, at, ship, incoming, defOf }: StrikeSounds) {
  const strikeSettings = sound.strikes, flyby = strikeSettings.flyby;
  let floor = 0; // height of the ground the listener stands on

  /**
   * What a plane sounds like where the listener stands, step by step from time `from` of its run to `to`: [[time, gain, pan, cut, rate], ...].
   * Where it comes in faster than its own sound, that part is not heard: what it makes later is there first.
   */
  function heard(way: FlightPath, from: number, to: number, start: number, pitch: number) {
    const speedOfSound = sound.space.speed, count = Math.ceil((to - from) / flyby.step);
    let next = Infinity;
    return Array.from({ length: count + 1 }, (_, index) => {
      const atTime = lerp(from, to, index / count), { x, y: up, z: y, dx, dy, dz } = way(atTime, 0, here), height = up - floor;
      const location = engine.locate(x, y, sound.ranges.sky, false, height);
      const rx = x - engine.L.x, ry = y - engine.L.y, distance = Math.hypot(rx, ry, height) || 1, toward = -(dx * rx + dz * ry + dy * height) / distance; // closing speed
      return [
        start + atTime - from + distance / speedOfSound, location.gain, location.pan, location.cut,
        pitch * clamp(1 / (1 - toward / speedOfSound), strikeSettings.dopplerMin, strikeSettings.dopplerMax)
      ];
    }).reverse().filter(([time]) => time < next && (next = time)).reverse();
  }

  /** The engines of a plane on `way` (t, beside, out) from time `from` of it, which is now, to `to`: doppler, propagation delay, pan and air absorption along the way. */
  function along(plane: { gain: number; rate: number }, way: FlightPath, from: number, to: number) {
    const voice = engine.voice({ prio: 6, bus: 'strikes', len: to - from + 2, er: 0.6, wet: 1.2 });
    if (!voice) return;
    const { src: source } = engine.sample(voice, 'jetRoar', voice.t, { loop: true, gain: strikeSettings.jet * plane.gain, rate: plane.rate, dur: to - from + 2 });
    const level = voice.spat.gain, parameter = voice.pan.pan, cutoff = voice.lp.frequency, playbackRate = source.playbackRate;
    let last = 0;
    const steps = heard(way, from, to, voice.t, plane.rate);
    level.setValueAtTime(0, voice.t);
    level.setValueAtTime(0, Math.max(voice.t, steps[0][0] - flyby.fade));
    for (const [time, gain, pan, cut, rate] of steps) {
      level.linearRampToValueAtTime(gain, time);
      parameter.linearRampToValueAtTime(pan, time);
      cutoff.linearRampToValueAtTime(cut, time);
      playbackRate.linearRampToValueAtTime(rate, time);
      last = Math.max(last, time);
    }
    level.linearRampToValueAtTime(0, last + flyby.fade);
  }

  /** The planes of a strike on their pass over `run`, flown at the absolute height `top`, which left the ship `out` s before it. */
  const planes: Record<string, { gain: number; rate: number } | undefined> = strikeSettings.planes;
  function engines(id: string, run: Parameters<typeof planFlight>[0], top: number, out: number, from: number, to: number) {
    const plane = planes[id] ?? strikeSettings.planes.strafe;
    along(plane, planFlight(run, ship.place(), top, out), from, to);
  }

  /** The gun run or the bombs, from where the plane is when they fire. The guns are heard with the rounds that one sees land, for as long as they do: their way through the air is left out. */
  function fire(event: EventPayloads['jet'], definition: JetDef) {
    const vx = (event.x1 - event.x0) / event.dur, vy = (event.y1 - event.y0) / event.dur, { lead } = event, gx = event.x0 + vx * lead, gy = event.y0 + vy * lead;
    if (definition.kind === 'airstrike') { // each bomb whistles down onto the point where it bursts
      for (let index = 0; index < definition.count; index++) {
        incoming(gx + vx * index * definition.interval, gy + vy * index * definition.interval, lead + index * definition.interval, { f0: 1300, f1: 450, bus: 'strikes' });
      }
      return;
    }
    const voice = at(gx, gy, 'sky', 5, 3, { at: engine.ac.currentTime + lead, h: event.top - floor, er: 1, wet: 1.3 });
    if (voice) engine.sample(voice, 'gatling', voice.t, { gain: strikeSettings.gatling, rate: BURST / (definition.count * definition.interval), vary: 0 });
  }

  return {
    along,
    /** Every frame. */
    follow(world: World) {
      floor = heightAt(world.map, engine.L.x, engine.L.y);
    },
    /** Only jet beacons carry the altitude of the incoming planes. */
    comeIn(event: EventPayloads['beacon'], definition: JetDef, wait: number) {
      if (event.top === undefined) return;
      engines(event.id, jetRun(event, definition), event.top, jetApproach(definition, event.flight), -wait, 0);
    },
    /** A pass has begun. */
    cross(event: EventPayloads['jet']) {
      const definition = defOf(event.id);
      if (!definition || !isJet(definition)) return;
      engines(event.id, event, event.top, jetApproach(definition), 0, event.dur + flyby.after);
      fire(event, definition);
    },
  };
}
