// Every word the game shows, a folder per language: ko/ and en/ hold the same tables (names of things, HUD, screens, radio) and the
// story. The rest of the source reads them from T while it draws, so that a switch needs no reload. A new language: its folder,
// and a line in TABLES. build.mjs refuses to build when one lacks a word that another has.
import ko from './ko/index.js';
import en from './en/index.js';

export const TABLES = { ko, en };

/** What each language calls itself: {id: name}. */
export const LANGUAGES = Object.fromEntries(Object.entries(TABLES).map(([id, { self }]) => [id, self]));

/** The words of the language that is on. */
export let T = ko;
export let language = 'ko';

const dressed = []; // [target, read] of every worded()

/** Writes `words` into `target` at the same places: an entry of a table is a word or, for a part of the target, a table of its own. */
function dress(target, words) {
  for (const [key, word] of Object.entries(words)) {
    if (typeof word === 'object') dress(target[key], word);
    else target[key] = word;
  }
}

/** Gives the things in `target` (a constant of config/) their words from the table that read() returns, in whichever language is on. */
export function worded(target, read) {
  dress(target, read());
  dressed.push([target, read]);
  return target;
}

/** Turns a language of LANGUAGES on; what is on the screen already has to be drawn anew by its owner. */
export function setLanguage(id) {
  if (id === language || !TABLES[id]) return;
  language = id;
  T = TABLES[id];
  for (const [target, read] of dressed) dress(target, read());
}

/** The language to begin with: the one that was picked, or the browser's for somebody new. */
export const firstLanguage = (wanted) => wanted.map((tag) => tag.slice(0, 2).toLowerCase()).find((id) => TABLES[id]) ?? 'en';
