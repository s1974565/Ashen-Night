// The swarm's bases as instanced props: pylons and cables that glow while the core lives, sink to a glimmer while it rests, and come
// down one after another when it dies.
import { ENEMIES, VISUALS } from '../../config/index.js';
import { approach } from '../../core/math.js';
import { layoutOf, looksOf } from '../bases.js';
import { newPose } from './pose.js';

const B = VISUALS.bases, CORE_TOP = ENEMIES.nest.height * B.cable.core;

/**
 * Draws world.bases. parts: a batch per part of models/base.js; corpses: the wreck pool their pylons fall into;
 * sight (render/sight.js): only bases in view are drawn.
 */
export function createBases(parts, corpses, heightAt, sight) {
  const drawn = new Map(); // base id -> {pieces: poses with their batch and fallAt, bright: × its glow, glow, over}

  function standing(kind, x, z, y, scale, fallAt) {
    return { batch: parts[kind], fallAt, down: false, pose: Object.assign(newPose(), { x, y, z, sx: scale, sy: scale, sz: scale }) };
  }
  const pylonPose = (p) => {
    const s = standing(p.kind, p.x, p.y, heightAt(p.x, p.y), p.height, p.fallAt);
    Object.assign(s.pose, { yaw: p.yaw, roll: p.lean, pitch: p.lean * 0.6 });
    return s;
  };
  /** A cable hangs from the top of one pylon to its nearest neighbour's or to the core. */
  function cablePose(base, pylons, [i, j]) {
    const a = pylons[i], b = j < 0 ? { x: base.x, y: base.y, height: CORE_TOP } : pylons[j];
    const y0 = heightAt(a.x, a.y) + a.height * B.cable.from, y1 = heightAt(b.x, b.y) + b.height * (j < 0 ? 1 : B.cable.to);
    const dx = b.x - a.x, dz = b.y - a.y, flat = Math.hypot(dx, dz);
    const s = standing('cable', a.x, a.y, y0, Math.hypot(flat, y1 - y0), a.fallAt - B.cable.snap);
    Object.assign(s.pose, { yaw: -Math.atan2(dz, dx), pitch: Math.atan2(y1 - y0, flat) });
    return s;
  }
  function raise(base) {
    const { pylons, cables } = layoutOf(base);
    const pieces = [...pylons.map(pylonPose), ...cables.map((c) => cablePose(base, pylons, c))];
    return { pieces, bright: looksOf(base).glow, glow: B.glow[base.state] ?? 1, over: base.state === 'done' ? Infinity : 0 }; // over: s since its core died
  }

  function fall(piece) {
    piece.down = true;
    corpses.add({ batch: piece.batch, pose: piece.pose, mh: piece.batch.height, ground: heightAt(piece.pose.x, piece.pose.z),
      ...B.corpse[piece.batch === parts.cable ? 'cable' : 'pylon'] });
  }

  return {
    sync(bases, dt, time) {
      for (const base of bases ?? []) {
        let s = drawn.get(base.id);
        if (!s) drawn.set(base.id, (s = raise(base)));
        const done = base.state === 'done';
        if (done) s.over += dt;
        s.glow += ((done ? B.glow.quiet : B.glow[base.state] ?? 1) - s.glow) * approach(B.glow.ease, dt);
        const seen = sight.sees(base.x, heightAt(base.x, base.y), base.y, base.r + VISUALS.viewMargin);
        for (let i = 0; i < s.pieces.length; i++) {
          const piece = s.pieces[i];
          if (piece.down || s.over === Infinity) continue;
          piece.pose.glow = s.glow * s.bright * (1 + B.glow.flicker * Math.sin(time * B.glow.rate + i * 1.7));
          if (done && s.over >= piece.fallAt) fall(piece);
          else if (seen) piece.batch.push(piece.pose);
        }
      }
    },
  };
}
