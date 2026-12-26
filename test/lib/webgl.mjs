// Listening in on a page's WebGL calls: which are made, when, and which to leave out.

/** Runs in the page: calls of the context's method `name` go to f(original, args), with the context as `this`. A method the browser lacks is left alone. */
function wrap(name, f) {
  const P = WebGL2RenderingContext.prototype, original = P[name];
  if (original) P[name] = function (...args) { return f.call(this, original, args); };
}

/** An init script (addInitScript, or `init` of openGame) that runs hook(wrap) in the page before any game code. The hook can use nothing else from its file. */
export const withWrap = (hook) => ({ content: `(${hook})(${wrap});` });
