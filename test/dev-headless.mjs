// The whole built game without a browser: its real code against a stand-in page (lib/headless/), played with keys and mouse. It finds
// what throws, what is logged as an error, numbers that are none in what is drawn, and screens that do not go on; it draws nothing.
// usage: node test/dev-headless.mjs [scenario...] (all of lib/headless/scenarios.mjs when none is named; `list` names them)
// env: PAGE= a built index.html or the folder of a source tree (this one); JOBS= scenarios at once; CROWD= machines in `crowd`;
//      GAME_LANGUAGE= ko (this one) or en;
//      KEYS='0.5 Space, 1 KeyW 3, 2 left 1' more inputs (s, key code or mouse button, s held) wherever a scenario plays with its hands
import { fork } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readBuild } from './lib/headless/build.mjs';
import { SCENARIOS } from './lib/headless/scenarios.mjs';

const RUN = path.join(import.meta.dirname, 'lib/headless/run.mjs');
const LIMIT = 180; // s a scenario may take
const MOST = 10, LINES = 12; // problems told of a scenario, and lines of each
const JOBS = +(process.env.JOBS || Math.max(1, os.availableParallelism() - 1));

const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SCENARIOS);
const unknown = names.filter((name) => !SCENARIOS[name]);
if (unknown.length) {
  console.log(`scenarios: ${Object.keys(SCENARIOS).join(' ')}`);
  process.exit(unknown[0] === 'list' ? 0 : 1);
}

function play(name, file) {
  return new Promise((resolve) => {
    const child = fork(RUN, [name, file], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }), started = performance.now();
    let result = { problems: [['the scenario ended without a report', 1]], warnings: [], notes: [] };
    const timer = setTimeout(() => {
      result.problems = [[`not done after ${LIMIT} s`, 1]];
      child.kill('SIGKILL');
    }, LIMIT * 1000);
    child.on('message', (message) => { result = message; });
    child.on('exit', () => {
      clearTimeout(timer);
      resolve({ ...result, seconds: (performance.now() - started) / 1000 });
    });
  });
}

function tell(name, { problems, warnings, notes, seconds }) {
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${name} (${seconds.toFixed(0)} s)${notes.map((n) => `\n       ${n}`).join('')}`);
  for (const text of warnings) console.log(`  warning: ${text}`);
  for (const [text, times] of problems.slice(0, MOST)) console.log(`  ${times} x ${text.split('\n').slice(0, LINES).join('\n    ')}`);
  if (problems.length > MOST) console.log(`  and ${problems.length - MOST} more`);
}

const aside = fs.mkdtempSync(path.join(os.tmpdir(), 'ashen-page-')), file = path.join(aside, 'index.html');
try {
  fs.writeFileSync(file, readBuild(process.env.PAGE || path.dirname(import.meta.dirname)));
  const waiting = [...names];
  await Promise.all(Array.from({ length: JOBS }, async () => {
    for (let name; (name = waiting.shift());) {
      const result = await play(name, file);
      tell(name, result);
      if (result.problems.length) process.exitCode = 1;
    }
  }));
} finally {
  fs.rmSync(aside, { recursive: true, force: true });
}
