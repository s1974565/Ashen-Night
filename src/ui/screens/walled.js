// Setup of a walled battle (the three-line defence or the breakthrough): what it is about, the difficulty and the pass from above, then the
// main gun and loadout.
import { LOADING } from '../../config/loading.js';
import { WALLED_SETUP } from '../../config/ui.js';
import { runSliced } from '../../core/tasks.js';
import { buildMissionMap } from '../../sim/world.js';
import { T } from '../../text/index.js';
import { h } from '../dom.js';
import { randomSeed } from '../skirmish.js';
import { walledBattle } from '../walled.js';
import { panel } from './kit.js';
import { createMapPreview, placeTags } from './mappreview.js';
import { difficultyRow, knownSetup, showLoadoutStep } from './sortie.js';

/** id: 'defence' or 'breach'. The screen resolves {seed, difficulty, weapon, loadout, map (undefined while it was not ready)}, or null (back). */
export const createWalledSetup = (kit, id) => () => new Promise((resolve) => {
  const { title, brief, setups, best: bestOf, nameOf } = walledBattle(id);
  const { show, button } = kit, seed = randomSeed(), setup = knownSetup(setups.last() ?? {}, WALLED_SETUP.difficulty);
  const preview = createMapPreview(WALLED_SETUP.previewPx), tags = h('div'), best = bestOf();
  let map, drawn = false, left = false;

  async function drawMap() {
    if (!map || drawn) return;
    tags.replaceChildren(placeTags(map));
    drawn = await preview.draw(map);
  }

  async function buildMap() {
    try {
      map = await runSliced(buildMissionMap(id, { seed }), { budget: LOADING.idleBudget, cancelled: () => left }) ?? undefined;
      await drawMap();
    } catch (err) {
      console.error(err);
      preview.setError(T.screens.noMap);
    }
  }

  function leave(pick) {
    left = true;
    resolve(pick);
  }

  function drop() {
    setups.save(setup);
    leave({ seed, ...setup, map });
  }

  const loadoutStep = () => showLoadoutStep(kit, setup, { eyebrow: title, tags: map && placeTags(map), onBack: placeStep, onGo: drop });

  function placeStep() {
    show(panel({ width: 860, share: 96 },
      h('h2', {}, title),
      h('div', { class: 'skirmish-grid narrow' },
        h('div', {},
          h('p', { class: 'brief' }, brief),
          difficultyRow(kit, setup),
          best && h('div', { class: 'note small' }, `${T.screens.results.best} ${T.screens.points(best.score.toLocaleString())} · ${nameOf(best)}`)),
        h('div', { class: 'map-col' }, preview.el, tags)),
      h('div', { class: 'row actions' }, button(T.screens.back, () => leave(null)), button(T.screens.pickLoadout, loadoutStep, { primary: true }))));
    drawMap();
  }

  preview.setBusy(true);
  placeStep();
  buildMap();
});
