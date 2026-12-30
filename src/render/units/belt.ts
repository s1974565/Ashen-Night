// The weak belt of a giant in the unit shader (heights in model units): as wide as its mouth is open, on the hull and on the fires behind it alike.

/** In how many steps a pose's `open` travels beside its stun (aAnim.w of shader.ts). */
export const OPEN_STEPS = 100;
/** How far the mouth of this instance is open, 0..1. */
export const OPEN = `(floor(aAnim.w * 0.125) / ${OPEN_STEPS.toFixed(1)})`;

export const BELT_VARYINGS = 'varying vec2 vBelt;'; // from, to
export const BELT_VERT = `
uniform vec4 uBelt; // from, to with its mouth shut; from, to with it open`;
/** Sets vBelt; opens: does the instance say how far its mouth is open. */
export const beltOf = (opens: boolean) => `vBelt = mix(uBelt.xy, uBelt.zw, ${opens ? OPEN : '0.0'});`;

const HIGH = 'varying float vHigh;';
const COLOR = `
if (vHigh > uBelt.z && vHigh < uBelt.w) diffuseColor.rgb *= mix(uBanked, 1.0, step(vBelt.x, vHigh) * step(vHigh, vBelt.y));`;
/** What glows by itself: the fires of a giant sink to `uBanked` of their light where its shut mouth covers them, and so nothing is bright there that is not weak. */
export const beltGlow = {
  head: `${BELT_VERT}\n${BELT_VARYINGS}\n${HIGH}\n`,
  body: `\nvHigh = position.y; ${beltOf(true)}`,
  fragment: (code: string) => `uniform vec4 uBelt;\nuniform float uBanked;\n${BELT_VARYINGS}\n${HIGH}\n${code.replace('#include <color_fragment>', `#include <color_fragment>${COLOR}`)}`,
};
