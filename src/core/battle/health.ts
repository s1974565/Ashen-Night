// How badly the player is hurt, as one of the stages of HEALTH_STAGES. The warning on the screen and the one in the ear both go by it.
import { HEALTH_STAGES } from '../../config/game.ts';

/**
 * 0: fine (or no battle, or not on the ground), then 1 (damaged) to the last stage (critical). `was`: the stage before, which is only
 * left with a little to spare.
 */
export function healthStage(world: { status: string; player: { mode: string; hp: number; maxHp: number } }, was = 0) {
  const { mode, hp, maxHp } = world.player;
  if (world.status !== 'running' || mode === 'dropping' || !(hp > 0)) return 0;
  const { below, spare } = HEALTH_STAGES, share = hp / maxHp;
  let stage = 0;
  while (stage < below.length && share < below[stage] + (stage < was ? spare : 0)) stage++;
  return stage;
}
