// The swarm dying. Small deaths are pooled per frame: a strike that kills forty bugs sounds like forty, not one.
import { ENEMIES } from '../../config/index.js';
import { clamp } from '../../core/math.js';

/**
 * @param {{E: object, S: object, at: Function, giants: object}} ctx engine, SOUND, the voices of the creatures, the giants
 */
export function createDeaths({ E, S, at, giants }) {
  const C = S.creatures;
  const pending = []; // x, y pairs of small deaths this frame
  let flushedAt = 0;

  /** Play the small deaths gathered since the last time: a few voices, louder and thicker with the count. */
  function flush() {
    const n = pending.length / 2;
    if (!n || E.ac.currentTime - flushedAt < C.killGap) return;
    flushedAt = E.ac.currentTime;
    const voices = Math.min(C.killVoices, n), mass = 1 + C.killMass * Math.log2(n);
    for (let k = 0; k < voices; k++) {
      const i = 2 * Math.floor(Math.random() * n);
      const v = at(pending[i], pending[i + 1], 'small', 1.5 + Math.min(2, n / 10), 0.6, { er: 0.2 });
      if (!v) continue;
      E.sample(v, 'squish', v.t + k * 0.012, { gain: C.kill * 0.8 * mass / Math.sqrt(voices), rate: 0.9 + Math.random() * 0.4 });
      if (k === 0 && n >= C.killWave) E.sample(v, 'crunchBig', v.t, { gain: C.kill * 0.5 * Math.min(2, mass - 1), rate: 1.35 });
    }
    pending.length = 0;
  }

  /** One of size `r` that is heard by itself. */
  function crunch(ev, r) {
    const big = r >= C.bigKill;
    const v = at(ev.x, ev.y, big ? 'large' : 'medium', big ? 4 : 2.5, 1.2, { er: big ? 0.6 : 0.2 });
    if (!v) return;
    const rate = clamp(C.killRate / Math.sqrt(r / 14), 0.55, 1.4);
    E.sample(v, 'crunchBig', v.t, { gain: C.kill * (big ? 1.2 : 0.9), rate });
    if (big) E.sample(v, 'subThump', v.t, { gain: C.kill * 0.7, rate: 0.7 });
  }

  function kill(ev) {
    const def = ENEMIES[ev.enemy], r = ev.radius || def?.radius || 14, G = C.giants[ev.enemy];
    if (G) {
      if (giants.deed(ev.x, ev.y, 'sky', 9, G.deathLen, G.death)) E.duck(S.duck.huge, 1.5, 1.5);
      return;
    }
    if (def?.flat) return; // a mine's end is its blast
    if (C.deaths[ev.enemy]) {
      giants.deed(ev.x, ev.y, 'large', 4, 2.5, C.deaths[ev.enemy]);
      return;
    }
    if (r >= C.midKill) return crunch(ev, r);
    if (pending.length < C.killPool) pending.push(ev.x, ev.y);
    if (E.ac.currentTime - flushedAt > C.killFlush) flush(); // no frame updates (tests, menus): play now
  }

  return { flush, clear() { pending.length = 0; }, on: { kill } };
}
