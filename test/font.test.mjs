// The fonts that the page carries (src/ui/fonts) hold every character of the texts and of the title.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inline } from '../bundle.mjs';
import { LANGUAGES, T, setLanguage } from '../src/text/index.ts';
import { CANVAS_FONT, canvasFonts } from '../src/theme/typography.ts';

const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('every character of the texts, the names in the credits and the page is in the font; where one is missing, src/ui/fonts/subset.py makes a new file', () => {
  const held = new Set(read('ui/fonts/glyphs.txt')), files = fs.readdirSync(new URL('../src/text', import.meta.url), { recursive: true }).filter((file) => /\.(ts|ink)$/.test(file));
  const missing = [...new Set([...files.map((file) => read(`text/${file}`)), read('config/project.ts'), read('ui/page.html')].join(''))].filter((c) => c > '~' && !held.has(c));
  assert.deepEqual(missing, []);
});

test('the letters of the title are in its own font', () => {
  const held = new Set(read('ui/fonts/title.txt')), titles = Object.keys(LANGUAGES).map((id) => { setLanguage(id); return T.title; });
  assert.deepEqual([...titles.join('')].filter((c) => !held.has(c)), []);
});

test('the page brings its fonts along', () => {
  const page = inline(read('ui/page.html'), '');
  assert.equal(page.match(/url\(data:font\/woff2;base64,[A-Za-z0-9+/]{1000}/g).length, 2);
  assert.match(page, /SIL OPEN FONT LICENSE Version 1\.1/, 'and their licence');
  assert.doesNotMatch(page, /url\((?!data:|#)/, 'nothing is loaded from elsewhere');
});

test('the title uses the serif subset and all font size and weight tokens resolve', () => {
  const page = inline(read('ui/page.html'), '');
  const css = page.match(/<style>([^]*?)<\/style>/)[1].replace(/\/\*[^]*?\*\/|@font-face\s*\{[^}]*\}/g, '');
  assert.match(css, /--sans:\s*"Ashen Sans",/);
  assert.match(css, /--title-face:\s*"Ashen Serif",/);
  assert.match(css, /\.main h1\.title\s*\{[^}]*font-family: var\(--title-face\)/);
  assert.equal(css.match(/var\(--title-face\)/g).length, 1, 'only the game title uses the serif subset');
  const defined = new Set([...css.matchAll(/(--f[ws]-[\w-]+):/g)].map(([, name]) => name));
  for (const [, name] of css.matchAll(/var\((--f[ws]-[\w-]+)\)/g)) assert.ok(defined.has(name), name);
});

test('canvas labels use the embedded sans face', () => {
  assert.match(CANVAS_FONT, /^"Ashen Sans",/);
  for (const font of Object.values(canvasFonts)) assert.ok(font.endsWith(CANVAS_FONT), font);
});
