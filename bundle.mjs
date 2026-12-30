// What the build and the dev pages share: bundling an entry with esbuild and putting the code into an HTML page.
import fs from 'node:fs';
import * as esbuild from 'esbuild';

/** Bundles one entry file; resolves the code as text. */
export async function bundle(entry, options = {}) {
  const { outputFiles: [file] } = await esbuild.build({
    entryPoints: [entry], bundle: true, format: 'iife', target: ['es2020'], write: false, legalComments: 'none', logLevel: 'warning', ...options,
  });
  return file.text;
}

const ofPage = (file, encoding) => fs.readFileSync(new URL(`src/ui/${file}`, import.meta.url), encoding);

/** The page with its fonts (src/ui/fonts) and their licence in it, and the code in place of its BUNDLE mark. */
export const inline = (page, js) => page.replace(/url\((fonts\/\w+\.woff2)\)/g, (_, file) => `url(data:font/woff2;base64,${ofPage(file, 'base64')})`)
  .replace('/*FONT_LICENSE*/', () => ofPage('fonts/OFL.txt', 'utf8').trim())
  .replace('/*BUNDLE*/', () => js.replace(/<\/script/gi, '<\\/script'));
