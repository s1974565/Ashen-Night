// The cockpit around the view: canopy struts and console.
import { h, createDiff } from '../dom.ts';
import { strutColors } from '../../theme/canvas.ts';
import type { World } from '../../sim/types.ts';

// Dark painted metal fading toward the glass, a faint lit bevel on the inner edge, a few graduation ticks. Thin and
// low-contrast so the view stays open.
const COCKPIT_SVG = `<svg viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
<defs><linearGradient id="strut" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${strutColors.top}" stop-opacity="0.92"/>
<stop offset="0.7" stop-color="${strutColors.bevel}" stop-opacity="0.86"/><stop offset="1" stop-color="${strutColors.bottom}" stop-opacity="0.94"/></linearGradient></defs>
<path class="frame" d="M0 0H150L95 46L24 78V600H0Z M1000 0H850L905 46L976 78V600H1000Z M0 600L70 574H420L440 562H560L580 574H930L1000 600Z"/>
<path class="edge" d="M150 0L95 46L24 78V560 M850 0L905 46L976 78V560 M70 574H420L440 562H560L580 574H930"/>
<path class="tick" d="M485 562V557 M500 562V554 M515 562V557 M24 300H30 M976 300H970 M24 200H28 M976 200H972 M24 400H28 M976 400H972"/></svg>`;

export function createFrame() {
  const set = createDiff();
  const el = h('div', { class: 'hud-cockpit', html: COCKPIT_SVG }, h('div', { class: 'glass' }));
  return { el, update(world: World) { set('mech', world.player.mode === 'mech', (value) => el.classList.toggle('hidden', !value)); } };
}
