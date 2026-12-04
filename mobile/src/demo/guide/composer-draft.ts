// The text of the post composer while it is open in demo mode, for the guide's Next at the "Write a post" step (it
// posts what the user wrote). In memory only. Imports nothing, for Node's test runner.

let draft: string | undefined;

export const composerDraft = {
  /** The open composer's text; undefined when no composer is open. */
  get: (): string | undefined => draft,
  set: (text: string | undefined) => {
    draft = text;
  },
};
