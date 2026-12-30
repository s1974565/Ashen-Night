// Preparation before a night or a battle of the free modes: the main gun and strikes to take along, a look at the ground, and what parts buy.
import { ABILITIES, MISSIONS, STRIKES, STRIKE_LEVELS, UPGRADES, WEAPONS } from '../../config/index.js';
import { SKIRMISH_UI } from '../../config/ui.js';
import { rocketReload } from '../../core/arsenal.js';
import { LOADOUT_STRIKES, fillSlots, isAllowed, partsSpent, picksLeft, sellAll, slotsOn, takeAlong, takenTo, unlockAbility, unlockStrike, unlockWeapon } from '../../core/campaign.js';
import { T } from '../../text/index.js';
import { h } from '../dom.js';
import { briefing } from '../orders.js';
import { createResultRows } from '../results.js';
import { abilityCards } from './abilities.js';
import { armorSection } from './armor.js';
import { card, pill, remark } from './cards.js';
import { panel, sectionHead, stockBar } from './kit.js';
import { asTold } from '../mapview.js';
import { createMapPreview, placeTags } from './mappreview.js';
import { growthCards, strikeCard, strikePicker } from './strikes.js';
import { weaponPicker } from './weapons.js';

/** One look at it; replay as below. Resolves 'go' | 'controls' | 'back'. */
const ask = ({ click, menu, button }, campaign, missionId, { orders, results = null, repick }, map = null, replay = false) => menu((done) => {
  const mission = MISSIONS[missionId], words = T.screens.prep;
  const shop = h('div');
  const preview = map && createMapPreview(SKIRMISH_UI.prepPreviewPx);
  const place = h('span'), tags = h('div');
  const stock = h('div', { class: 'stock-place' });
  const go = button(T.screens.drop, () => done('go'), { primary: true });

  async function showMap() {
    const wanted = map;
    preview.setBusy(true);
    const ground = await wanted;
    if (wanted !== map) return;
    place.textContent = ground.name || '';
    tags.replaceChildren(placeTags(ground));
    await preview.draw(ground, asTold(ground, replay));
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
  const newStrike = (id) => strikeCard(id, forSale(STRIKES[id].cost, () => unlockStrike(campaign, id, missionId)));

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
      fillSlots(campaign, missionId);
      render();
      go.focus({ preventScroll: true });
    }, { disabled: !spent });
  }

  const section = (title, cards, count) => [sectionHead(title, count), h('div', { class: 'card-grid' }, cards)];

  function render() {
    const owned = LOADOUT_STRIKES.filter((id) => campaign.unlocked.includes(id));
    const allowed = (id) => isAllowed(missionId, id), taken = takenTo(missionId, campaign), slots = slotsOn(missionId);
    const missing = picksLeft(missionId, campaign), picked = () => h('span', { class: missing > 0 ? 'missing' : '' }, `${taken.length}/${slots}`);
    const buyable = LOADOUT_STRIKES.filter((id) => STRIKES[id].cost && !owned.includes(id));
    const pickWeapon = (id) => {
      campaign.weapon = id;
      render();
    };
    const pickStrikes = (ids) => {
      takeAlong(campaign, missionId, ids);
      render();
    };
    shop.replaceChildren(
      h('div', { class: `prep-grid ${preview ? 'mapped' : ''}` },
        h('div', {},
          section(T.screens.mainGun, weaponPicker(click, campaign.weapons, campaign.weapon, pickWeapon, buyWeapon)),
          section(T.screens.strikes, strikePicker(click, owned, taken, campaign.strikeLevels, pickStrikes, { slots, allowed, refunds: campaign.refunds }),
            picked()),
          armorSection(replay ? null : missionId)),
        preview && h('div', { class: 'ground' }, sectionHead(words.ground, place), preview.el, tags)),
      h('div', { class: 'shop-head' }, h('h2', {}, words.shop)),
      ...(taken.length
        ? section(T.screens.strikeLevels, growthCards(taken, campaign.strikeLevels, (id) => nextLevel(campaign.strikeLevels, id, STRIKE_LEVELS.costs)))
        : []),
      ...section(words.abilities, abilityCards(campaign, buyAbility)),
      ...section(words.upgrades, Object.entries(UPGRADES).map(upgradeCard)),
      ...(buyable.length ? section(words.unlock, buyable.map(newStrike)) : []));
    stock.replaceChildren(stockBar([[words.parts, campaign.salvage], [T.screens.strikes, picked()]], replay && resetButton()));
    // nobody drops with a slot left empty: the button says what is missing
    go.disabled = missing > 0;
    go.classList.toggle('waits', missing > 0);
    go.replaceChildren(T.screens.drop, missing > 0 ? h('small', {}, words.pickMore(missing)) : '');
  }

  const drawMap = () => showMap().catch(() => preview.setError(T.screens.noMap));
  const told = h('div');
  // what the results bring stands beside them
  const tell = () => told.replaceChildren(orders ? briefing({ ...orders, rewards: results?.rows.length ? [] : orders.rewards }) : h('p', { class: 'muted', style: 'margin:4px 0 0' }, mission.brief));

  /** Another result of the story was picked. */
  function repicked() {
    const before = map;
    ({ orders, map } = repick());
    tell();
    if (map !== before) drawMap();
  }

  if (results) ({ orders, map } = repick()); // as it was left for the keys
  render();
  tell();
  if (preview) drawMap();
  return panel({ width: preview ? 1240 : 920, share: 96 },
    h('h2', {}, mission.title),
    results?.rows.length ? createResultRows({ button }, results, repicked) : null,
    told,
    stock,
    shop,
    h('div', { class: 'row actions' }, replay ? button(T.screens.back, () => done('back')) : null, button(T.screens.controls, () => done('controls')), go));
});

/** prep(campaign, missionId, {orders, results, repick}, map or a promise of it, replay) edits the campaign's purchases and loadout; orders: what briefing() takes, for a night of the story; a mode tells its rules (brief) instead;
 * results: those of the story that can be picked (createResults), repick() -> {orders, map} after that; replay: a night played
 * again or a free mode, so it may be left and everything bought may be given back. controls() shows the keys. Resolves 'go' | 'back'. */
export const createPrep = (kit, controls) => async (...night) => {
  for (;;) {
    const pick = await ask(kit, ...night);
    if (pick !== 'controls') return pick;
    await controls();
  }
};
