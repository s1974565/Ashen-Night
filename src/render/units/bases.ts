// The swarm's bases as instanced props: pylons and cables that glow while the core lives, sink to a glimmer while it rests, and come
// down one after another when it dies.
import type { HeightAt, Base } from '../types.ts';
import type { Batches } from './batches.ts';
import type { Corpses } from './corpses.ts';
import type { Sight } from '../sight.ts';
import { ENEMIES, VISUALS } from '../../config/index.ts';
import { approach } from '../../core/math.ts';
import { type Pylon, layoutOf, looksOf } from '../bases.ts';
import { newPose } from './pose.ts';

const basesLook = VISUALS.bases, CORE_TOP = ENEMIES.nest.height * basesLook.cable.core;

/**
 * Draws world.bases. parts: a batch per part of models/base.ts; corpses: the wreck pool their pylons fall into;
 * sight (render/sight.ts): only bases in view are drawn.
 */
export function createBases(parts: Batches['baseParts'], corpses: Corpses, heightAt: HeightAt, sight: Sight) {
  const drawn = new Map<number, ReturnType<typeof raise>>(); // base id -> {pieces: poses with their batch and fallAt, bright: × its glow, glow, over}

  function standing(kind: string, posX: number, posZ: number, posY: number, scale: number, fallAt: number) {
    return { batch: parts[kind], fallAt, down: false, pose: Object.assign(newPose(), { x: posX, y: posY, z: posZ, sx: scale, sy: scale, sz: scale }) };
  }
  const pylonPose = (pylon: Pylon) => {
    const mast = standing(pylon.kind, pylon.x, pylon.y, heightAt(pylon.x, pylon.y), pylon.height, pylon.fallAt);
    Object.assign(mast.pose, { yaw: pylon.yaw, roll: pylon.lean, pitch: pylon.lean * 0.6 });
    return mast;
  };
  /** A cable hangs from the top of one pylon to its nearest neighbour's or to the core. */
  function cablePose(base: Base, pylons: Pylon[], [index, offset]: readonly number[]) {
    const pylon = pylons[index], second = offset < 0 ? { x: base.x, y: base.y, height: CORE_TOP } : pylons[offset];
    const y0 = heightAt(pylon.x, pylon.y) + pylon.height * basesLook.cable.from, y1 = heightAt(second.x, second.y) + second.height * (offset < 0 ? 1 : basesLook.cable.to);
    const dx = second.x - pylon.x, dz = second.y - pylon.y, flat = Math.hypot(dx, dz);
    const cable = standing('cable', pylon.x, pylon.y, y0, Math.hypot(flat, y1 - y0), pylon.fallAt - basesLook.cable.snap);
    Object.assign(cable.pose, { yaw: -Math.atan2(dz, dx), pitch: Math.atan2(y1 - y0, flat) });
    return cable;
  }
  function raise(base: Base) {
    const { pylons, cables } = layoutOf(base);
    const pieces = [...pylons.map(pylonPose), ...cables.map((color) => cablePose(base, pylons, color))];
    return {
      pieces, bright: looksOf(base).glow, glow: basesLook.glow[base.state as keyof typeof basesLook.glow] ?? 1,
      over: base.state === 'done' ? Infinity : 0
    }; // over: s since its core died
  }

  function fall(piece: ReturnType<typeof standing>) {
    piece.down = true;
    corpses.add({ batch: piece.batch, pose: piece.pose, mh: piece.batch.height, ground: heightAt(piece.pose.x, piece.pose.z),
      ...basesLook.corpse[piece.batch === parts.cable ? 'cable' : 'pylon'] });
  }

  return {
    sync(bases: Base[], dt: number, time: number) {
      for (const base of bases ?? []) {
        let state = drawn.get(base.id);
        if (!state) drawn.set(base.id, (state = raise(base)));
        const done = base.state === 'done';
        if (done) state.over += dt;
        state.glow += ((done ? basesLook.glow.quiet : basesLook.glow[base.state as keyof typeof basesLook.glow] ?? 1) - state.glow) * approach(basesLook.glow.ease, dt);
        const seen = sight.sees(base.x, heightAt(base.x, base.y), base.y, base.r + VISUALS.viewMargin);
        for (let index = 0; index < state.pieces.length; index++) {
          const piece = state.pieces[index];
          if (piece.down || state.over === Infinity) continue;
          piece.pose.glow = state.glow * state.bright * (1 + basesLook.glow.flicker * Math.sin(time * basesLook.glow.rate + index * 1.7));
          if (done && state.over >= piece.fallAt) fall(piece);
          else if (seen) piece.batch.push(piece.pose);
        }
      }
    },
  };
}
