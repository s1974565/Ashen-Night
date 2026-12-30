// Free-play (skirmish / endless) helpers for the screens: option lists, seeds and share codes, records.
import { HUD } from '../config/index.ts';
import { RECORDS, SKIRMISH_UI } from '../config/presentation/ui.ts';
import { SKIRMISH_OPTIONS } from '../config/world/worldgen.ts';
import { skirmishArena } from '../sim/worldgen/index.ts';
import { T } from '../text/index.ts';
import { createRecords } from './records.ts';
import type { SkirmishOptions } from '../sim/worldgen/index.ts';

/** Option keys in setup order (each has a SKIRMISH_OPTIONS entry; most start with 'random'). */
export const OPTION_KEYS = ['biome', 'settlement', 'size', 'weather', 'time'] as const;
export type Option = typeof OPTION_KEYS[number];

/** [[value, label], ...] for one option key, in SKIRMISH_OPTIONS order. */
export const optionChoices = (key: Option) => SKIRMISH_OPTIONS[key].map((value) => [
  value,
  value === 'random' ? T.skirmish.random : ((key === 'biome' ? T.biomes : T.skirmish[key]) as Record<string, string>)[value]
]);

/** The same as buttons of the setup screen say it: sizes with the length of a side. */
export const menuChoices = (key: Option) => (key !== 'size' ? optionChoices(key)
  : optionChoices(key).map(([value, label]) => [value, `${label} · ${Math.round(skirmishArena(value)[0] / HUD.unitsPerMetre)}m`]));

/** Label of an option value (falls back to the value itself). */
export const optionLabel = (key: Option, value: string) => optionChoices(key).find(([candidate]) => candidate === value)?.[1] ?? value;

/** A fresh shareable seed (1..seedMax). */
export const randomSeed = () => 1 + Math.floor(Math.random() * SKIRMISH_UI.seedMax);

/** Seed from user text: digits are used as is, any other text is hashed (so words work as seeds too). */
export function parseSeed(text: string) {
  const seedText = String(text).trim();
  if (/^\d+$/.test(seedText)) return (+seedText % SKIRMISH_UI.seedMax) || 1;
  let hsh = 2166136261;
  for (const ch of seedText) hsh = Math.imul(hsh ^ ch.codePointAt(0)!, 16777619);
  return ((hsh >>> 0) % SKIRMISH_UI.seedMax) || 1;
}

/** Share code "seed-xxxxx": one base-36 choice index per option, e.g. "482193-30100"; paste it into the seed field. */
export function shareCode(options: SkirmishOptions, seed: number) {
  const part = OPTION_KEYS.map((key) => Math.max(0, optionChoices(key).findIndex(([value]) => value === options[key])).toString(36)).join('');
  return `${seed}-${part}`;
}

/** Parse a share code back to {seed, options}, or null when the text is not one. */
export function parseShareCode(text: string) {
  const match = /^(\d+)-([0-9a-z]{5})$/i.exec(String(text).trim());
  if (!match) return null;
  const options = {} as Record<Option, string>;
  [...match[2].toLowerCase()].forEach((digit, index) => {
    const list = optionChoices(OPTION_KEYS[index]);
    options[OPTION_KEYS[index]] = (list[parseInt(digit, 36)] || list[0])[0];
  });
  return { seed: parseSeed(match[1]), options };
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
