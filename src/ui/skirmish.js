// Free-play (skirmish / endless) helpers for the screens: option lists, seeds and share codes, records.
import { HUD } from '../config/index.js';
import { RECORDS, SKIRMISH_UI } from '../config/ui.js';
import { SKIRMISH_OPTIONS } from '../config/worldgen.js';
import { skirmishArena } from '../sim/worldgen/index.js';
import { T } from '../text/index.js';
import { createRecords } from './records.js';

/** Option keys in setup order (each has a SKIRMISH_OPTIONS entry; most start with 'random'). */
export const OPTION_KEYS = ['biome', 'settlement', 'size', 'weather', 'time'];

/** [[value, label], ...] for one option key, in SKIRMISH_OPTIONS order. */
export const optionChoices = (key) => SKIRMISH_OPTIONS[key].map((value) => [value, value === 'random' ? T.skirmish.random : (key === 'biome' ? T.biomes : T.skirmish[key])[value]]);

/** The same as buttons of the setup screen say it: sizes with the length of a side. */
export const menuChoices = (key) => (key !== 'size' ? optionChoices(key)
  : optionChoices(key).map(([value, label]) => [value, `${label} · ${Math.round(skirmishArena(value)[0] / HUD.unitsPerMetre)}m`]));

/** Label of an option value (falls back to the value itself). */
export const optionLabel = (key, value) => optionChoices(key).find(([v]) => v === value)?.[1] ?? value;

/** A fresh shareable seed (1..seedMax). */
export const randomSeed = () => 1 + Math.floor(Math.random() * SKIRMISH_UI.seedMax);

/** Seed from user text: digits are used as is, any other text is hashed (so words work as seeds too). */
export function parseSeed(text) {
  const t = String(text).trim();
  if (/^\d+$/.test(t)) return (+t % SKIRMISH_UI.seedMax) || 1;
  let hsh = 2166136261;
  for (const ch of t) hsh = Math.imul(hsh ^ ch.codePointAt(0), 16777619);
  return ((hsh >>> 0) % SKIRMISH_UI.seedMax) || 1;
}

/** Share code "seed-xxxxx": one base-36 choice index per option, e.g. "482193-30100"; paste it into the seed field. */
export function shareCode(options, seed) {
  const part = OPTION_KEYS.map((key) => Math.max(0, optionChoices(key).findIndex(([v]) => v === options[key])).toString(36)).join('');
  return `${seed}-${part}`;
}

/** Parse a share code back to {seed, options}, or null when the text is not one. */
export function parseShareCode(text) {
  const m = /^(\d+)-([0-9a-z]{5})$/i.exec(String(text).trim());
  if (!m) return null;
  const options = {};
  [...m[2].toLowerCase()].forEach((c, n) => {
    const list = optionChoices(OPTION_KEYS[n]);
    options[OPTION_KEYS[n]] = (list[parseInt(c, 36)] || list[0])[0];
  });
  return { seed: parseSeed(m[1]), options };
}

const records = createRecords(RECORDS);

/** Last setup {options, difficulty, weapon, loadout, seed} or null. */
export const loadLastSetup = records.lastSetup;
/** Remember the setup for next time. */
export const saveLastSetup = records.saveSetup;

/** Best endless record {score, time, kills, code, name, at} of a biome, or null. */
export const bestFor = records.best;

/** recordEndless(biome, entry) stores a run's record for its biome; returns {best (after this run), previous, isNew}. */
export const recordEndless = records.record;
