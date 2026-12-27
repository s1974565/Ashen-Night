// Preparation before a night or a battle of the free modes: the main gun and strikes to take along, a look at the ground, and what parts buy.
import { ABILITIES, LOADOUT_SLOTS, MISSIONS, STRIKES, STRIKE_LEVELS, UPGRADES, WEAPONS } from '../../config/index.js';
import { SKIRMISH_UI } from '../../config/ui.js';
import { rocketReload } from '../../core/arsenal.js';
import { LOADOUT_STRIKES, partsSpent, sellAll, unlockAbility, unlockStrike, unlockWeapon } from '../../core/campaign.js';
import { T } from '../../text/index.js';
import { h } from '../dom.js';
import { abilityCards } from './abilities.js';
import { armorGuide } from './armor.js';
import { card, pill, remark } from './cards.js';
import { panel, sectionHead, stockBar } from './kit.js';
import { createMapPreview, placeTags } from './mappreview.js';
import { growthCards, strikeCard, strikePicker } from './strikes.js';
import { weaponPicker } from './weapons.js';

/** One look at it; replay as below. Resolves 'go' | 'controls' | 'back'. */
const ask = ({ click, menu, button }, campaign, missionId, modLines, map = null, replay = false) => menu((done) => {
  const mission = MISSIONS[missionId], words = T.screens.prep;
  const shop = h('div');
  const preview = map && createMapPreview(SKIRMISH_UI.prepPreviewPx);
  const place = h('span'), tags = h('div');
  const stock = h('div', { class: 'stock-place' });
  const go = button(T.screens.drop, () => done('go'), { primary: true });

  async function showMap() {
    preview.setBusy(true);
    const ground = await map;
    place.textContent = ground.name || '';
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
    const el = button([words.price(cost), short > 0 && h('small', {}, words.short(short))], buy, { disabled: short > 0 });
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
    return level < costs.length ? forSale(costs[level], () => { levels[id] = level + 1; }) : { end: remark(words.max) };
  }

  function upgradeCard([id, { name, desc, costs }]) {
    const level = campaign.upgrades[id] || 0;
    return card({ name, tags: [pill(`${level}/${costs.length}`)], desc: id === 'rockets' ? desc(rocketReload(level), rocketReload(level + 1)) : desc, ...nextLevel(campaign.upgrades, id, costs) });
  }

  /** The button that gives everything bought back. */
  function resetButton() {
    const spent = partsSpent(campaign);
    return button([words.reset, h('small', {}, spent ? words.refund(spent) : words.nothingBought)], () => {
      sellAll(campaign);
      render();
      go.focus({ preventScroll: true });
    }, { disabled: !spent });
  }

  const section = (title, cards, count) => [sectionHead(title, count), h('div', { class: 'card-grid' }, cards)];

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
          section(T.screens.mainGun, weaponPicker(click, campaign.weapons, campaign.weapon, pick('weapon'), buyWeapon)),
          section(T.screens.strikes, strikePicker(click, owned, campaign.loadout, campaign.strikeLevels, pick('loadout')),
            `${campaign.loadout.length}/${LOADOUT_SLOTS}`)),
        preview && h('div', { class: 'ground' }, sectionHead(words.ground, place), preview.el, tags)),
      h('div', { class: 'shop-head' }, h('h2', {}, words.shop)),
      ...(campaign.loadout.length
        ? section(T.screens.strikeLevels, growthCards(campaign.loadout, campaign.strikeLevels, (id) => nextLevel(campaign.strikeLevels, id, STRIKE_LEVELS.costs)))
        : []),
      ...section(words.abilities, abilityCards(campaign, missionId, buyAbility)),
      ...section(words.upgrades, Object.entries(UPGRADES).map(upgradeCard)),
      ...(buyable.length ? section(words.unlock, buyable.map(newStrike)) : []),
      armorGuide());
    stock.replaceChildren(stockBar([[words.parts, campaign.salvage], [T.screens.strikes, `${campaign.loadout.length}/${LOADOUT_SLOTS}`]], replay && resetButton()));
  }

  render();
  if (preview) showMap().catch(() => preview.setError(T.screens.noMap));
  return panel({ width: preview ? 1240 : 920, share: 96 },
    h('div', { class: 'eyebrow' }, words.title),
    h('h2', {}, mission.title),
    h('p', { class: 'muted', style: 'margin:4px 0 0' }, mission.brief),
    modLines.length ? h('ul', { class: 'mods' }, modLines.map((t) => h('li', {}, t))) : null,
    stock,
    shop,
    h('div', { class: 'row actions' }, replay ? button(T.screens.back, () => done('back')) : null, button(T.screens.controls, () => done('controls')), go));
});

/** prep(campaign, missionId, modLines, map or a promise of it, replay) edits the campaign's purchases and loadout; replay: a night played
 * again or a free mode, so it may be left and everything bought may be given back. controls() shows the keys. Resolves 'go' | 'back'. */
export const createPrep = (kit, controls) => async (...night) => {
  for (;;) {
    const pick = await ask(kit, ...night);
    if (pick !== 'controls') return pick;
    await controls();
  }
};
