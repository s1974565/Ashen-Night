// The carriers (sim/carriers.ts): their engines from afar to the ground and away again, the thud as they set their load down or themselves, and the ramps of those with a hold.
import type { Loop, SoundContext } from './types.ts';
import type { Carrier, EventPayloads, World } from '../sim/types.ts';
import type { Point } from '../core/math.ts';
import { carrierAt } from '../core/flight/carrier.ts';
import { clamp } from '../core/math.ts';

type CarrierSound = { h: Loop; deep: Loop | null; d: number | null };
const at = { x: 0, y: 0, z: 0, push: 0 };

export function createCarriers({ E: engine, S: sound }: SoundContext) {
  const carrierSettings = sound.carrier, { rumble } = carrierSettings, loops = new Map<Carrier, CarrierSound>(); // carrier -> {h (loop), deep (the thunder under it), d (how far it was)}

  function hush({ h: handle, deep }: CarrierSound) {
    engine.stopLoop(handle, carrierSettings.fade);
    engine.stopLoop(deep, carrierSettings.fade);
  }

  function follow(craft: Carrier, ship: World['ship'], delta: number) {
    carrierAt(craft, ship, at);
    let loopsForCarrier = loops.get(craft);
    if (!engine.alive(loopsForCarrier?.h)) {
      const handle = engine.loop(
        'dropshipEngine',
        { x: at.x, y: at.z, h: at.y, range: sound.ranges.huge, prio: 5, level: carrierSettings.engine, occlusion: false, er: 0.3 },
        { fadeIn: carrierSettings.fade }
      );
      if (!handle) return;
      const deep = engine.loop(rumble.sample, { x: at.x, y: at.z, h: at.y, range: sound.ranges.huge, prio: 4, level: 0, occlusion: false }, { fadeIn: carrierSettings.fade, lp: rumble.cut });
      deep?.src.playbackRate.setValueAtTime(rumble.rate, engine.ac.currentTime);
      loops.set(craft, (loopsForCarrier = { h: handle, deep, d: null }));
    }
    const { v: voice, src: source } = loopsForCarrier.h, distance = Math.hypot(at.x - engine.L.x, at.z - engine.L.y, at.y), speed = sound.space.speed;
    const away = loopsForCarrier.d === null || delta <= 0 ? 0 : (distance - loopsForCarrier.d) / delta;
    loopsForCarrier.d = distance;
    const share = at.push * (craft.job === 'home' ? (craft.hang! > 0 && !craft.ride ? carrierSettings.waits : 1) : craft.job === 'bring' ? 1 : carrierSettings.fetches);
    voice.x = at.x; voice.y = at.z; voice.h = at.y;
    voice.level = carrierSettings.engine * share;
    if (engine.alive(loopsForCarrier.deep)) Object.assign(loopsForCarrier.deep.v, { x: at.x, y: at.z, h: at.y, level: rumble.level * share });
    source.playbackRate.setTargetAtTime(carrierSettings.rate * clamp(speed / (speed + away), ...carrierSettings.doppler), engine.ac.currentTime, 0.12);
  }

  function play({ x, y }: Point, samples: readonly (readonly [string,number,number,number])[], level: number) {
    const voice = engine.voice({ x, y, range: sound.ranges.large, prio: 5, len: 4, er: 1 });
    if (!voice) return;
    for (const [name, gain, rate, after] of samples) engine.sample(voice, name, voice.t + after, { gain: gain * level, rate });
  }

  return {
    on: {
      carrierDown: (event: EventPayloads['carrierDown']) => play(event, carrierSettings.down, event.job === 'bring' ? 1 : carrierSettings.fetches),
      rampMoves: (event: EventPayloads['rampMoves']) => play(event, carrierSettings.ramp, 1),
    },
    update(world: World, delta: number) {
      for (const craft of world.carriers) follow(craft, world.ship, delta);
      for (const [craft, loopsForCarrier] of loops) if (!world.carriers.includes(craft)) { hush(loopsForCarrier); loops.delete(craft); }
    },
    clear() { for (const loopsForCarrier of loops.values()) hush(loopsForCarrier); loops.clear(); },
  };
}
