// The page to run: a built index.html, or a source tree that is built aside, so the tree itself is only read.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PARTS = ['src', 'build.mjs', 'bundle.mjs', 'languages.mjs', 'trial.mjs', 'package.json'];
const TOOLS = path.resolve(import.meta.dirname, '../../../node_modules');

/** file: a page or the folder of a source tree, of which the trial page is built when that is asked for. */
export function readBuild(file, trial = false) {
  if (!fs.statSync(file).isDirectory()) return fs.readFileSync(file, 'utf8');
  const aside = fs.mkdtempSync(path.join(os.tmpdir(), 'ashen-headless-'));
  try {
    for (const part of PARTS) fs.cpSync(path.join(file, part), path.join(aside, part), { recursive: true });
    fs.symlinkSync(TOOLS, path.join(aside, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
    execFileSync(process.execPath, ['build.mjs', ...(trial ? ['--trial'] : [])], { cwd: aside });
    return fs.readFileSync(path.join(aside, trial ? 'dist/trial.html' : 'dist/index.html'), 'utf8');
  } finally {
    fs.rmSync(aside, { recursive: true, force: true });
  }
}
