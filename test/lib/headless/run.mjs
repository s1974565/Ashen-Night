// One scenario in a process of its own, because the page takes node's globals: node run.mjs <scenario> <built page>. env: KEYS, CROWD.
import fs from 'node:fs';
import { openPage } from './page.mjs';
import { createPlayer, parseInputs } from './player.mjs';
import { SCENARIOS } from './scenarios.mjs';

const [, , name, file] = process.argv, { page: options, run } = SCENARIOS[name];
const problems = new Map(), notes = []; // {what went wrong: how often}
const report = (text) => problems.set(text, (problems.get(text) ?? 0) + 1);

const page = openPage(fs.readFileSync(file, 'utf8'), { ...options, report });
page.start();
try {
  await run(createPlayer(page, process.env.KEYS ? parseInputs(process.env.KEYS) : []), (text) => notes.push(text));
} catch (error) {
  report(error.stack);
}
process.send({ problems: [...problems], warnings: [...page.warnings], notes }, () => process.exit());
