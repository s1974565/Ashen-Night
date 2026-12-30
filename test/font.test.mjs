// The fonts that the page carries (src/ui/fonts) hold every character of the texts and of the title.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inline } from '../bundle.mjs';
import { LANGUAGES, T, setLanguage } from '../src/text/index.js';

const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('every character of the texts, the names in the credits and the page is in the font; where one is missing, src/ui/fonts/subset.py makes a new file', () => {
  const held = new Set(read('ui/fonts/glyphs.txt')), files = fs.readdirSync(new URL('../src/text', import.meta.url), { recursive: true }).filter((file) => /\.(js|ink)$/.test(file));
  const missing = [...new Set([...files.map((file) => read(`text/${file}`)), read('config/project.js'), read('ui/page.html')].join(''))].filter((c) => c > '~' && !held.has(c));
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

test('all is written in the fonts of the page: a list that begins with another leaves Korean to whatever the system has', () => {
  const css = read('ui/page.html').replace(/\/\*[^]*?\*\/|@font-face \{.*\}/g, ''), own = /(^|[\s/])("Ashen (Sans|Serif)"|var\(--sans\))[^/]*$|^inherit$/;
  const lists = [...css.matchAll(/[\s;{](?:font|font-family|--sans): ([^;}]+)/g)].map(([, list]) => list);
  assert.ok(lists.length > 20);
  assert.deepEqual(lists.filter((list) => !own.test(list) || /monospace/.test(list)), []);
  for (const file of fs.readdirSync(new URL('../src', import.meta.url), { recursive: true }).filter((name) => name.endsWith('.js'))) {
    assert.doesNotMatch(read(file).replace(/^export const CANVAS_FONT = '"Ashen Sans".*/m, ''), /sans-serif|monospace/, `${file}: CANVAS_FONT`);
  }
});
