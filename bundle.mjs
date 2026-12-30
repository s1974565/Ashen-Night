// What the build and the dev pages share: bundling an entry with esbuild and putting the code into an HTML page.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import { themeCss } from './src/theme/interface.ts';

// Node and tests read the authored palette directly. Every browser entry gets
// just the constants it imports, including the sRGB inputs expected by three.js.
const themeValues = {
  name: 'theme-values',
  setup(build) {
    build.onLoad({ filter: /[\\/]src[\\/]theme[\\/].+\.ts$/ }, async ({ path: file }) => {
      if (path.basename(file) === 'color.ts') return;
      const palette = await import(pathToFileURL(file).href);
      const contents = Object.entries(palette).map(([name, value]) => {
        if (value === undefined || typeof value === 'function') throw new Error(`Expected theme data in ${file} for ${name}`);
        return `export const ${name} = ${JSON.stringify(value)};`;
      }).join('\n');
      return { contents, loader: 'js' };
    });
  },
};

/** Bundles one entry file; resolves the code as text. */
export async function bundle(entry, options = {}) {
  const { outputFiles: [file] } = await esbuild.build({
    entryPoints: [entry], bundle: true, format: 'iife', target: ['es2020'], write: false, legalComments: 'none', logLevel: 'warning', ...options,
    plugins: [themeValues, ...(options.plugins ?? [])],
  });
  return file.text;
}

// Sample recipes share files with the in-game playback code. In the worker, only the
// imported values are needed. Loading a recipe must never initialise the game or the renderer.
const recipeImports = {
  name: 'recipe-imports',
  setup(build) {
    build.onResolve({ filter: /^([.][.]\/)+(sim|core|config)\/(\w+\/)*\w+\.ts$/ }, ({ path: source, resolveDir }) => ({
      path: path.resolve(resolveDir, source),
      sideEffects: false,
    }));
  },
};

export const bundleSoundWorker = (define) => bundle('src/audio/worker.ts', {
  minify: true, define, plugins: [recipeImports],
});

const ofPage = (file, encoding) => fs.readFileSync(new URL(`src/ui/${file}`, import.meta.url), encoding);

export function gameNotice() {
  const notice = ofPage('page.html', 'utf8').match(/<!--\r?\nAshen Night[\s\S]*?-->/);
  if (!notice) throw new Error('Game licence notice missing from src/ui/page.html');
  return notice[0];
}

/** The page with its fonts (src/ui/fonts) and their licence in it, and the code in place of its BUNDLE mark. */
export const inline = (page, js) => page.replace(/url\((fonts\/\w+\.woff2)\)/g, (_, file) => `url(data:font/woff2;base64,${ofPage(file, 'base64')})`)
  .replace('/*THEME*/', () => themeCss)
  .replace('/*FONT_LICENSE*/', () => ofPage('fonts/OFL.txt', 'utf8').trim())
  .replace('/*BUNDLE*/', () => js.replace(/<\/script/gi, '<\\/script'));
