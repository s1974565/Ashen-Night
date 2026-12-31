// Preparation before a night or a battle of the free modes: the main gun and strikes to take along, a look at the ground, and what parts buy.
import { ABILITIES, ENEMIES, MISSIONS, STRIKES, STRIKE_LEVELS, UPGRADES, WEAPONS } from '../../config/index.ts';
import { SKIRMISH_UI } from '../../config/presentation/ui.ts';
import { rocketReload } from '../../core/campaign/arsenal.ts';
import {
  LOADOUT_STRIKES, fillSlots, isAllowed, partsSpent, picksLeft, sellAll, slotsOn, takeAlong, takenTo,
  unlockAbility, unlockStrike, unlockWeapon
} from '../../core/campaign/progress.ts';
import { T } from '../../text/index.ts';
import { screenColors } from '../../theme/canvas.ts';
import { h } from '../dom.ts';
import { briefing } from '../orders.ts';
import { createResultRows } from '../results.ts';
import { abilityIcon, foeIcon } from '../icons.ts';
import { metFoes } from '../met.ts';
import { card, pill, remark, levelPips, meter } from './cards.ts';
import { panel, sectionHead, stockBar } from './kit.ts';
import { asTold } from '../mapview.ts';
import { createMapPreview, placeTags } from './mappreview.ts';
import { growthCards, strikeCard, strikePicker } from './strikes.ts';
import { weaponPicker } from './weapons.ts';
import type { Campaign } from '../../core/campaign/progress.ts';
import type { MissionId } from '../../config/index.ts';
import type { GameMap } from '../../sim/terrain.ts';
import type { StoryResults } from '../../story/results.ts';
import type { Briefing } from '../orders.ts';
import type { CardOptions } from './cards.ts';
import type { Kit } from './kit.ts';

interface Preparation {
  orders?: Briefing;
  results?: StoryResults | null;
  repick?(): { orders: Briefing; map: Promise<GameMap | undefined> };
}
type Ground = GameMap | Promise<GameMap | undefined> | null;

/** Cards of all abilities; what can be bought ends with buy(id): {cls, end}. */
const abilityCards = (campaign: Campaign, buy: (id: string) => CardOptions) => Object.entries(ABILITIES).map(([id, { name, desc, key }]) => card({
  icon: abilityIcon(id), color: screenColors.ability, name, tags: [h('kbd', {}, key)], desc, ...campaign.abilities.includes(id) ? { end: remark(T.screens.cards.equipped) } : buy(id),
}));

function armorSection(night: number | null) {
  const met = metFoes(night).sort((leftId, rightId) => ENEMIES[leftId].armor - ENEMIES[rightId].armor);
  return met.length ? [sectionHead(T.screens.cards.armor),
    h(
      'div', { class: 'foes' },
      met.flatMap((foe) => {
        const rows = foe === 'nest' ? [ENEMIES.nest, ENEMIES.greatnest, ENEMIES.mothernest, ENEMIES.fortnest] : [ENEMIES[foe]];
        return rows.map((enemy) => h('div', { class: 'foe' },
          h('span', { class: 'ic', html: foeIcon(foe) }),
          meter({ label: enemy.name, pips: levelPips(enemy.armor) })));
      })
    )] : [];
}

