// Preparation before a night: the main gun and strikes to take along, a look at the ground, and what parts buy.
import { ABILITIES, LOADOUT_SLOTS, MISSIONS, STRIKES, STRIKE_LEVELS, UPGRADES, WEAPONS } from '../../config/index.js';
import { SKIRMISH_UI } from '../../config/ui.js';
import { LOADOUT_STRIKES, unlockAbility, unlockStrike, unlockWeapon } from '../../core/campaign.js';
import { h } from '../dom.js';
import { abilityCards } from './abilities.js';
import { armorGuide } from './armor.js';
import { card, pill, remark } from './cards.js';
import { headline, panel } from './kit.js';
import { createMapPreview, placeTags } from './mappreview.js';
import { growthCards, strikeCard, strikePicker } from './strikes.js';
import { weaponPicker } from './weapons.js';

const NO_MAP = '지도를 그리지 못했어요';

/** prep(campaign, missionId, modLines, map or a promise of it) edits the campaign's purchases and loadout; resolves 'go' | 'controls'. */
export const createPrep = ({ click, menu, button }) => (campaign, missionId, modLines, map = null) => menu((done) => {
  const mission = MISSIONS[missionId];
  const shop = h('div');
  const preview = map && createMapPreview(SKIRMISH_UI.prepPreviewPx);
  const place = h('div', { class: 'sec' }, `전장 · ${mission.title}`), tags = h('div');
  const held = h('span'), parts = () => h('span', {}, '부품 ', h('span', { class: 'salvage' }, campaign.salvage));
  const go = button('출격', () => done('go'), { primary: true });

  async function showMap() {
    preview.setBusy(true);
    const ground = await map;
    place.textContent = `전장 · ${ground.name || mission.title}`;
    tags.replaceChildren(placeTags(ground));
    await preview.draw(ground);
  }

  const shopButtons = () => [...shop.querySelectorAll('.btn')];

  function buyButton(cost, onBuy) {
    const buy = () => {
      const at = shopButtons().indexOf(el);
      campaign.salvage -= cost;
      onBuy();
      render();
      // the shop was drawn anew: the focus goes to the same row, or the next one that can be bought where that is gone or too dear
      (shopButtons().slice(at).find((b) => !b.disabled) ?? go).focus({ preventScroll: true });
    };
    const short = cost - campaign.salvage;
    const el = button([`부품 ${cost}`, short > 0 && h('small', {}, `${short} 부족`)], buy, { disabled: short > 0 });
    return el;
  }

  /** How the card of something for sale ends, and that it is out of reach. */
  const forSale = (cost, onBuy) => ({ cls: campaign.salvage < cost ? 'locked' : '', end: buyButton(cost, onBuy) });
  const buyWeapon = (id) => forSale(WEAPONS[id].cost, () => unlockWeapon(campaign, id));
  const buyAbility = (id) => forSale(ABILITIES[id].cost, () => unlockAbility(campaign, id));
  const newStrike = (id) => strikeCard(id, forSale(STRIKES[id].cost, () => unlockStrike(campaign, id)));

  /** How the card of something with levels ends: the next one for sale, or that this was the last. */
  function nextLevel(levels, id, costs) {
    const level = levels[id] || 0;
    return level < costs.length ? forSale(costs[level], () => { levels[id] = level + 1; }) : { end: remark('최대') };
  }

  function upgradeCard([id, { name, desc, costs }]) {
    const level = campaign.upgrades[id] || 0;
    return card({ name, tags: [pill(`${level}/${costs.length}`)], desc, ...nextLevel(campaign.upgrades, id, costs) });
  }

  const section = (title, cards) => [h('div', { class: 'sec' }, title), h('div', { class: 'card-grid' }, cards)];

  function render() {
    const owned = LOADOUT_STRIKES.filter((id) => campaign.unlocked.includes(id));
    const buyable = LOADOUT_STRIKES.filter((id) => STRIKES[id].cost && !owned.includes(id));
    const pick = (key) => (next) => {
      campaign[key] = next;
      render();
    };
    shop.replaceChildren(
      h('div', { class: `prep-grid ${preview ? 'mapped' : ''}` },
        h('div', {},
          section('주무기', weaponPicker(click, campaign.weapons, campaign.weapon, pick('weapon'), buyWeapon)),
          section(`폭격 선택 (${campaign.loadout.length}/${LOADOUT_SLOTS})`, strikePicker(click, owned, campaign.loadout, campaign.strikeLevels, pick('loadout')))),
        preview && h('div', { class: 'ground' }, place, preview.el, tags)),
      h('div', { class: 'headline shop-head' }, h('b', {}, '부품으로 갖추기'), parts()),
      ...(campaign.loadout.length
        ? section('폭격 강화', growthCards(campaign.loadout, campaign.strikeLevels, (id) => nextLevel(campaign.strikeLevels, id, STRIKE_LEVELS.costs)))
        : []),
      ...section('기체 능력', abilityCards(campaign, missionId, buyAbility)),
      ...section('정비', Object.entries(UPGRADES).map(upgradeCard)),
      ...(buyable.length ? section('새 폭격 들이기', buyable.map(newStrike)) : []),
      armorGuide());
    held.replaceChildren(parts());
  }

  render();
  if (preview) showMap().catch(() => preview.setError(NO_MAP));
  return panel({ width: preview ? 1240 : 920, share: 96 },
    h('div', { class: 'eyebrow' }, '출격 준비'),
    headline(mission.title, held),
    h('p', { class: 'muted', style: 'margin:4px 0 0' }, mission.brief),
    modLines.length ? h('ul', { class: 'mods' }, modLines.map((t) => h('li', {}, t))) : null,
    shop,
    h('div', { class: 'row actions' }, button('조작법', () => done('controls')), go));
});
