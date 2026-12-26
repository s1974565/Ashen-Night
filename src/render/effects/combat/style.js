// Colours and styles of the combat effects: of a blast by its source, of an enemy's shell and ichor, of strikes and teams by name.
import { ENEMIES, STRIKES, VISUALS, FX } from '../../../config/index.js';
import { rgb, blend, memo } from '../util.js';

const T = VISUALS.team;
const X = FX.explosion;

/**
 * Per-source explosion style: count multipliers and colours, resolved once per source. own: colour of the strike it belongs to,
 * which tints what has none set.
 */
export function resolveSource(source, own) {
  const o = X.sources[source] || {}, K = X.tint;
  const tinted = (set, plain, share) => set || (own ? blend(plain, own, share) : plain);
  return {
    scale: o.scale ?? 1, glow: o.glow ?? 1, fire: o.fire ?? 1, column: o.column ?? 1,
    thin: o.thin ?? 1, linger: o.linger ?? 1, smoke: o.smoke ?? 1, dust: o.dust ?? 1, sparks: o.sparks ?? 1, debris: o.debris ?? 1,
    ejecta: o.ejecta ?? 1, haze: o.haze ?? 1,
    fire3: rgb(o.fireColor || X.fireColor, X.fire.gain),
    spark: rgb(tinted(o.sparkColor, X.sparkColor, K.spark), X.spark.gain),
    ember: rgb(tinted(o.emberColor, X.emberColor, K.ember), X.ember.gain),
    flash: rgb(tinted(o.flashColor, X.flashColor, K.flash)),
    light: tinted(null, X.light.color, K.light),
    hold: own ? 1 : 0,
    soot: rgb(o.smokeColor || X.smoke.color),
  };
}

/** Colours of an enemy type: its shell, the glow inside it and its ichor. */
export const enemyColor = memo((type) => {
  const d = ENEMIES[type] || {};
  const K = FX.kill;
  return { body: rgb(d.body || K.body, K.bodyGain), glow: rgb(d.color || K.glow, K.glowGain), ichor: rgb(FX.ichor[type] || FX.ichor.default) };
});

/** Strike colour (STRIKES id), friendly yellow by default. */
export const colorOf = memo((id) => rgb(STRIKES[id]?.color || T.friendly));
/** Team colour (VISUALS.team key), a '#rrggbb' hex, or strike colour (STRIKES id) by name. */
export const namedColor = memo((key) => (T[key] ? rgb(T[key]) : String(key).startsWith('#') ? rgb(key) : colorOf(key)));