/** One look at it; replay as below. Resolves 'go' | 'controls' | 'back'. */
const ask = (
  { click, menu, button }: Kit, campaign: Campaign, missionId: MissionId,
  { orders, results = null, repick }: Preparation, map: Ground = null, replay = false
) => menu<'go' | 'back' | 'controls'>((done) => {
  const mission = MISSIONS[missionId], words = T.screens.prep;
  const shop = h('div');
  const preview = map && createMapPreview(SKIRMISH_UI.prepPreviewPx);
  const place = h('span'), tags = h('div');
  const stock = h('div', { class: 'stock-place' });
  const go = button(T.screens.drop, () => done('go'), { primary: true });

  async function showMap() {
    const wanted = map;
    preview!.setBusy(true);
    const ground = (await wanted)!;
    if (wanted !== map) return;
    place.textContent = ground.name || '';
    tags.replaceChildren(placeTags(ground, missionId === 'skirmish'));
    await preview!.draw(asTold(ground, replay));
  }

  const shopButtons = () => [...shop.querySelectorAll<HTMLButtonElement>('.btn')];

  function buyButton(cost: number, onBuy: () => void) {
    const buy = () => {
      const at = shopButtons().indexOf(el);
      campaign.salvage -= cost;
      onBuy();
      render();
      // the shop was drawn anew: the focus goes to the same row, or the next one that can be bought where that is gone or too dear
      (shopButtons().slice(at).find((candidate) => !candidate.disabled) ?? go).focus({ preventScroll: true });
    };
    const short = cost - campaign.salvage;
    const el = button([words.price(cost), short > 0 && h('small', {}, words.short(short))], buy, { disabled: short > 0 });
    return el;
  }

  /** How the card of something for sale ends, and that it is out of reach. */
  const forSale = (cost: number, onBuy: () => void) => ({ cls: campaign.salvage < cost ? 'locked' : '', end: buyButton(cost, onBuy) });
  const buyWeapon = (id: string) => forSale(WEAPONS[id].cost!, () => unlockWeapon(campaign, id));
  const buyAbility = (id: string) => forSale(ABILITIES[id].cost, () => unlockAbility(campaign, id));
  const newStrike = (id: string) => strikeCard(id, forSale(STRIKES[id].cost!, () => unlockStrike(campaign, id, missionId)));

  /** How the card of something with levels ends: the next one for sale, or that this was the last. */
  function nextLevel(levels: Record<string, number>, id: string, costs: readonly number[]) {
    const level = levels[id] || 0;
    return level < costs.length ? forSale(costs[level], () => { levels[id] = level + 1; }) : { end: remark(words.max) };
  }

  function upgradeCard([id, { name, desc, costs }]: [string, { name: string; desc: string | ((now: number, next: number) => string); costs: readonly number[] }]) {
    const level = campaign.upgrades[id] || 0;
    return card({
      name, tags: [pill(`${level}/${costs.length}`)],
      desc: typeof desc === 'function' ? desc(rocketReload(level), rocketReload(level + 1)) : desc,
      ...nextLevel(campaign.upgrades, id, costs)
    });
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

  const section = (title: string, cards: HTMLElement[], count?: HTMLElement) => [sectionHead(title, count), h('div', { class: 'card-grid' }, cards)];

  function render() {
    const owned = LOADOUT_STRIKES.filter((id) => campaign.unlocked.includes(id));
    const allowed = (id: string) => isAllowed(missionId, id), taken = takenTo(missionId, campaign), slots = slotsOn(missionId);
    const missing = picksLeft(missionId, campaign), picked = () => h('span', { class: missing > 0 ? 'missing' : '' }, `${taken.length}/${slots}`);
    const buyable = LOADOUT_STRIKES.filter((id) => STRIKES[id].cost && !owned.includes(id));
    const pickWeapon = (id: string) => {
      campaign.weapon = id;
      render();
    };
    const pickStrikes = (ids: string[]) => {
      takeAlong(campaign, missionId, ids);
      render();
    };
    shop.replaceChildren(
      h('div', { class: `prep-grid ${preview ? 'mapped' : ''}` },
        h('div', {},
          section(T.screens.mainGun, weaponPicker(click, campaign.weapons, campaign.weapon, pickWeapon, buyWeapon)),
          section(T.screens.strikes, strikePicker(click, owned, taken, campaign.strikeLevels, pickStrikes, { slots, allowed, refunds: campaign.refunds }),
            picked()),
          armorSection(replay ? null : missionId as number)),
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

  const drawMap = () => showMap().catch(() => preview!.setError(T.screens.noMap));
  const told = h('div');
  // what the results bring stands beside them
  const tell = () => told.replaceChildren(orders ? briefing({ ...orders, rewards: results?.rows.length ? [] : orders.rewards }) : h('p', { class: 'muted', style: 'margin:4px 0 0' }, mission.brief!));

  /** Another result of the story was picked. */
  function repicked() {
    const before = map;
    ({ orders, map } = repick!());
    tell();
    if (map !== before) drawMap();
  }

  if (results) ({ orders, map } = repick!()); // as it was left for the keys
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
export const createPrep = (kit: Kit, controls: () => Promise<void>) => async (...night: [Campaign, MissionId, Preparation, Ground?, boolean?]) => {
  for (;;) {
    const pick = await ask(kit, ...night);
    if (pick !== 'controls') return pick;
    await controls();
  }
};
