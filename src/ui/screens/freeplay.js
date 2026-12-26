// Free-play setup: place options with a live map preview, then the main gun and loadout.
import { LOADING } from '../../config/loading.js';
import { SKIRMISH_UI } from '../../config/ui.js';
import { runSliced } from '../../core/tasks.js';
import { buildMissionMap } from '../../sim/world.js';
import { h } from '../dom.js';
import { OPTION_KEYS, loadLastSetup, menuChoices, optionChoices, parseSeed, parseShareCode, randomSeed, saveLastSetup, shareCode } from '../skirmish.js';
import { panel } from './kit.js';
import { createMapPreview, placeTags } from './mappreview.js';
import { difficultyRow, knownSetup, optionRow, showLoadoutStep } from './sortie.js';

const OPTION_LABELS = { biome: '지역', settlement: '정착지', size: '크기', weather: '날씨', time: '시간' };

/** The remembered setup, with whatever this version does not know replaced by defaults: {options, difficulty, seed, weapon, loadout}. */
function firstSetup() {
  const last = loadLastSetup() || {};
  const known = (key, v) => optionChoices(key).some(([c]) => c === v);
  return {
    options: Object.fromEntries(OPTION_KEYS.map((key) => [key, known(key, last.options?.[key]) ? last.options[key] : SKIRMISH_UI.defaults[key]])),
    seed: last.seed || randomSeed(),
    ...knownSetup(last, SKIRMISH_UI.difficulty),
  };
}

/** skirmish() resolves {skirmish: options, seed, code, difficulty, weapon, loadout, strikeLevels, map, biome, name}, or null (back). */
export const createFreePlay = (kit) => () => new Promise((resolve) => {
  const { show, button, segmented, copy } = kit;
  const setup = firstSetup(), { options } = setup;
  let map = null, timer = 0, building = 0;
  const preview = createMapPreview(SKIRMISH_UI.previewPx);
  const title = h('div', { class: 'map-title' }), tags = h('div'), rows = h('div'), codeOut = h('span', { class: 'seed-code' });
  const next = button('무기와 폭격 고르기', loadoutStep, { primary: true, disabled: true });
  const seedIn = h('input', { class: 'seed-in', value: String(setup.seed), maxlength: 24, spellcheck: 'false', onchange: applySeed,
    onkeydown: (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') applySeed();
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

  async function build(cancelled) {
    try {
      const ground = await runSliced(buildMissionMap('skirmish', { skirmish: options, seed: setup.seed }), { budget: LOADING.idleBudget, cancelled });
      if (!ground || !(await preview.draw(ground)) || cancelled()) return;
      map = ground;
      title.textContent = map.name || '이름 없는 땅';
      tags.replaceChildren(placeTags(map));
      next.disabled = false;
    } catch (err) {
      console.error(err);
      if (!cancelled()) preview.setError('이 조합으로는 지도를 만들 수 없어요');
    }
  }

  function setSeed(seed) {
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
    const pick = (key) => (id) => {
      options[key] = id;
      rebuild();
    };
    rows.replaceChildren(...OPTION_KEYS.map((key) => optionRow(OPTION_LABELS[key], segmented(menuChoices(key), options[key], pick(key)))),
      difficultyRow(kit, setup));
  }

  function leave() {
    clearTimeout(timer);
    resolve(null);
  }

  function placeStep() {
    show(panel({ width: 1080, share: 96, cls: 'skirmish' },
      h('h2', {}, '자유 전투'),
      h('div', { class: 'skirmish-grid' },
        h('div', {}, rows,
          optionRow('시드', h('div', { class: 'seed-box' }, seedIn,
            button('다시 굴리기', () => setSeed(randomSeed()), { title: '새 시드' }),
            button('코드 복사', () => copy(codeOut.textContent, '시드 코드를 복사했어요'), { title: '시드 코드 복사' }))),
          h('div', { class: 'muted' }, '시드 코드 ', codeOut)),
        h('div', { class: 'map-col' }, title, preview.el, tags)),
      h('div', { class: 'row actions' }, button('뒤로', leave), next)));
  }

  function drop() {
    const { seed, difficulty, weapon, loadout, strikeLevels } = setup;
    saveLastSetup(setup);
    resolve({
      skirmish: { ...options }, seed, code: shareCode(options, seed), difficulty, weapon, loadout, strikeLevels, map, biome: map.biome,
      name: map.name,
    });
  }

  function loadoutStep() {
    showLoadoutStep(kit, setup, { eyebrow: `자유 전투 · ${map.name || ''}`, tags: placeTags(map), onBack: placeStep, onGo: drop });
  }

  renderRows();
  placeStep();
  rebuild();
});
