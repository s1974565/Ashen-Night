// The fonts that the page carries (src/ui/fonts) hold every character of the texts and of the title.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TABLES } from '../src/text/index.ts';

const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('the embedded font covers the text, credits and page', () => {
  const held = new Set(read('ui/fonts/glyphs.txt')), files = fs.readdirSync(new URL('../src/text', import.meta.url), { recursive: true }).filter((file) => /\.(ts|ink)$/.test(file));
  const missing = [...new Set([...files.map((file) => read(`text/${file}`)), read('config/project.ts'), read('ui/page.html')].join(''))].filter((c) => c > '~' && !held.has(c));
  assert.deepEqual(missing, []);
});

test('the letters of the title are in its own font', () => {
  const held = new Set(read('ui/fonts/title.txt')), titles = Object.values(TABLES).map((words) => words.title);
  assert.deepEqual([...titles.join('')].filter((c) => !held.has(c)), []);
});
