// Every word the game shows, a folder per language: ko/, en/ and ja/ hold the same tables (names of things, HUD, screens, radio) and the
// story. The rest of the source reads them from T while it draws, so that a switch needs no reload. A new language: its folder,
// and a line in TABLES. build.mjs refuses to build when one lacks a word that another has.
import ko from './ko/index.ts';
import en from './en/index.ts';
import ja from './ja/index.ts';

export const TABLES = { ko, en, ja };
export type Language = keyof typeof TABLES;
const known = (id: string): id is Language => Object.hasOwn(TABLES, id);

/** What each language calls itself: {id: name}. */
export const LANGUAGES = Object.fromEntries(Object.entries(TABLES).map(([id, { self }]) => [id, self]));

/** The words of the language that is on. */
export let T: (typeof TABLES)[Language] = ko;
export let language: Language = 'ko';

const dressed: Array<[object, () => object]> = [];

/** Writes `words` into `target` at the same places: an entry of a table is a word or, for a part of the target, a table of its own. */
function dress(target: object, words: object) {
  const entries: [string, unknown][] = Object.entries(words);
  for (const [key, word] of entries) {
    if (typeof word === 'object' && word) {
      const child: unknown = Reflect.get(target, key);
      if (!child || typeof child !== 'object') throw new Error('Missing translation target ' + key);
      dress(child, word);
    } else Reflect.set(target, key, word);
  }
}

// Merge each translated row before indexing so array callbacks see both geometry and labels.
type Localized<Data, Words> = Data extends readonly (infer Row)[]
  ? Words extends readonly (infer Labels)[] ? Localized<Row, Labels>[] : Data
  : Data extends object ? {
    [Field in keyof Data | keyof Words]: Field extends keyof Data
      ? Field extends keyof Words ? Localized<Data[Field], Words[Field]> : Data[Field]
      : Field extends keyof Words ? Words[Field] : never
  } : Words;

/** Gives the things in `target` (a constant of config/) their words from the table that read() returns, in whichever language is on. */
export function worded<Data extends object, Words extends object>(target: Data, read: () => Words): Localized<Data, Words> {
  dress(target, read());
  dressed.push([target, read]);
  return target as Localized<Data, Words>;
}

/** Turns a language of LANGUAGES on; what is on the screen already has to be drawn anew by its owner. */
export function setLanguage(id: string) {
  if (id === language || !known(id)) return;
  language = id;
  T = TABLES[id];
  for (const [target, read] of dressed) dress(target, read());
}

/** The language to begin with: the one that was picked, or the browser's for somebody new. */
export const firstLanguage = (wanted: readonly string[]) => wanted.map((tag) => tag.slice(0, 2).toLowerCase()).find(known) ?? 'en';
