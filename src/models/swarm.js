// The swarm (잿떼): feral mining machines, radius ≈ 1. Their bodies are listed in swarm/ by kind; here they get their colours.
import * as THREE from 'three';
import { ENEMIES, VISUALS } from '../config/index.js';
import { collect } from './kit.js';
import { massif } from './massif.js';
import { MITES, bomber, flyer, leaper } from './swarm/fodder.js';
import { beetle, brood, charger, colossus, reaver, spitter } from './swarm/heavies.js';
import { gland, greatnest, mothernest, scute } from './swarm/greatnests.js';
import { HEAPS } from './swarm/heaps.js';
import { furnace, greatfurnace, mine, mortar, nest, thorn } from './swarm/planted.js';

/** Builders by type: one, or a list of bodies that a crowd of them mixes. */
const BUILDERS = { mite: MITES, leaper, beetle, spitter, bomber, charger, flyer, reaver, mortar, thorn, furnace, greatfurnace, heap: HEAPS, mine, brood, nest, greatnest, mothernest, gland, colossus,
  massif };

/** How many different bodies machines of a type come in. */
export const bodiesOf = (type) => [BUILDERS[type]].flat().length;

const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
const tint = (hex, toward, k) => '#' + new THREE.Color(hex).lerp(new THREE.Color(toward), k).getHexString();

/** Body and glow colours derived from a type's config colours: wet, dark chitin over a soft waxy body. */
function enemyPalette(type) {
  const { color: glow, body } = ENEMIES[type];
  const hull = tint(shade(body, VISUALS.material.bodyLift), '#4a3a30', 0.3);
  return {
    hull, plate: tint(shade(hull, 1.25), '#5c4634', 0.35), armor: tint(shade(hull, 1.5), '#6a5644', 0.35),
    joint: tint(shade(hull, 0.62), '#2a201c', 0.3), membrane: tint(hull, '#6a4a30', 0.45),
    glow, eye: tint(glow, '#ffe6b0', 0.2), hot: tint(glow, '#fff0c8', 0.35), seam: tint(shade(glow, 0.75), '#ff3a12', 0.55), core: shade(glow, 0.6),
    gain: VISUALS.material.enemyGlow, // dim seams lean red, like embers
    ...VISUALS.enemies[type].palette,
  };
}

/** {body, glow, height} for a swarm type (geometry in model units); tess is the quality's tessellation level, body one of bodiesOf(type). */
export function* buildEnemyModel(type, tess = 0, body = 0) {
  return yield* collect(enemyPalette(type), tess, [BUILDERS[type]].flat()[body]).build({ weak: ENEMIES[type].weak?.lit ? null : ENEMIES[type].weak, belt: VISUALS.giants[type]?.belt, height: VISUALS.giants[type]?.top });
}

/** Step generator: the piece that a higher nest's scutes are drawn with. */
export function* buildScuteModel(tess = 0) {
  return yield* collect({ ...VISUALS.scutes.palette, gain: VISUALS.material.enemyGlow }, tess, scute).build({ height: 1 });
}
