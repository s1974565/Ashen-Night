// Rows of options, as the setups of the free modes and the past nights have them.
import { DIFFICULTY } from '../../config/index.js';
import { T } from '../../text/index.js';
import { h } from '../dom.js';

export const optionRow = (label, control) => h('div', { class: 'opt-row' }, h('div', { class: 'k' }, label), control);

/** Buttons that set setup.difficulty. */
export const difficultyRow = ({ segmented }, setup) => optionRow(T.screens.difficulty,
  segmented(Object.entries(DIFFICULTY).map(([id, d]) => [id, d.label]), setup.difficulty, (id) => { setup.difficulty = id; }));
