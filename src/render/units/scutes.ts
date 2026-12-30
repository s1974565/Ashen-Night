// The scutes around the higher nests (sim/combat/scutes.ts) as instances of one piece: they blacken and light up in their seams as they wear, and fall off outward.
import type { World, Enemy } from '../../sim/types.ts';
import type { HeightAt } from '../types.ts';
import type { Batch } from './batches.ts';
import type { Corpses } from './corpses.ts';
import type { Sight } from '../sight.ts';
import { ENEMIES, VISUALS } from '../../config/index.ts';
import { approach, clamp } from '../../core/math.ts';
import { scuteAngle } from '../../sim/combat.ts';
import { newPose } from './pose.ts';

const scutesLook = VISUALS.scutes;

/** batch: of models/swarm.ts buildScuteModel; corpses: the wreck pool they fall into; sight (render/sight.ts). */
export function createScutes(batch: Batch, corpses: Corpses, heightAt: HeightAt, sight: Sight) {
  type Scute = ReturnType<typeof stand>[number];
  const drawn = new Map<number, Scute[]>(); // nest id -> [{pose, hp (as drawn last), hot}]

  function stand(enemy: Enemy) {
    const { radius, height, scutes } = ENEMIES[enemy.type], { hp } = scutes!, count = enemy.scutes!.length, wide = 2 * radius * Math.sin(Math.PI / count) * scutesLook.lap, ground = heightAt(enemy.x, enemy.y);
    return enemy.scutes!.map((left, index) => {
      const angle = scuteAngle(enemy, index), tall = height * scutesLook.tall * (1 + scutesLook.uneven * Math.sin(index * 2.4 + enemy.id));
      const pose = Object.assign(
        newPose(),
        { x: enemy.x + Math.cos(angle) * radius * scutesLook.out, z: enemy.y + Math.sin(angle) * radius * scutesLook.out, y: ground - scutesLook.sunk, yaw: -angle, pitch: scutesLook.lean, sx: wide * scutesLook.deep, sy: tall, sz: wide }
      );
      return { pose, hp: left > 0 ? 1 : 0, hot: 0, full: Math.max(...enemy.scutes!, hp) };
    });
  }

  function drop(piece: Scute, angle: number) {
    const { pose } = piece, dx = Math.cos(angle) * scutesLook.thrown, dz = Math.sin(angle) * scutesLook.thrown;
    corpses.add({ batch, pose, mh: 1, ground: heightAt(pose.x, pose.z), landing: heightAt(pose.x + dx, pose.z + dz), thrown: { dx, dz, share: 0.5 }, ...scutesLook.corpse });
  }

  return {
    sync(world: World, dt: number) {
      for (const largeEnemy of world.bigEnemies) {
        if (!largeEnemy.scutes) continue;
        let pieces = drawn.get(largeEnemy.id);
        if (!pieces) drawn.set(largeEnemy.id, (pieces = stand(largeEnemy)));
        const seen = sight.sees(largeEnemy.x, heightAt(largeEnemy.x, largeEnemy.y), largeEnemy.y, ENEMIES[largeEnemy.type].height + VISUALS.viewMargin);
        pieces.forEach((piece, index) => {
          if (!piece.hp) return;
          const left = largeEnemy.dead ? 0 : clamp(largeEnemy.scutes![index] / piece.full, 0, 1), { pose } = piece;
          if (left < piece.hp) piece.hot = Math.min(1, piece.hot + (piece.hp - left) * scutesLook.heat.per);
          piece.hot -= piece.hot * approach(scutesLook.heat.cool, dt);
          piece.hp = left;
          pose.char = (1 - left) * scutesLook.char;
          pose.glow = scutesLook.glow[0] + (1 - left) * scutesLook.glow[1] + piece.hot * scutesLook.glow[2];
          pose.flash = piece.hot * scutesLook.flash;
          pose.brk = (1 - left) ** 2 * scutesLook.loose;
          if (!left) drop(piece, scuteAngle(largeEnemy, index));
          else if (seen) batch.push(pose);
        });
      }
    },
  };
}
