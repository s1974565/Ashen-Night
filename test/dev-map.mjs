// Generated maps from above. usage: node test/dev-map.mjs [place[&seed=N][&full=1][&fails=1] ...] → out/map/<place>.png
// place: a night 1..7, defence, breach or biome[:weather[:time[:size[:settlement]]]]; without any, every night and biome. Marks: test/pages/map.js
import { shootScenarios } from './lib/stage.mjs';
import { BIOMES } from '../src/config/world/catalog.ts';

const places = process.argv.length > 2 ? process.argv.slice(2) : [1, 2, 3, 4, 5, 6, 7, 'defence', 'breach', ...BIOMES].map(String);
await shootScenarios('test/pages/map.js', places.map((place) => `${place.replace(/[^\w-]+/g, '-')}=place=${place}`), { view: '1300x1390' });
