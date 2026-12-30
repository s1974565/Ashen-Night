// A user of the stand-in page (page.mjs): reads the screens, presses buttons and keys, and plays from a list of inputs.
const DT = 1 / 60;
const PATIENCE = 40000; // ms of real time a wait may take
const KEYS = { Space: ' ' }; // KeyboardEvent.key, where it is not the code
const ARROWS = { U: 'ArrowUp', D: 'ArrowDown', L: 'ArrowLeft', R: 'ArrowRight' };
const BUTTONS = { left: 0, right: 2 };
const TAP = 0.1; // s a key is held when nothing else is said
const PRESSABLE = ['button', 'input'];

/** An input list in short: `0.5 KeyW 3, 1 Space, 2 left 1.5` is [{at, press, for}...]; for the --keys hook. */
export const parseInputs = (text) => text.split(',').map((one) => {
  const [at, press, hold] = one.trim().split(/\s+/);
  return { at: +at, press, for: hold === undefined ? TAP : +hold };
});

/** The inputs that enter a strike code ('DURD') from `at` on. */
export const codeInputs = (at, code) => [...code].map((d, i) => ({ at: at + i * 0.1, press: ARROWS[d], for: 0.05 }));

/** extra: inputs that every play() with inputs of its own has besides. */
export function createPlayer(page, extra = []) {
  const { window, ids, dispatch } = page, { body } = page;
  const app = () => window.__ashen, world = () => app().loop.world;
  const focused = () => (document.activeElement.isConnected ? document.activeElement : body);

  function down(press) {
    if (press in BUTTONS) return dispatch(ids.game, 'mousedown', { button: BUTTONS[press] });
    const allowed = dispatch(focused(), 'keydown', { code: press, key: KEYS[press] ?? press, repeat: false });
    if (allowed && press === 'Enter' && PRESSABLE.includes(focused().tagName)) dispatch(focused(), 'click');
    return allowed;
  }
  function up(press) {
    if (press in BUTTONS) dispatch(ids.game, 'mouseup', { button: BUTTONS[press] });
    else dispatch(focused(), 'keyup', { code: press, key: KEYS[press] ?? press });
  }
  /** A key pressed and let go; Space presses the button in focus, as in a browser. */
  function key(code) {
    const at = focused();
    if (down(code) && code === 'Space' && at === focused() && PRESSABLE.includes(at.tagName)) dispatch(at, 'click');
    up(code);
  }

  function click(el) {
    dispatch(el, 'pointerover', { relatedTarget: null });
    if (dispatch(el, 'mousedown', { button: 0 }) && el.tagName === 'button') el.focus();
    dispatch(el, 'mouseup', { button: 0 });
    dispatch(el, 'click', { button: 0 });
  }

  const all = (selector) => body.querySelectorAll(selector);
  const button = (words) => all('.btn').find((b) => !b.disabled && b.textContent.includes(words));
  const text = (selector) => all(selector).map((el) => el.textContent).join(' | ');

  /** Lets the page go on until ready() gives something, and returns that. */
  async function until(what, ready) {
    const deadline = performance.now() + PATIENCE;
    for (;;) {
      await page.pause(1);
      const found = ready();
      if (found) return found;
      if (performance.now() > deadline) throw new Error(`waited in vain for ${what}; the page shows: ${body.textContent.slice(0, 300)}`);
      page.frame(DT);
    }
  }

  const press = async (words) => click(await until(`the button "${words}"`, () => button(words)));

  /** Reads the story on until the button `words` is there, or without words until a battle loads; `answer` is the choice taken wherever there is one. */
  async function readTo(words, answer = 0) {
    let lines = 0;
    await until(`the story to reach "${words ?? 'a battle'}"`, () => {
      if (words ? button(words) : all('.loading').length) return true;
      const choices = all('.choices .btn');
      if (choices.length) click(choices[Math.min(answer, choices.length - 1)]);
      else key('Space');
      lines++;
      return false;
    });
    return lines;
  }

  /** Through the loading screen and into the seat. */
  async function drop() {
    const screen = await until('the loading screen', () => all('.loading.asking')[0] ?? all('.loading.failed')[0]);
    if (screen.classList.contains('failed')) throw new Error('the loading screen says that loading failed');
    click(screen);
    await until('the mission', () => world() && app().input.state.locked);
    await until('the landing', () => world().player.mode === 'mech');
  }

  /**
   * Plays `seconds` of the mission. inputs: [{at (s), press (key code, 'left' or 'right'), for (s)} | {at, look: [x, y] (px a second), for}].
   * each(world) runs before every frame, and ends the play with true; dt: s a frame stands for. Resolves the seconds played, fewer
   * when the mission is left.
   */
  async function play(seconds, { inputs = [], each = () => {}, dt = DT } = {}) {
    const held = new Set();
    if (inputs.length) inputs = [...inputs, ...extra];
    let t = 0;
    for (; t < seconds && world(); t += dt) {
      for (const one of inputs) {
        const on = t >= one.at && t < one.at + (one.for ?? TAP);
        if (one.look && on) dispatch(window, 'mousemove', { movementX: one.look[0] * dt, movementY: one.look[1] * dt });
        if (!one.press || on === held.has(one)) continue;
        if (on) { held.add(one); down(one.press); } else { held.delete(one); up(one.press); }
      }
      if (each(world()) === true) break;
      await page.pause();
      page.frame(dt);
    }
    for (const one of held) up(one.press);
    await page.pause();
    return t;
  }

  return { page, app, world, all, text, button, click, key, press, until, readTo, drop, play };
}
