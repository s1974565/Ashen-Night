// What all languages have to share, checked by the build: the same words in their tables, and stories built alike, since a save holds
// places in the story and has to be good in every language.

/** [path, what stands there] of every entry of a table; `kind` says what of a word counts. */
function* entries(value, kind, path = '') {
  if (value === null || typeof value !== 'object') yield [path, kind(value)];
  else {
    if (Array.isArray(value)) yield [path, `list of ${value.length}`];
    for (const key in value) yield* entries(value[key], kind, `${path}.${key}`);
  }
}

export const tableShape = (table) => new Map(entries(table, (word) => (typeof word === 'function' ? `function of ${word.length}` : typeof word)));

/** In compiled ink a string that begins with ^ is words (or a tag, or a value). */
export const storyShape = (story) => new Map(entries(story, (part) => (typeof part === 'string' && part[0] === '^' ? 'words' : part)));

/** Throws with the first differences between the things of {language: thing}, seen as shapeOf(thing). */
export function sameInAll(things, shapeOf, what) {
  const [[first, shape], ...others] = Object.entries(things).map(([id, thing]) => [id, shapeOf(thing)]);
  for (const [id, other] of others) {
    const paths = [...new Set([...shape.keys(), ...other.keys()])].filter((path) => shape.get(path) !== other.get(path));
    if (!paths.length) continue;
    const lines = paths.slice(0, 20).map((path) => `${path}: ${first} ${shape.get(path) ?? 'has none'}, ${id} ${other.get(path) ?? 'has none'}`);
    throw new Error(`${what}: ${first} and ${id} differ in ${paths.length} places\n${lines.join('\n')}`);
  }
}
