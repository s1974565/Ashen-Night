import type { StoryReader, Choice, Line } from './story.ts';
// Reading the story: hands lines and choices to a view and what their tags ask for to the app.

/**
 * Reads on to the end of the story. view: {line(step), choose(choices) -> index, card(step)}, each resolving once the reader goes on.
 * onUnlock(strike id); onMission(night) resolves false when the player left, which stops the reading. Resolves true at the end.
 */
export async function readStory(
  story: StoryReader,
  view: { line(step: Line): Promise<void>; card(step: Line): Promise<void>; choose(choices: Choice[]): Promise<number> },
  { onUnlock, onMission }: { onUnlock(id: string): void; onMission(night: number): Promise<boolean> }
) {
  let epilogue = false;
  for (;;) {
    const step = story.next();
    if (step.kind === 'end') return true;
    if (step.kind === 'choices') {
      story.choose(await view.choose(step.choices));
      continue;
    }
    const { tags } = step;
    if (tags.unlock) onUnlock(tags.unlock);
    if (tags.epilogue) epilogue = true;
    await (epilogue ? view.card(step) : view.line(step));
    if (tags.mission && !(await onMission(+tags.mission))) return false;
  }
}
