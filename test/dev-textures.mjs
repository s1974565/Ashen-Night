// The texture library on lit tiles. usage: node test/dev-textures.mjs name=query ... → out/textures/<name>.png
// query: q = quality, mode = albedo|lit|normal|orm, names = a,b,… e.g. node test/dev-textures.mjs lit= normal=mode=normal
import { shootScenarios } from './lib/stage.mjs';

await shootScenarios('test/pages/textures.js', process.argv.slice(2), { view: '1280x720' });
