// Who made the game and with what, what may be done with it, and where its newest version and its source are; last who helped, a list that grows.
import { GAME, PROJECT } from '../../config/index.ts';
import { T } from '../../text/index.ts';
import { h } from '../dom.ts';
import { panel } from './kit.ts';
import type { Kit } from './kit.ts';

export function createCredits({ menu, button, link }: Kit) {
  const { author, thanks, repository, play, license, notices, uses } = PROJECT;
  return () => {
    const words = T.screens.credits, [before, after] = words.made;
    const quiet = (text: string) => h('span', { class: 'muted' }, text);
    const rows = [
      [words.newest, link(play), quiet(words.here(GAME.version))],
      [words.source, link(repository), quiet(words.tell)],
      [words.license, link(license.address, words.terms(license.name))],
      [words.uses, h('span', {}, [...uses, words.song].join(', ')), link(notices, words.notices)],
      [words.thanks, h('ul', {}, thanks.map((name) => h('li', {}, name)))],
    ];
    return menu((done) => panel({ width: 760, cls: 'credits' },
      h('h2', {}, words.title),
      h('p', {}, before, h('b', {}, author), after),
      h('p', {}, words.about),
      h('p', { class: 'muted' }, words.unofficial),
      h('dl', {}, rows.flatMap(([what, ...content]) => [h('dt', {}, what), h('dd', {}, content)])),
      h('div', { class: 'row actions' }, button(T.screens.close, () => done(), { primary: true }))));
  };
}
