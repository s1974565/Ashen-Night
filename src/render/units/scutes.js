// The scutes around the higher nests (sim/combat/scutes.js) as instances of one piece: they blacken and light up in their seams as they wear, and fall off outward.
import { ENEMIES, VISUALS } from '../../config/index.js';
import { approach, clamp } from '../../core/math.js';
import { scuteAngle } from '../../sim/combat.js';
import { newPose } from './pose.js';

const S = VISUALS.scutes;

/** batch: of models/swarm.js buildScuteModel; corpses: the wreck pool they fall into; sight (render/sight.js). */
export function createScutes(batch, corpses, heightAt, sight) {
  const drawn = new Map(); // nest id -> [{pose, hp (as drawn last), hot}]

  function stand(e) {
    const { radius, height, scutes: { hp } } = ENEMIES[e.type], n = e.scutes.length, wide = 2 * radius * Math.sin(Math.PI / n) * S.lap, ground = heightAt(e.x, e.y);
    return e.scutes.map((left, i) => {
      const a = scuteAngle(e, i), tall = height * S.tall * (1 + S.uneven * Math.sin(i * 2.4 + e.id));
      const pose = Object.assign(newPose(), { x: e.x + Math.cos(a) * radius * S.out, z: e.y + Math.sin(a) * radius * S.out, y: ground - S.sunk, yaw: -a, pitch: S.lean, sx: wide * S.deep, sy: tall, sz: wide });
      return { pose, hp: left > 0 ? 1 : 0, hot: 0, full: Math.max(...e.scutes, hp) };
    });
  }

  function drop(piece, a) {
    const { pose } = piece, dx = Math.cos(a) * S.thrown, dz = Math.sin(a) * S.thrown;
    corpses.add({ batch, pose, mh: 1, ground: heightAt(pose.x, pose.z), landing: heightAt(pose.x + dx, pose.z + dz), thrown: { dx, dz, share: 0.5 }, ...S.corpse });
  }

  return {
    sync(world, dt) {
      for (const e of world.bigEnemies) {
        if (!e.scutes) continue;
        let pieces = drawn.get(e.id);
        if (!pieces) drawn.set(e.id, (pieces = stand(e)));
        const seen = sight.sees(e.x, heightAt(e.x, e.y), e.y, ENEMIES[e.type].height + VISUALS.viewMargin);
        pieces.forEach((piece, i) => {
          if (!piece.hp) return;
          const left = e.dead ? 0 : clamp(e.scutes[i] / piece.full, 0, 1), { pose } = piece;
          if (left < piece.hp) piece.hot = Math.min(1, piece.hot + (piece.hp - left) * S.heat.per);
          piece.hot -= piece.hot * approach(S.heat.cool, dt);
          piece.hp = left;
          pose.char = (1 - left) * S.char;
          pose.glow = S.glow[0] + (1 - left) * S.glow[1] + piece.hot * S.glow[2];
          pose.flash = piece.hot * S.flash;
          pose.brk = (1 - left) ** 2 * S.loose;
          if (!left) drop(piece, scuteAngle(e, i));
          else if (seen) batch.push(pose);
        });
      }
    },
  };
}
