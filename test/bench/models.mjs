// Every model against its size in the config (stretch near 1 keeps it undistorted), and its triangles per quality.
import { buildEnemyModel, buildAllyModel } from '../../src/render/models.js';
import { runNow } from '../../src/core/tasks.js';
import { ENEMIES, ALLIES, VISUALS } from '../../src/config/index.js';

const levels = Object.values(VISUALS.quality).map((q) => q.tess);
const triangles = (m) => (m.body.attributes.position.count + (m.glow?.attributes.position.count || 0)) / 3;

function report(type, build, wanted) {
  const { height } = runNow(build(type)), want = wanted(height);
  console.log(type.padEnd(9), 'height', height.toFixed(2), 'wanted', want.toFixed(2), 'stretch', (want / height).toFixed(2),
    'triangles', levels.map((level) => triangles(runNow(build(type, level)))).join(' / '));
}

export default function run() {
  for (const [type, def] of Object.entries(ENEMIES)) {
    const look = VISUALS.enemies[type] || VISUALS.enemies.default;
    report(type, buildEnemyModel, (height) => (look.uniform ? height : def.height / (def.radius * look.scale)));
  }
  for (const type of Object.keys(ALLIES)) report(type, buildAllyModel, (height) => height); // drawn in their own proportions
}
