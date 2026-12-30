// Pictures of staged scenes in the real renderer. usage: node test/dev-stage.mjs name=query ... → out/stage/<name>.png
// Scenarios and parameters: test/pages/stage.js. e.g. VIEW=480x270 node test/dev-stage.mjs row='s=lineup&q=low' city='map=metro:rain'
// STUB=props,units,effects leaves those out, for scenes that do not need them or while their code is being changed.
import { shootScenarios } from './lib/stage.mjs';

const BUILDERS = { props: 'buildProps', units: 'buildUnits', effects: 'buildEffects' };
const stubs = (process.env.STUB || '').split(',').filter(Boolean);

const leaveOut = {
  name: 'leave-out',
  setup(build) {
    if (!stubs.length) return;
    build.onResolve({ filter: new RegExp(`/(${stubs.join('|')})(/index)?\\.ts$`) }, ({ path, importer }) => (
      importer.endsWith('renderer3d.ts') ? { path: stubs.find((name) => path.includes(name)), namespace: 'stub' } : undefined));
    build.onLoad({ filter: /.*/, namespace: 'stub' }, ({ path }) => ({
      resolveDir: '.',
      contents: `import { Group } from 'three';
        export function* ${BUILDERS[path]}() { return { group: new Group(), update() {}, sync() {}, handleEvent() {}, dispose() {} }; }`,
    }));
  },
};

await shootScenarios('test/pages/stage.js', process.argv.slice(2), { plugins: [leaveOut] });
