// Thin wrapper over the ink runtime: turns ink output into lines, choices and game commands.
import { Story } from 'inkjs';

type Tags = Record<string, string | true> & { unlock?: string; mission?: string; scene?: string };
export type Line = { kind: 'line'; speaker: string | null; text: string; tags: Tags };
export type Choice = { index: number; text: string; tags: Tags };
type Step = Line | { kind: 'choices'; choices: Choice[] } | { kind: 'end' };
export type StoryReader = ReturnType<typeof createStory>;
export type Variable = number | string | boolean;

const SPEAKER = /^([^\s:.,!?'"]{1,12}(?: [^\s:.,!?'"]{1,12})?): (.+)$/;

/** Parse "key:value" tags into an object (a bare tag becomes key: true). */
function parseTags(tags: string[] = []) {
  const out: Tags = {};
  for (const tag of tags) {
    const separator = tag.indexOf(':');
    if (separator < 0) out[tag.trim()] = true;
    else out[tag.slice(0, separator).trim()] = tag.slice(separator + 1).trim();
  }
  return out;
}

function splitSpeaker(text: string) {
  const match = SPEAKER.exec(text);
  return match ? { speaker: match[1], text: match[2] } : { speaker: null, text };
}

/** @param json compiled ink story (string or object) */
export function createStory(json: string | object) {
  const story = typeof json === 'string' ? new Story(json) : new Story(json);
  return {
    story,
    /** Next step: a line, a set of choices, or the end. */
    next(): Step {
      if (story.canContinue) {
        const line = story.Continue();
        if (line === null) throw new Error('Ink did not return a line');
        const raw = line.trim();
        const tags = parseTags(story.currentTags ?? []);
        if (!raw && !Object.keys(tags).length) return this.next();
        return { kind: 'line', ...splitSpeaker(raw), tags };
      }
      if (story.currentChoices.length) {
        return { kind: 'choices', choices: story.currentChoices.map((choice) => ({ index: choice.index, text: choice.text, tags: parseTags(choice.tags ?? []) })) };
      }
      return { kind: 'end' };
    },
    choose(choiceIndex: number) {
      story.ChooseChoiceIndex(choiceIndex);
    },
    get(name: string): Variable {
      const value: unknown = story.variablesState[name];
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
      throw new Error('Unexpected Ink variable ' + name);
    },
    /** Does the story know a variable of that name? */
    has(name: string) {
      return story.variablesState.GlobalVariableExistsWithName(name);
    },
    set(name: string, value: Variable) {
      story.variablesState[name] = value;
    },
    /** Go on reading at a knot, or at a stitch of one ("knot.stitch"). */
    goTo(path: string) {
      story.ChoosePathString(path);
    },
    save() {
      return story.state.toJson();
    },
    load(stateJson: string) {
      story.state.LoadJson(stateJson);
    },
  };
}
