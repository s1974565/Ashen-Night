// What the build and the dev pages share: bundling an entry with esbuild and putting the code into an HTML page.
import * as esbuild from 'esbuild';

/** Bundles one entry file; resolves the code as text. */
export async function bundle(entry, options = {}) {
  const { outputFiles: [file] } = await esbuild.build({
    entryPoints: [entry], bundle: true, format: 'iife', target: ['es2020'], write: false, legalComments: 'none', logLevel: 'warning', ...options,
  });
  return file.text;
}

/** The page with the code in place of its BUNDLE mark. */
export const inline = (page, js) => page.replace('/*BUNDLE*/', () => js.replace(/<\/script/gi, '<\\/script'));
