// How a wall ends, the defence's or the swarm's: when its gates give way (render/props/gates.ts breaks them) what stands at both ends of the opening goes up one after the other, and
// sparks rain down along it; the great leaf of a flood door comes down flat before it. A gate of the swarm's goes in a wave of
// fire that runs along its own stretch of the wall. Where a giant strikes a door the steel glows. Sparks where the player leans on a wall that nobody gets over.
import * as pigment from '../../theme/effects.ts';
import type { Structure } from '../../sim/director.ts';
import type { World } from '../../sim/types.ts';
import type { Point } from '../../core/math.ts';
import type { Toolkit } from './toolkit.ts';
import type { Combat } from './combat.ts';
import type { Ev, Gate } from '../types.ts';
import { FX, PROPS } from '../../config/index.ts';
import { besideGate } from '../../core/world/gate.ts';
import { clamp } from '../../core/math.ts';
import { lagOf } from '../screens.ts';
import { rgb, rand, pick, count } from './util.ts';

type GateFall = Gate | (Structure & { hostile?: never; lit?: never });

const gateLook = FX.gate, gateModel = PROPS.gate, NONE: never[] = [];

/** The falling gates on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createGateEffects(fx: Toolkit, combat: Combat) {
  const { spark, flash, dustRing, smokePuff, transient, lights, ground } = fx;
  const cool = rgb(gateLook.shreds.color, gateLook.shreds.gain), fire = rgb(gateLook.hostile, gateLook.shreds.gain), wave = rgb(gateLook.line.color),
    lean = rgb(gateLook.touch.color), smoke = rgb(pigment.gray280), snow = rgb(pigment.slate682), steel = rgb(pigment.slate564), glow = rgb(gateLook.struck.color), hot = rgb(gateLook.struck.hot);
  const down = new WeakMap<GateFall, number>(); // gate -> s since it broke, less than 0 while it still holds on
  const struck: { x: number; y: number; z: number; t: number; k: number }[] = []; // {x, y, z, t}: where giants' blows still glow
  let met = false; // the first frame is over: from now on a gate that lies open was broken in front of the player

  function shreds(gate: GateFall) {
    const shredsLook = gateLook.shreds, shred = gate.hostile ? fire : cool;
    for (let index = count(shredsLook.count * fx.em); index > 0; index--) {
      const [posX, posZ] = besideGate(gate, rand(-1, 1) * gate.half), groundY = ground(posX, posZ);
      spark(posX, groundY + rand(0.1, 1) * (gate.hostile ? gateModel.pylon.height : gateModel.door.leaf.top), posZ, rand(-1, 1) * shredsLook.speed, rand(-0.2, 1) * shredsLook.speed, rand(-1, 1) * shredsLook.speed, shred, 1,
        pick(shredsLook.life), shredsLook.width, shredsLook.width * 0.3, shredsLook.gravity, 0.6, 0.05, groundY + 0.5);
    }
    lights.pulse(
      gate.x, ground(gate.x, gate.y) + gateModel.light.height, gate.y,
      gate.hostile ? gateLook.hostile : gateLook.shreds.color, gateLook.light, gateLook.reach, gateLook.lightLife
    );
  }

  /** The blast in pylon i, when its turn has come between two frames. */
  function blast(gate: GateFall, index: number, from: number, to: number) {
    const at = (gate.hostile ? gateModel.fall.masts : gateModel.door.fall.leaves)[index], side = index ? 1 : -1;
    if (from <= at && to > at) combat.explosion(
      ...besideGate(gate, side * (gate.half + gateModel.pylon.outside)),
      gate.hostile ? gateLook.blast : gateLook.door.blast, true, 'structure', gateModel.pylon.foot
    );
  }

  /** The great leaf of a door comes down flat on the ground in front of it: the snow is thrown up all along it. */
  function slam(gate: GateFall, from: number, to: number) {
    const { leaf, dur } = gateModel.door.fall, at = leaf + dur, slamLook = gateLook.door.slam;
    if (gate.hostile || from > at || to <= at) return;
    const [posX, posY] = besideGate(gate, 0, -slamLook.out), y0 = ground(posX, posY);
    transient('shock', posX, posY, y0, slamLook.wave, slamLook.life, cool, 0.35);
    dustRing(posX, posY, y0, slamLook.dust, slamLook.ring);
    for (let index = count(slamLook.puffs * fx.em, 6); index > 0; index--) {
      const [px, py] = besideGate(gate, rand(-1, 1) * gate.half, -rand(0.2, 2.4) * slamLook.out), floor = ground(px, py);
      smokePuff(px, floor + rand(4, 30), py, rand(-90, 90), rand(40, 130), rand(-90, 90), snow, 36, rand(110, 200), rand(1.8, 3.4), 24, 0.8, 0, floor, 0.6);
    }
  }

  /** A gate of the swarm's gives way: a flash, and from there sparks, dust and embers run out along its stretch of the wall. */
  function breakGate({ x: posX, y: posY }: Point) {
    const lineLook = gateLook.line, y0 = ground(posX, posY), height = gateModel.pylon.height, along = () => rand(-1, 1) * lineLook.reach;
    flash(posX, y0 + height * 0.5, posY, lineLook.flash, wave, 1.5, 0.35);
    transient('shock', posX, posY, y0, lineLook.wave, lineLook.waveLife, wave, 0.4);
    dustRing(posX, posY, y0, lineLook.dust, lineLook.puffs);
    lights.pulse(posX, y0 + height, posY, lineLook.color, lineLook.light, lineLook.lightReach, 1.2);
    for (let index = count(lineLook.sparks * fx.em, 12); index > 0; index--) {
      const dx = along(), posZ = posY + rand(-20, 20), floor = ground(posX + dx, posZ);
      spark(posX + dx, floor + rand(0.2, 1.3) * height, posZ, rand(-120, 120), rand(20, 260), rand(-160, 160), wave, 2, rand(0.5, 1.3), 1.8, 0.4, 300,
        0.7, 0.05, floor + 0.5, Math.abs(dx) / lineLook.speed);
    }
    for (let index = count(lineLook.embers * fx.em, 12); index > 0; index--) { // they drift over the open wall for seconds
      const dx = along(), posZ = posY + rand(-60, 60), floor = ground(posX + dx, posZ);
      spark(posX + dx, floor + pick(lineLook.height), posZ, rand(-30, 30), pick(lineLook.up), rand(-30, 30), fire, 1.4, pick(lineLook.life), lineLook.width, lineLook.width * 0.3,
        -8, 0.7, 0.05, floor, Math.abs(dx) / lineLook.speed);
    }
    for (let index = count(lineLook.puffs * fx.em, 4); index > 0; index--) {
      const dx = along(), floor = ground(posX + dx, posY);
      smokePuff(posX + dx, floor + rand(10, height), posY, rand(-20, 20), rand(20, 60), rand(-20, 20), smoke, 30, rand(90, 150), rand(1.6, 3),
        20, 0.8, Math.abs(dx) / lineLook.speed, floor, 0.5);
    }
  }

  /** Where the player leans on such a wall it spits at them. */
  function touch({ x: posX, y: posY }: Point) {
    const touchLook = gateLook.touch, posZ = posY - touchLook.back, y0 = ground(posX, posY);
    for (let index = count(touchLook.sparks * fx.em, 3); index > 0; index--) {
      spark(posX + rand(-1, 1) * touchLook.side, y0 + pick(touchLook.height), posZ, rand(-1, 1) * touchLook.speed, rand(-0.2, 0.8) * touchLook.speed, rand(0.1, 0.8) * touchLook.speed, lean, 1.6,
        pick(touchLook.life), touchLook.width, touchLook.width * 0.3, 260, 0.6, 0.04, y0 + 0.5);
    }
    flash(posX + rand(-1, 1) * touchLook.side, y0 + pick(touchLook.height), posZ, touchLook.flash, lean, 0.7, 0.14);
  }

  /** A giant's blow on a door: it rings, the steel glows where it was hit, ice and plates fly off. */
  function strike({ name, x: posX, y: posY, share }: Ev<'gateStruck'>) {
    const struckLook = gateLook.struck, door = fx.world.structures.find((structure) => structure.name === name && structure.half), gain = clamp(share * 4, 0.35, 1);
    if (!door) return;
    const [px, py] = besideGate(door, rand(-0.6, 0.6) * door.half, -struckLook.out), y0 = ground(...besideGate(door, 0, 40)), height = gateModel.door.leaf.top * struckLook.high;
    struck.push({ x: px, y: y0 + height, z: py, t: 0, k: gain });
    if (struck.length > struckLook.most) struck.shift();
    flash(px, y0 + height, py, struckLook.flash * gain, hot, 1.2, 0.2);
    transient('shock', posX, posY, y0, struckLook.wave * gain, 0.7, hot, 0.3);
    for (let index = count(struckLook.sparks * gain * fx.em, 8); index > 0; index--) {
      spark(
        px + rand(-30, 30), y0 + height + rand(-20, 30), py, rand(-1, 1) * struckLook.speed,
        rand(-0.1, 1) * struckLook.speed, rand(-1, 0.6) * struckLook.speed, hot, 2, rand(0.5, 1.3), 1.8, 0.4,
        420, 0.6, 0.05, y0
      );
    }
    for (let index = count(struckLook.chunks * gain * fx.em, 3); index > 0; index--) {
      const [cx, cy] = besideGate(door, rand(-1, 1) * door.half, rand(-30, 60));
      fx.debris.spawn(cx, y0 + rand(20, 120), cy, y0, rand(60, 200), rand(2, 7), steel);
    }
    dustRing(posX, posY, y0, struckLook.dust * gain, struckLook.puffs);
  }
  function drawStruck(dt: number) {
    const struckLook = gateLook.struck;
    for (let index = struck.length - 1; index >= 0; index--) {
      const glowSpot = struck[index];
      if ((glowSpot.t += dt) > struckLook.life) { struck.splice(index, 1); continue; }
      const left = (1 - glowSpot.t / struckLook.life) ** 2 * glowSpot.k;
      fx.streaks.glow(glowSpot.x, glowSpot.y, glowSpot.z, struckLook.size, glow, struckLook.gain * left);
      fx.streaks.glow(glowSpot.x, glowSpot.y, glowSpot.z, struckLook.size * 0.35, hot, struckLook.gain * left * left);
    }
  }

  function drawFall(gate: GateFall, dt: number) {
    const from = down.get(gate) ?? (met ? -lagOf(gate) : gateModel.fall.dur), to = from + dt;
    if (from <= 0 && to > 0) shreds(gate);
    blast(gate, 0, from, to);
    blast(gate, 1, from, to);
    slam(gate, from, to);
    down.set(gate, to);
  }

  return {
    handlers: {
      lineBreak: breakGate,
      gateOpen: breakGate,
      gateStruck: strike,
      barrierTouch: touch,
    },
    draw(world: World, dt: number) {
      for (const structure of world.structures) if (structure.half && structure.hp <= 0) drawFall(structure, dt);
      for (const gate of world.barriers ?? NONE) if (gate.dead) drawFall(gate, dt);
      drawStruck(dt);
      met = true;
    },
  };
}
