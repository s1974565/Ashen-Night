// The first night in the settlement (sim/director/evacuation.ts): the buses idle at their stops, let go their brakes and pull away.
import type { Range, Loop, SoundContext } from './types.ts';
import type { EventPayloads, World } from '../sim/types.ts';
import type { Point } from '../core/math.ts';
import { lerp } from '../core/math.ts';

export function createEvacuation({ E: engine, S: sound }: SoundContext) {
  const evacuation = sound.evacuation, engines = new Map<NonNullable<World['evacuation']>['buses'][number], Loop>();
  const far = ({ x, y }: Point) => Math.hypot(x - engine.L.x, y - engine.L.y);
  const once = (at: Point, name: string, gain: number, rate: number, range: Range) => {
    const voice = engine.voice({ x: at.x, y: at.y, range: sound.ranges[range], prio: 4, len: 5, er: 0.9, wet: 1.2 });
    if (voice) engine.sample(voice, name, voice.t, { gain, rate });
  };

  function idle(buses: NonNullable<World['evacuation']>['buses']) {
    const near = buses.filter((bus) => bus.state !== 'gone').sort((otherBus, bus) => far(otherBus) - far(bus)).slice(0, evacuation.most);
    for (const bus of near) {
      let handle = engines.get(bus) ?? null;
      if (!engine.alive(handle)) {
        handle = engine.loop('truckEngine', { x: bus.x, y: bus.y, range: sound.ranges.medium, prio: 2, level: evacuation.engine, er: 0.6 });
        if (!handle) continue;
        engines.set(bus, handle);
      }
      handle.v.x = bus.x; handle.v.y = bus.y;
      handle.src.playbackRate.setTargetAtTime(lerp(...evacuation.revs, Math.min(1, bus.speed / evacuation.full)), engine.ac.currentTime, 0.4);
    }
    for (const [bus, handle] of engines) if (!near.includes(bus)) { engine.stopLoop(handle, 0.8); engines.delete(bus); }
  }

  return {
    on: { busLeaves: (event: EventPayloads['busLeaves']) => once(event, 'hydraulic', evacuation.brakes, 0.8, 'medium') },
    update(world: World) {
      if (world.evacuation) idle(world.evacuation.buses);
    },
    clear() {
      for (const handle of engines.values()) engine.stopLoop(handle, 0.3);
      engines.clear();
    },
  };
}
