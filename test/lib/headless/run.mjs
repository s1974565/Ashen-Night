// One scenario in a process of its own, because the page takes node's globals: node run.mjs <scenario> <built page>. env: KEYS, CROWD, GAME_LANGUAGE.
import fs from 'node:fs';
import { openPage } from './page.mjs';
import { createPlayer, parseInputs } from './player.mjs';
import { SCENARIOS, SETTINGS } from './scenarios.mjs';
import { language } from '../../../src/text/index.ts';
import { createRng } from '../../../src/core/rng.ts';
import { SETTINGS as OPTIONS } from '../../../src/config/presentation/controls.ts';
import { TRIAL } from '../../../trial.mjs';

const [, , name, file] = process.argv, { page: options, run } = SCENARIOS[name];
const problems = new Map(), notes = []; // {what went wrong: how often}
const report = (text) => problems.set(text, (problems.get(text) ?? 0) + 1);

const settings = { language, ...options?.storage?.[SETTINGS] };
if (process.env.REPLAY_SEED) Math.random = createRng(Number(process.env.REPLAY_SEED)).next;
const benchmarkKey = SCENARIOS[name].trial ? `${TRIAL.stored}-benchmark-offered` : OPTIONS.benchmarkKey;
const page = openPage(fs.readFileSync(file, 'utf8'), { ...options, storage: { [benchmarkKey]: true, ...options?.storage, [SETTINGS]: settings }, report });
page.start();
try {
  await run(createPlayer(page, process.env.KEYS ? parseInputs(process.env.KEYS) : []), (text) => notes.push(text));
} catch (error) {
  report(error.stack);
}
process.send({ problems: [...problems], warnings: [...page.warnings], notes }, () => process.exit());
