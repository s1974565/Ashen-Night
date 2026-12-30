// What the prop builder writes and the prop shader reads: pattern ids, the packing of the aMat attribute and the layout of
// the per-object state texture.
/** Pattern ids by name (aMat.y / 1024). Glows come last so `pattern >= GLOW_FIRST` means emissive. */
const PATTERNS = ['plain', 'brick', 'siding', 'corrugated', 'panel', 'shingle', 'tile', 'plank', 'stone', 'metal', 'grate', 'rust',
  'winPlaster', 'winBrick', 'winStone', 'winPanel', 'winOffice', 'curtain', 'litwin', 'shopfront', 'billboard', 'stripes',
  'canvas', 'sandbag', 'rock', 'bark', 'birch', 'foliage', 'leaf', 'needle', 'crop', 'hay', 'chainlink', 'drift', 'glow', 'neon', 'blink', 'traffic', 'pulse'];
export const PAT = Object.fromEntries(PATTERNS.map((pattern, index) => [pattern, index]));
export const SWAY_FIRST = PAT.bark, SWAY_LAST = PAT.hay, GLOW_FIRST = PAT.glow;
/** Patterns whose param is the piece height (window masks, boards). */
export const HEIGHT_PARAM = new Set(['winPlaster', 'winBrick', 'winStone', 'winPanel', 'winOffice', 'curtain', 'litwin', 'shopfront', 'billboard']);
export const SWAY_PATTERNS = new Set(PATTERNS.slice(SWAY_FIRST, SWAY_LAST + 1));
export const GLOW_PATTERNS = new Set(PATTERNS.slice(GLOW_FIRST));
/** Alpha-cutout patterns (double-sided cutout material and cutout shadow depth). */
export const CUT_PATTERNS = new Set(['chainlink', 'leaf', 'needle']);

/** aMat packing: y = pattern * FACE_SPAN + face half width, z = texture layer * PARAM_SPAN + pattern param. */
export const FACE_SPAN = 1024, PARAM_SPAN = 2048;
/** Pattern param of glows: intensity * GLOW_STEPS; of swaying plants: sway * SWAY_STEPS; of billboards: style * BOARD_SPAN + height. */
export const GLOW_STEPS = 64, SWAY_STEPS = 16, BOARD_SPAN = 600;

/** State texture layout: 3 RGBA float texels per object slot. */
export const STATE_W = 1024, TEXELS = 3;
/** Collapse modes stored in texel 1 .y */
export const SETTLED = 0.05; // s a collapse takes that nobody is to see
export const MODE = { none: 0, crumble: 1, topple: 2, appear: 3, burst: 4 };
