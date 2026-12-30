// The landing platforms (render/platforms.js), and the machine on one that comes into a fight.
import { PLATFORM, VISUALS } from '../../config/index.js';
import { eachPlatform, engineGlow } from '../platforms.js';
import { newPose, resetPose } from './pose.js';

const V = VISUALS.platform;

export function createPlatforms({ platform, clamps, allies }, seat, heightAt) {
  const pose = newPose();

  function draw(p) {
    resetPose(pose);
    pose.yaw = -p.yaw;
    pose.x = p.x; pose.y = p.y; pose.z = p.z;
    pose.sx = pose.sy = pose.sz = V.scale;
    pose.glow = engineGlow(p.hot);
    pose.atk = p.flaps;
    platform.push(pose);
    pose.glow = 1;
    pose.atk = p.clamps;
    clamps.push(pose);
    if (!p.brings) return;
    const walker = allies.walker[1];
    pose.y += PLATFORM.deck;
    pose.sx = pose.sy = pose.sz = VISUALS.pickups.mechHeight / walker.height;
    pose.atk = 0;
    walker.push(pose);
  }

  return { sync(world) { eachPlatform(world, seat, heightAt, draw); } };
}
