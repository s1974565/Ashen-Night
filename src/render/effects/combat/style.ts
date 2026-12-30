// Colours and styles of the combat effects: of a blast by its source, of an enemy's shell and ichor, of strikes and teams by name.

import { ENEMIES, STRIKES, VISUALS, FX } from '../../../config/index.ts';
import { GOLDEN, TAU } from '../../../core/math.ts';
import { rgb, blend, hash, memo } from '../util.ts';

const teamLook = VISUALS.team;
const explosionLook = FX.explosion;

/**
 * Per-source explosion style: count multipliers and colours, resolved once per source. own: colour of the strike it belongs to,
 * which tints what has none set.
 */
export function resolveSource(source: string, own?: string) {
  const sourceLook = explosionLook.sources[source] || {}, tintLook = explosionLook.tint;
  const tinted = (set: string | null | undefined, plain: string, share: number) => set || (own ? blend(plain, own, share) : plain);
  return {
    scale: sourceLook.scale ?? 1, glow: sourceLook.glow ?? 1, fire: sourceLook.fire ?? 1, column: sourceLook.column ?? 1,
    thin: sourceLook.thin ?? 1, linger: sourceLook.linger ?? 1, smoke: sourceLook.smoke ?? 1, dust: sourceLook.dust ?? 1, sparks: sourceLook.sparks ?? 1, debris: sourceLook.debris ?? 1,
    ejecta: sourceLook.ejecta ?? 1, haze: sourceLook.haze ?? 1, crowd: sourceLook.crowd ?? 1, pops: !!sourceLook.pops, fountain: sourceLook.fountain,
    fire3: rgb(sourceLook.fireColor || explosionLook.fireColor, explosionLook.fire.gain),
    spark: rgb(tinted(sourceLook.sparkColor, explosionLook.sparkColor, tintLook.spark), explosionLook.spark.gain),
    ember: rgb(tinted(sourceLook.emberColor, explosionLook.emberColor, tintLook.ember), explosionLook.ember.gain),
    flash: rgb(tinted(sourceLook.flashColor, explosionLook.flashColor, tintLook.flash)),
    light: tinted(null, explosionLook.light.color, tintLook.light),
    hold: own ? 1 : 0,
    soot: rgb(sourceLook.smokeColor || explosionLook.smoke.color),
  };
}

/**
 * Where the bomblets of a round that comes down at sim (x, z) go off (`pops` of its source: { n, reach }), the same whenever it is asked:
 * calls fn(i, x, z) for each.
 */
export function eachPop({ n: count, reach }: { n: number; reach: number }, posX: number, posZ: number, fn: (index: number, pointX: number, posY: number) => void) {
  const turn = hash(posX + posZ * 1.7);
  for (let index = 0; index < count; index++) {
    const angle = (turn + index * GOLDEN) * TAU, radius = reach * Math.sqrt((index + 0.5) / count);
    fn(index, posX + Math.cos(angle) * radius, posZ + Math.sin(angle) * radius);
  }
}

/** Colours of an enemy type: its shell, the glow inside it and its ichor. */
export const enemyColor = memo((type: string) => {
  const enemyDef = ENEMIES[type] || {};
  const killLook = FX.kill;
  return {
    body: rgb(enemyDef.body || killLook.body, killLook.bodyGain),
    glow: rgb(enemyDef.color || killLook.glow, killLook.glowGain),
    ichor: rgb(FX.ichor[type as keyof typeof FX.ichor] || FX.ichor.default)
  };
});

/** Strike colour (STRIKES id), friendly yellow by default. */
export const colorOf = memo((id: string) => rgb(STRIKES[id]?.color || teamLook.friendly));
/** Team colour (VISUALS.team key), a '#rrggbb' hex, or strike colour (STRIKES id) by name. */
export const namedColor = memo((key: string) => (teamLook[key as keyof typeof teamLook] ? rgb(teamLook[key as keyof typeof teamLook]) : String(key).startsWith('#') ? rgb(key) : colorOf(key)));
