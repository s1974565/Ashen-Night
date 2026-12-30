// Machines that sound for as long as they stand (rows of SOUND.creatures.hums: nests, furnaces): of each kind the nearest few hum.
import type { Loop, SoundContext } from '../types.ts';
import type { Enemy } from '../../sim/types.ts';
export function createHums({ E: engine, S: soundConfig }: SoundContext) {
  const hums: Record<string, typeof soundConfig.creatures.hums[keyof typeof soundConfig.creatures.hums]> = soundConfig.creatures.hums;
  type Hum = { type: keyof typeof hums; h: Loop | null; d: number; on: boolean; due: number };
  const known = new Map<Enemy, Hum>(); // machine -> {type, h: its loop, d: distance, on: one of the nearest this time, due: when a loop may start}
  const near: Hum[] = []; // reused per frame: those within hearing
  const count: Record<string, number> = {}; // reused per frame: how many of a type hum

  /** A full pool that refuses the loop, or takes it back, is not asked again at once. */
  function sound(enemy: Enemy, machine: Hum) {
    if (engine.alive(machine.h) || engine.ac.currentTime < machine.due) return;
    machine.due = engine.ac.currentTime + soundConfig.creatures.humRetry;
    const { sample, level, range, prio: priority, er, fade } = hums[machine.type];
    machine.h = engine.loop(sample, { x: enemy.x, y: enemy.y, range: soundConfig.ranges[range], prio: priority, level, er }, { fadeIn: fade });
  }

  function still(machine: Hum) {
    engine.stopLoop(machine.h, hums[machine.type].fade);
    machine.h = null;
  }

  return {
    /** Once per frame for every machine that stands within hearing, `d` away. */
    hear(enemy: Enemy, distance: number) {
      if (!hums[enemy.type]) return;
      let machine = known.get(enemy);
      if (!machine) known.set(enemy, machine = { type: enemy.type, h: null, d: distance, on: false, due: 0 });
      machine.d = distance;
      near.push(machine);
    },
    /** After all of them: who hums. Whatever died or was left behind falls silent. */
    tend() {
      for (const type in hums) count[type] = 0;
      near.sort((left, right) => left.d - right.d);
      for (const machine of near) machine.on = count[machine.type]++ < hums[machine.type].max;
      near.length = 0;
      for (const [enemy, machine] of known) {
        if (machine.on) sound(enemy, machine);
        else if (machine.h) still(machine);
        machine.on = false;
      }
    },
    clear() {
      for (const machine of known.values()) still(machine);
      known.clear();
    },
  };
}
