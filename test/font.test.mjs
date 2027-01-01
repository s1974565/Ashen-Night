// The fonts that the page carries (src/ui/fonts) hold every character of the texts and of the title.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TABLES } from '../src/text/index.ts';

const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const fonts = (...lists) => new Set(lists.map((list) => read(`ui/fonts/${list}.txt`)).join(''));
const textsOf = (ids) => ids.flatMap((id) => fs.readdirSync(new URL(`../src/text/${id}`, import.meta.url)).map((file) => read(`text/${id}/${file}`))).join('');
const missing = (words, held) => [...new Set(words)].filter((c) => c > '~' && !held.has(c));

test('the embedded fonts cover the text, credits and page', () => {
  const rest = Object.keys(TABLES).filter((id) => id !== 'ja');
  assert.deepEqual(missing([textsOf(rest), read('config/project.ts'), read('ui/page.html')].join(''), fonts('glyphs')), []);
  assert.deepEqual(missing(textsOf(['ja']) + read('app/recorder.ts'), fonts('glyphs', 'glyphsja')), []);
});

test('kana and kanji come from the Japanese font alone, whose shapes differ from the Korean ones', () => {
  assert.deepEqual([...read('ui/fonts/glyphs.txt')].filter((c) => /[\u3041-\u30ff\u4e00-\u9fff]/.test(c)), []);
});

test('the letters of the title are in its own fonts', () => {
  const held = fonts('title', 'titleja'), titles = Object.values(TABLES).map((words) => words.title);
  assert.deepEqual([...titles.join('')].filter((c) => !held.has(c)), []);
});
