// The siren on the roof of the station (sim/director/outerline.js, sim/ward.js): when its barricades have given way, and when a strike is on its way down to people. Its sound is that of the power complex (works.js).

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createSiren({ E, S }) {
  const V = S.siren;
  let loop = null, from = null;
  const wail = ({ x, y }, seconds) => { from = { x, y, until: Math.max(from?.until ?? 0, E.ac.currentTime + seconds) }; };
  function stop(fade) {
    if (loop) E.stopLoop(loop, fade);
    loop = null;
  }
  return {
    on: {
      stationBroken: (ev) => wail(ev, V.broken),
      strikeSirens: (ev) => wail(ev, V.strike),
    },
    update() {
      if (!from || E.ac.currentTime > from.until) return stop(1.5);
      if (!E.alive(loop)) loop = E.loop('airSiren', { x: from.x, y: from.y, range: S.ranges.huge, prio: 4, level: V.level, er: 0.6 }, { fadeIn: 0.5 });
      if (loop) Object.assign(loop.v, { x: from.x, y: from.y });
    },
    clear() { stop(0.3); from = null; },
  };
}
