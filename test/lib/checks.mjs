// What the scripts that click through the game share: a picture at each step, and checks that go on after a failure.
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
