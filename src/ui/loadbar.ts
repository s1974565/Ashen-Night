// The bar of a loading screen. What is loaded does not tell how long it still takes: some of it is there already, and the graphics card says nothing while it works. So the bar goes by
// the time that loading took before (LOAD_BAR): it rises evenly, more slowly near its end, never stands still or goes back, and is full once everything is there. The browser moves it by itself (an animation of a transform), so it glides on
// through a long slice of work.
import { LOAD_BAR } from '../config/presentation/ui.ts';
import { lerp } from '../core/math.ts';
import { h } from './dom.ts';

const { curve, fill: FILL, tick } = LOAD_BAR, END = curve.at(-1)![0];
const scale = (share: number) => `scaleX(${share})`;

/** How full the bar is (0..1) after `t` times the expected time. */
export function shareAt(elapsed: number) {
  const index = curve.findIndex(([until]) => elapsed < until);
  if (index < 0) return curve.at(-1)![1];
  const [t0, s0] = curve[index - 1] ?? [0, 0], [t1, s1] = curve[index];
  return lerp(s0, s1, (elapsed - t0) / (t1 - t0));
}

/** expected: ms the loading will probably take. Returns {el, percent (its number, an element), hold(share): it stands there from now on, by default where it is, finish(): it runs full, stop(): nothing moves it any more}. */
export function createLoadBar(expected: number) {
  const bar = h('i'), el = h('div', { class: 'load-bar' }, bar, h('b')), percent = h('span', { class: 'pc' }, '0%');
  const since = performance.now(), shown = () => shareAt((performance.now() - since) / expected);
  const write = (share: number) => { percent.textContent = `${Math.floor(share * 100)}%`; };
  const timer = setInterval(() => write(shown()), tick);
  const rising = bar.animate?.([[0, 0], ...curve].map(([elapsed, share]) => ({ transform: scale(share), offset: elapsed / END })), { duration: expected * END, fill: 'forwards' });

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
