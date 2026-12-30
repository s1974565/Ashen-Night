import { pathToFileURL } from 'node:url';

// Use a file URL directly so a Windows drive letter is never resolved twice.
const source = process.env.SRC ? pathToFileURL(process.env.SRC) : new URL('../../src', import.meta.url);
export const loadSource = (files) => Promise.all(files.map((file) => import(source.href + '/' + file)));

// Try other numbers without editing the config: TUNE='{"WEAPONS.gatling.damage":25}' node test/dev-balance.mjs
export function tune(config) {
  for (const [path, value] of Object.entries(JSON.parse(process.env.TUNE || '{}'))) {
    const keys = path.split('.'), last = keys.pop();
    const at = keys.reduce((o, k) => o[k], config);
    if (!(last in at)) throw new Error(`no such setting: ${path}`);
    at[last] = value;
  }
}
