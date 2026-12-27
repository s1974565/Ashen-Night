// The campaign as plain data: what a new one starts with, what it can buy and what a mech goes out with on a given night.
import { ABILITIES, DIFFICULTY, FIRST_LOADOUT, FIRST_WEAPON, FREE_PARTS, LOADOUT_SLOTS, STRIKES, STRIKE_LEVELS, UPGRADES, WEAPONS } from '../config/index.js';

/** Every strike that can be picked for a loadout. */
export const LOADOUT_STRIKES = Object.keys(STRIKES).filter((id) => !STRIKES[id].special);

/** What is unlocked from the start. */
export const STARTING_STRIKES = LOADOUT_STRIKES.filter((id) => STRIKES[id].unlocked);

/** What a mech has when nothing is held back. */
export const ALL_ABILITIES = Object.keys(ABILITIES);

/** Seed of a playthrough: each gets its own generated nights. */
export const newSeed = () => (Math.random() * 0x7fffffff) | 0;

export function newCampaign(difficulty) {
  return { difficulty, salvage: 0, upgrades: {}, strikeLevels: {}, unlocked: [...STARTING_STRIKES], loadout: [...FIRST_LOADOUT],
    weapons: [FIRST_WEAPON], weapon: FIRST_WEAPON, abilities: [], storyState: null, pendingMission: null, finished: false, seed: newSeed() };
}

const isUnderWay = ({ pendingMission, salvage, upgrades }) => pendingMission > 1 || salvage > 0 || Object.keys(upgrades).length > 0;

/**
 * A stored campaign in today's shape. One from before main guns and abilities were bought, with its first night behind it, had
 * the dash all along and keeps it.
 */
export function restoreCampaign(saved) {
  const campaign = { ...newCampaign('normal'), ...saved };
  if (!saved.abilities && isUnderWay(campaign)) campaign.abilities = ['dash'];
  campaign.unlocked = [...new Set([...STARTING_STRIKES, ...campaign.unlocked])];
  return campaign;
}

/** Unlock a strike and take it along if a slot is free. False when it is unknown or already unlocked. */
export function unlockStrike(campaign, id) {
  if (!STRIKES[id] || campaign.unlocked.includes(id)) return false;
  campaign.unlocked.push(id);
  if (campaign.loadout.length < LOADOUT_SLOTS) campaign.loadout.push(id);
  return true;
}

/** Add a main gun to the hangar and take it along. */
export function unlockWeapon(campaign, id) {
  if (!WEAPONS[id] || campaign.weapons.includes(id)) return;
  campaign.weapons.push(id);
  campaign.weapon = id;
}

export function unlockAbility(campaign, id) {
  if (ABILITIES[id] && !campaign.abilities.includes(id)) campaign.abilities.push(id);
}

const priceOf = (defs, ids) => ids.reduce((sum, id) => sum + (defs[id]?.cost ?? 0), 0);
const levelsPrice = (levels, costsOf) => Object.entries(levels)
  .reduce((sum, [id, level]) => sum + costsOf(id).slice(0, level).reduce((a, b) => a + b, 0), 0);

/** Parts that went into everything the campaign has bought. */
export const partsSpent = ({ upgrades, strikeLevels, unlocked, weapons, abilities }) => levelsPrice(upgrades, (id) => UPGRADES[id]?.costs ?? [])
  + levelsPrice(strikeLevels, () => STRIKE_LEVELS.costs) + priceOf(STRIKES, unlocked) + priceOf(WEAPONS, weapons) + priceOf(ABILITIES, abilities);

/** Give everything bought back for its full price and take the first loadout. What the story gave (strikes without a price) stays. */
export function sellAll(campaign) {
  campaign.salvage += partsSpent(campaign);
  Object.assign(campaign, { upgrades: {}, strikeLevels: {}, abilities: [], weapons: [FIRST_WEAPON], weapon: FIRST_WEAPON,
    loadout: [...FIRST_LOADOUT], unlocked: campaign.unlocked.filter((id) => !STRIKES[id]?.cost) });
}

/**
 * Leave the campaign FREE_PARTS less what it has bought, whatever it had: outside the story parts are a fixed sum that no battle adds to.
 * More than that pays for is all given back.
 */
export function withFreeParts(campaign) {
  campaign.salvage = FREE_PARTS - partsSpent(campaign);
  if (campaign.salvage < 0) sellAll(campaign);
  return campaign;
}

/** The levels of what has a price, no higher than it goes. */
const knownLevels = (levels, costsOf) => Object.fromEntries(Object.entries(levels).filter(([id, level]) => costsOf(id) && level > 0)
  .map(([id, level]) => [id, Math.min(Math.floor(level), costsOf(id).length)]));

/**
 * The mech of a free mode: a new campaign's, with FREE_PARTS to spend and the strikes that the story hands out for nothing. `saved`: the last
 * setup, of which everything stays that this version knows; before 0.17.0 its gun and strikes cost nothing and are paid for now.
 */
export function freeCampaign({ weapon, loadout = [], upgrades = {}, strikeLevels = {}, abilities = [], unlocked = loadout, weapons = [weapon], difficulty }, usual) {
  const campaign = newCampaign(DIFFICULTY[difficulty] ? difficulty : usual), given = LOADOUT_STRIKES.filter((id) => !STRIKES[id].cost);
  campaign.unlocked = [...new Set([...given, ...unlocked.filter((id) => LOADOUT_STRIKES.includes(id))])];
  campaign.weapons = [...new Set([FIRST_WEAPON, ...weapons.filter((id) => WEAPONS[id])])];
  campaign.abilities = abilities.filter((id) => ABILITIES[id]?.cost);
  campaign.upgrades = knownLevels(upgrades, (id) => UPGRADES[id]?.costs);
  campaign.strikeLevels = knownLevels(strikeLevels, (id) => LOADOUT_STRIKES.includes(id) && STRIKE_LEVELS.costs);
  if (campaign.weapons.includes(weapon)) campaign.weapon = weapon;
  const taken = loadout.filter((id) => campaign.unlocked.includes(id)).slice(0, LOADOUT_SLOTS);
  if (taken.length) campaign.loadout = taken;
  return withFreeParts(campaign);
}

/** Does the mech have the ability on that night: bought, or come by itself by then? A free mode has no number and comes after them all. */
export const hasAbility = (campaign, id, night) => campaign.abilities.includes(id) || ABILITIES[id].night <= (+night || Infinity);

/** buildWorld's options for a night of the campaign, or a battle of a free mode. */
export const kitFor = (campaign, night) => ({
  seed: campaign.seed, difficulty: campaign.difficulty, loadout: campaign.loadout, upgrades: campaign.upgrades,
  strikeLevels: campaign.strikeLevels, weapon: campaign.weapon,
  abilities: ALL_ABILITIES.filter((id) => hasAbility(campaign, id, night)),
});
