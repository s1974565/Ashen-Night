// The landing platforms (render/platforms.ts), and the machine on one that comes into a fight.
import type { World } from '../../sim/types.ts';
import type { RenderEnv, HeightAt } from '../types.ts';
import type { Batches } from './batches.ts';
import type { PlatformPose } from '../platforms.ts';
import { PLATFORM, VISUALS } from '../../config/index.ts';
import { eachPlatform, engineGlow } from '../platforms.ts';
import { newPose, resetPose } from './pose.ts';

const platformLook = VISUALS.platform;

export function createPlatforms({ platform, clamps, allies }: Batches, seat: RenderEnv['seat'], heightAt: HeightAt) {
  const pose = newPose();

  function draw(pad: PlatformPose) {
    resetPose(pose);
    pose.yaw = -pad.yaw;
    pose.x = pad.x; pose.y = pad.y; pose.z = pad.z;
    pose.sx = pose.sy = pose.sz = platformLook.scale;
    pose.glow = engineGlow(pad.hot);
    pose.atk = pad.flaps;
    platform.push(pose);
    pose.glow = 1;
    pose.atk = pad.clamps;
    clamps.push(pose);
    if (!pad.brings) return;
    const walker = allies.walker[1];
    pose.y += PLATFORM.deck;
    pose.sx = pose.sy = pose.sz = VISUALS.pickups.mechHeight / walker.height;
    pose.atk = 0;
    walker.push(pose);
  }

  return { sync(world: World) { eachPlatform(world, seat, heightAt, draw); } };
}
