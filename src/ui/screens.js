// Everything shown in #screen: menus, story, preparation, loading, results and endings (the parts live in ui/screens/).
// Screens that ask something return a promise of the player's pick.
import { createLoadingScreen } from './loading.js';
import { createFreePlay } from './screens/freeplay.js';
import { createKit } from './screens/kit.js';
import { createLockPrompt } from './screens/lockprompt.js';
import { createMenus } from './screens/menus.js';
import { createPrep } from './screens/prep.js';
import { createResults } from './screens/results.js';
import { createPerfCopy, createSettings } from './screens/settings.js';
import { createStoryScreens } from './screens/story.js';
import { createWalledSetup } from './screens/walled.js';

/** perfText() -> the performance record that the copy buttons offer (no buttons without it); calm(): the player wants less motion. */
export function createScreens(root, audio, { perfText = null, calm = () => false } = {}) {
  const kit = createKit(root, audio), perfCopy = createPerfCopy(kit, perfText);
  const menus = createMenus(kit, perfCopy), prep = createPrep(kit, menus.controls);
  return {
    ...menus,
    ...createStoryScreens(kit),
    ...createResults(kit, calm),
    ...createLockPrompt(root),
    settings: createSettings(kit, perfCopy),
    prep,
    skirmish: createFreePlay(kit, prep),
    defence: createWalledSetup(kit, prep, 'defence'),
    breach: createWalledSetup(kit, prep, 'breach'),
    toast: kit.toast,
    loading: (info) => createLoadingScreen(root, audio, info),
    /** Page layout: menus over the 2D backdrop, or a mission's canvas. */
    setMissionView: (on) => document.body.classList.toggle('in-mission', on),
    clear: () => kit.show(null),
  };
}
