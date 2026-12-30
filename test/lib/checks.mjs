import assert from 'node:assert/strict';
import fs from 'node:fs';

/** shot(name) saves the page as <dir>/<name>.png; dir is made here. */
export function shots(page, dir) {
  fs.mkdirSync(dir, { recursive: true });
  return (name) => page.screenshot({ path: `${dir}/${name}.png` });
}

/** check(ok, what) prints the outcome and adds what failed to `errors`, for finish() at the end. */
export const checks = (errors) => (ok, what) => {
  console.log(ok ? 'ok  ' : 'FAIL', what);
  if (!ok) errors.push(what);
};

/** Check a scene builder while producing the same scene that the test exercises. */
export function buildWithProgress(steps) {
  let previous = 0, updates = 0;
  for (;;) {
    const { value, done } = steps.next();
    if (done) {
      assert.ok(updates > 1 && previous > 0, 'expected intermediate loading progress');
      return value;
    }
    if (typeof value !== 'number') continue;
    assert.ok(value >= 0 && value <= 1 && value >= previous - 1e-9, `loading progress ${previous} -> ${value}`);
    previous = value;
    updates++;
  }
}
