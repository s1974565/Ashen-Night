// Every generated sample of the game, by name (pure recipes: no Web Audio, usable in a Worker).
import { pinkGen, brownGen } from './dsp.js';
import { SPACE_SAMPLES } from './space.js';
import { WEAPON_SAMPLES } from './weapons.js';
import { CANNON_SAMPLES } from './cannon.js';
import { MAIN_GUN_SAMPLES } from './mainguns.js';
import { TURRET_SAMPLES } from './turret.js';
import { STATION_SAMPLES } from './station.js';
import { ESCORT_SAMPLES } from './escorts.js';
import { GATE_SAMPLES } from './gates.js';
import { BASE_SAMPLES } from './bases.js';
import { EXPLOSION_SAMPLES } from './explosions.js';
import { CREATURE_SAMPLES } from './creatures.js';
import { STRIKE_SAMPLES } from './strikes.js';
import { WORLD_SAMPLES } from './world.js';
import { MECH_SAMPLES } from './mech.js';
import { SQUAD_SAMPLES } from './squad.js';
import { GUN_SAMPLES } from './guns.js';
import { MISSION_SAMPLES } from './mission.js';
import { AMBIENCE_SAMPLES } from './ambience.js';
import { MUSIC_SAMPLES } from './music.js';
import { UI_SAMPLES } from './ui.js';
import { MOTIF_SAMPLES } from './motifs.js';

const noiseRecipe = (gen) => ({ seconds: 2.5, loop: 0.05, peak: 0.9, make([d], sr, rnd) {
  const g = gen(rnd);
  for (let i = 0; i < d.length; i++) d[i] = g();
} });

/** Every generated sample, by name. */
export const SAMPLES = {
  whiteNoise: noiseRecipe((rnd) => rnd), pinkNoise: noiseRecipe(pinkGen), brownNoise: noiseRecipe(brownGen),
  ...SPACE_SAMPLES, ...WEAPON_SAMPLES, ...CANNON_SAMPLES, ...MAIN_GUN_SAMPLES, ...TURRET_SAMPLES,
  ...STATION_SAMPLES, ...ESCORT_SAMPLES, ...GATE_SAMPLES, ...BASE_SAMPLES, ...EXPLOSION_SAMPLES, ...CREATURE_SAMPLES,
  ...STRIKE_SAMPLES, ...WORLD_SAMPLES, ...MECH_SAMPLES, ...SQUAD_SAMPLES, ...GUN_SAMPLES,
  ...MISSION_SAMPLES, ...AMBIENCE_SAMPLES, ...MUSIC_SAMPLES, ...UI_SAMPLES, ...MOTIF_SAMPLES,
};
