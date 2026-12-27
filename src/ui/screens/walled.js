// Setup of a walled battle (the three-line defence or the breakthrough): what it is about, the difficulty and the pass from above, then the
// preparation.
import { LOADING } from '../../config/loading.js';
import { WALLED_SETUP } from '../../config/ui.js';
import { freeCampaign } from '../../core/campaign.js';
import { runSliced } from '../../core/tasks.js';
import { buildMissionMap } from '../../sim/world.js';
import { T } from '../../text/index.js';
import { h } from '../dom.js';
import { randomSeed } from '../skirmish.js';
import { walledBattle } from '../walled.js';
import { panel } from './kit.js';
import { createMapPreview, placeTags } from './mappreview.js';
import { difficultyRow } from './options.js';

/** id: 'defence' or 'breach'. The screen resolves the campaign to play with and its map (undefined while it was not ready), or null (back). */
export const createWalledSetup = (kit, prep, id) => () => new Promise((resolve) => {
  const { title, brief, setups, best: bestOf, nameOf } = walledBattle(id);
  const { show, button } = kit, seed = randomSeed(), setup = { ...freeCampaign(setups.last() ?? {}, WALLED_SETUP.difficulty), seed };
  const preview = createMapPreview(WALLED_SETUP.previewPx), tags = h('div'), best = bestOf();
  let map, drawn = false, left = false;
  const building = runSliced(buildMissionMap(id, { seed }), { budget: LOADING.idleBudget, cancelled: () => left });

  async function drawMap() {
    if (!map || drawn) return;
    tags.replaceChildren(placeTags(map));
    drawn = await preview.draw(map);
  }

  async function showMap() {
    try {
      map = await building ?? undefined;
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

  async function prepStep() {
    if (await prep(setup, id, [], building, true) === 'back') return placeStep();
    setups.save(setup);
    return leave({ ...setup, map });
  }

  function placeStep() {
    show(panel({ width: 860, share: 96 },
      h('h2', {}, title),
      h('div', { class: 'skirmish-grid narrow' },
        h('div', {},
          h('p', { class: 'brief' }, brief),
          difficultyRow(kit, setup),
          best && h('div', { class: 'note small' }, `${T.screens.results.best} ${T.screens.points(best.score.toLocaleString())} · ${nameOf(best)}`)),
        h('div', { class: 'map-col' }, preview.el, tags)),
      h('div', { class: 'row actions' }, button(T.screens.back, () => leave(null)), button(T.screens.pickLoadout, prepStep, { primary: true }))));
    drawMap();
  }

  preview.setBusy(true);
  placeStep();
  showMap();
});
