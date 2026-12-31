// Free-play setup: place options with a live map preview, then the main gun and loadout.
import { LOADING } from '../../config/presentation/loading.ts';
import { SKIRMISH_UI } from '../../config/presentation/ui.ts';
import { freeCampaign } from '../../core/campaign/progress.ts';
import { runSliced } from '../../core/tasks.ts';
import { buildMissionMap } from '../../sim/world.ts';
import { T } from '../../text/index.ts';
import { h } from '../dom.ts';
import { OPTION_KEYS, loadLastSetup, menuChoices, parseSeed, parseShareCode, randomSeed, saveLastSetup, shareCode } from '../skirmish.ts';
import { difficultyRow, optionRow, panel } from './kit.ts';
import { createMapPreview, placeTags } from './mappreview.ts';
import type { createPrep } from './prep.ts';
import type { GameMap } from '../../sim/terrain.ts';
import type { Option } from '../skirmish.ts';
import type { SkirmishOptions } from '../../sim/worldgen/index.ts';
import type { Kit } from './kit.ts';

export type FreePlay = ReturnType<typeof firstSetup> & { skirmish: SkirmishOptions; code: string; map: GameMap; biome: string; name?: string };

/** The remembered setup, or a new one: a campaign (freeCampaign) with its `options`. */
function firstSetup() {
  const last = loadLastSetup();
  return { ...freeCampaign(last, SKIRMISH_UI.difficulty), options: { ...(last?.options ?? SKIRMISH_UI.defaults) }, seed: last?.seed ?? randomSeed() };
}

/** skirmish() resolves the campaign to play with and {skirmish: options, seed, code, map, biome, name}, or null (back). */
export const createFreePlay = (kit: Kit, prep: ReturnType<typeof createPrep>) => () => new Promise<FreePlay | null>((resolve) => {
  const { show, button, segmented, copy } = kit, words = T.screens.free;
  const setup = firstSetup(), { options } = setup;
  let map: GameMap | null = null, timer = 0, building = 0;
  const preview = createMapPreview(SKIRMISH_UI.previewPx);
  const title = h('div', { class: 'map-title' }), tags = h('div'), rows = h('div'), codeOut = h('span', { class: 'seed-code' });
  const next = button(T.screens.pickLoadout, prepStep, { primary: true, disabled: true });
  const seedIn = h('input', { class: 'seed-in', value: String(setup.seed), maxlength: 24, spellcheck: 'false', onchange: applySeed,
    onkeydown: (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === 'Enter') applySeed();
    } });

  /** New options or seed: the map and its picture follow in slices; a newer change or leaving the screen stops them. */
  function rebuild() {
    const job = ++building;
    map = null;
    next.disabled = true;
    codeOut.textContent = shareCode(options, setup.seed);
    preview.setBusy(true);
    clearTimeout(timer);
    timer = setTimeout(() => build(() => job !== building || !preview.el.isConnected), SKIRMISH_UI.debounce);
  }

  async function build(cancelled: () => boolean) {
    try {
      const ground = await runSliced(buildMissionMap('skirmish', { skirmish: options, seed: setup.seed }), { budget: LOADING.idleBudget, cancelled });
      if (!ground || !(await preview.draw(ground)) || cancelled()) return;
      map = ground;
      title.textContent = map.name || words.unnamed;
      tags.replaceChildren(placeTags(map, true));
      next.disabled = false;
    } catch (err) {
      console.error(err);
      if (!cancelled()) preview.setError(words.impossible);
    }
  }

  function setSeed(seed: number) {
    setup.seed = seed;
    seedIn.value = String(seed);
    rebuild();
  }

  function applySeed() {
    const shared = parseShareCode(seedIn.value);
    if (shared) {
      Object.assign(options, shared.options);
      renderRows();
    }
    setSeed(shared ? shared.seed : parseSeed(seedIn.value || '1'));
  }

  function renderRows() {
    const pick = (key: Option) => (id: string) => {
      options[key] = id;
      rebuild();
    };
    rows.replaceChildren(...OPTION_KEYS.map((key) => optionRow(words.options[key], segmented(menuChoices(key), options[key], pick(key)))),
      difficultyRow(kit, setup));
  }

  function leave() {
    clearTimeout(timer);
    resolve(null);
  }

  function placeStep() {
    show(panel({ width: 1080, share: 96, cls: 'skirmish' },
      h('h2', {}, T.screens.freePlay),
      h('div', { class: 'skirmish-grid' },
        h('div', {}, rows,
          optionRow(words.seed, h('div', { class: 'seed-box' }, seedIn,
            button(words.reroll, () => setSeed(randomSeed()), { title: words.newSeed }),
            button(words.copyCode, () => copy(codeOut.textContent, words.copied)))),
          h('div', { class: 'muted' }, `${words.code} `, codeOut)),
        h('div', { class: 'map-col' }, title, preview.el, tags)),
      h('div', { class: 'row actions' }, button(T.screens.back, leave), next)));
  }

  async function prepStep() {
    if (!map) return;
    if (await prep(setup, 'skirmish', {}, map, true) === 'back') return placeStep();
    saveLastSetup(setup);
    const { biome, name } = map;
    return resolve({ ...setup, skirmish: { ...options }, code: shareCode(options, setup.seed), map, biome, name });
  }

  renderRows();
  placeStep();
  rebuild();
});
