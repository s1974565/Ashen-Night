// Every generated sample of the game, by name (pure recipes: no Web Audio, usable in a Worker).
import type { Recipe, Recipes } from './synth.ts';
import type { RandomSource } from './dsp.ts';
import { pinkGen, brownGen } from './dsp.ts';
import { SPACE_SAMPLES } from './space.ts';
import { WEAPON_SAMPLES } from './weapons.ts';
import { CANNON_SAMPLES } from './cannon.ts';
import { MAIN_GUN_SAMPLES } from './mainguns.ts';
import { TURRET_SAMPLES } from './turret.ts';
import { STATION_SAMPLES } from './station.ts';
import { ESCORT_SAMPLES } from './escorts.ts';
import { GATE_SAMPLES } from './gates.ts';
import { BASE_SAMPLES } from './bases.ts';
import { SCREAM_SAMPLES } from './scream.ts';
import { EXPLOSION_SAMPLES } from './explosions.ts';
import { CREATURE_SAMPLES } from './creatures.ts';
import { FLEET_SAMPLES, STRIKE_SAMPLES } from './strikes.ts';
import { THUNDER_SAMPLES } from './thunder.ts';
import { WALL_SAMPLES } from './wall.ts';
import { WORLD_SAMPLES } from './world.ts';
import { SIGNAL_SAMPLES } from './signals.ts';
import { RAILWAY_SAMPLES } from './railway.ts';
import { MECH_SAMPLES } from './mech.ts';
import { DAM_SAMPLES } from './dam.ts';
import { RAID_SAMPLES } from './raid.ts';
import { SQUAD_SAMPLES } from './squad.ts';
import { SIEGE_GUN_SAMPLES } from './siegeguns.ts';
import { GUN_SAMPLES } from './guns.ts';
import { MISSION_SAMPLES } from './mission.ts';
import { AMBIENCE_SAMPLES } from './ambience.ts';
import { MUSIC_SAMPLES } from './music.ts';
import { UI_SAMPLES } from './ui.ts';
import { MOTIF_SAMPLES } from './motifs.ts';
import { WORKS_SAMPLES } from './works.ts';

const noiseRecipe = (gen: (random: RandomSource) => () => number): Recipe => ({ seconds: 2.5, loop: 0.05, peak: 0.9, make([samples], sampleRate, random) {
  const generate = gen(random);
  for (let index = 0; index < samples.length; index++) samples[index] = generate();
} });

/** Every generated sample, by name. */
export const SAMPLES: Recipes = {
  whiteNoise: noiseRecipe((random) => random), pinkNoise: noiseRecipe(pinkGen), brownNoise: noiseRecipe(brownGen),
  ...SPACE_SAMPLES, ...WEAPON_SAMPLES, ...CANNON_SAMPLES, ...MAIN_GUN_SAMPLES, ...TURRET_SAMPLES,
  ...STATION_SAMPLES, ...ESCORT_SAMPLES, ...GATE_SAMPLES, ...BASE_SAMPLES, ...SCREAM_SAMPLES, ...EXPLOSION_SAMPLES, ...CREATURE_SAMPLES,
  ...STRIKE_SAMPLES, ...FLEET_SAMPLES, ...WORLD_SAMPLES, ...RAILWAY_SAMPLES, ...MECH_SAMPLES, ...SQUAD_SAMPLES, ...GUN_SAMPLES, ...RAID_SAMPLES, ...THUNDER_SAMPLES, ...SIEGE_GUN_SAMPLES, ...DAM_SAMPLES, ...WALL_SAMPLES, ...SIGNAL_SAMPLES, ...WORKS_SAMPLES,
  ...MISSION_SAMPLES, ...AMBIENCE_SAMPLES, ...MUSIC_SAMPLES, ...UI_SAMPLES, ...MOTIF_SAMPLES,
};
