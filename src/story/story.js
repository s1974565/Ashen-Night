// Thin wrapper over the ink runtime: turns ink output into lines, choices and game commands.
import { Story } from 'inkjs';

const SPEAKER = /^([^\s:.,!?'"]{1,12}(?: [^\s:.,!?'"]{1,12})?): (.+)$/;

/** Parse "key:value" tags into an object (a bare tag becomes key: true). */
function parseTags(tags = []) {
  const out = {};
  for (const t of tags) {
    const i = t.indexOf(':');
    if (i < 0) out[t.trim()] = true;
    else out[t.slice(0, i).trim()] = t.slice(i + 1).trim();
  }
  return out;
}

function splitSpeaker(text) {
  const m = SPEAKER.exec(text);
  return m ? { speaker: m[1], text: m[2] } : { speaker: null, text };
}

/** @param json compiled ink story (string or object) */
export function createStory(json) {
  const story = new Story(json);
  return {
    story,
    /** Next step: a line, a set of choices, or the end. */
    next() {
      if (story.canContinue) {
        const raw = story.Continue().trim();
        const tags = parseTags(story.currentTags);
        if (!raw && !Object.keys(tags).length) return this.next();
        return { kind: 'line', ...splitSpeaker(raw), tags };
      }
      if (story.currentChoices.length) {
        return { kind: 'choices', choices: story.currentChoices.map((c) => ({ index: c.index, text: c.text, tags: parseTags(c.tags ?? []) })) };
      }
      return { kind: 'end' };
    },
    choose(i) {
      story.ChooseChoiceIndex(i);
    },
    get(name) {
      return story.variablesState[name];
    },
    /** Does the story know a variable of that name? */
    has(name) {
      return story.variablesState.GlobalVariableExistsWithName(name);
    },
    set(name, value) {
      story.variablesState[name] = value;
    },
    /** Go on reading at a knot, or at a stitch of one ("knot.stitch"). */
    goTo(path) {
      story.ChoosePathString(path);
    },
    save() {
      return story.state.toJson();
    },
    load(stateJson) {
      story.state.LoadJson(stateJson);
    },
  };
}
