// CPU costs without a browser. usage: node test/dev-bench.mjs [name ...] (all without names; each file of test/bench/ is one)
import fs from 'node:fs';

const all = fs.readdirSync(new URL('bench/', import.meta.url)).map((file) => file.replace('.mjs', ''));
for (const name of process.argv.length > 2 ? process.argv.slice(2) : all) {
  if (!all.includes(name)) throw new Error(`no bench ${name}; there are ${all.join(', ')}`);
  console.log(`--- ${name}`);
  const { default: run } = await import(`./bench/${name}.mjs`);
  await run();
}
