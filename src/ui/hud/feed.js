// A column of lines that fade and go after `life` seconds of world time (radio, notices).
import { HUD } from '../../config/index.js';

export function createFeed(node, max, life) {
  const items = []; // {el, until, fading}
  return {
    push(el, now) {
      node.append(el);
      items.push({ el, until: now + life, fading: false });
      while (items.length > max) items.shift().el.remove();
    },
    update(now) {
      while (items.length && items[0].until <= now) items.shift().el.remove();
      for (const it of items) {
        if (it.fading || it.until - now >= HUD.feedFade) continue;
        it.fading = true;
        it.el.classList.add('fade');
      }
    },
  };
}
