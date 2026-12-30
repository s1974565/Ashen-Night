// The bar of a loading screen. What is loaded does not tell how long it still takes: some of it is there already, and the graphics card says nothing while it works. So the bar goes by
// the time that loading took before (LOAD_BAR): it rises evenly, more slowly near its end, never stands still or goes back, and is full once everything is there. The browser moves it by itself (an animation of a transform), so it glides on
// through a long slice of work.
import { LOAD_BAR } from '../config/ui.js';
import { lerp } from '../core/math.js';
import { h } from './dom.js';

const { curve, fill: FILL, tick } = LOAD_BAR, END = curve.at(-1)[0];
const scale = (share) => `scaleX(${share})`;

/** How full the bar is (0..1) after `t` times the expected time. */
export function shareAt(t) {
  const i = curve.findIndex(([until]) => t < until);
  if (i < 0) return curve.at(-1)[1];
  const [t0, s0] = curve[i - 1] ?? [0, 0], [t1, s1] = curve[i];
  return lerp(s0, s1, (t - t0) / (t1 - t0));
}

/** expected: ms the loading will probably take. Returns {el, percent (its number, an element), hold(share): it stands there from now on, by default where it is, finish(): it runs full, stop(): nothing moves it any more}. */
export function createLoadBar(expected) {
  const bar = h('i'), el = h('div', { class: 'load-bar' }, bar, h('b')), percent = h('span', { class: 'pc' }, '0%');
  const since = performance.now(), shown = () => shareAt((performance.now() - since) / expected);
  const write = (share) => { percent.textContent = `${Math.floor(share * 100)}%`; };
  const timer = setInterval(() => write(shown()), tick);
  const rising = bar.animate?.([[0, 0], ...curve].map(([t, share]) => ({ transform: scale(share), offset: t / END })), { duration: expected * END, fill: 'forwards' });

  function hold(share = shown()) {
    clearInterval(timer);
    rising?.cancel();
    bar.style.transform = scale(share);
    write(share);
  }
  return { el, percent, hold, stop: () => clearInterval(timer), finish() {
    const from = shown();
    hold(1);
    bar.animate?.([{ transform: scale(from) }, { transform: scale(1) }], { duration: FILL, easing: 'ease-out' });
  } };
}
