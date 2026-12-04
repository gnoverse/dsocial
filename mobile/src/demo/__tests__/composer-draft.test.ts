import { test } from "node:test";
import assert from "node:assert/strict";
import { composerDraft } from "../guide/composer-draft.ts";

test("composerDraft: the open composer's text, undefined once it closed", () => {
  assert.equal(composerDraft.get(), undefined);
  composerDraft.set("hi");
  assert.equal(composerDraft.get(), "hi");
  composerDraft.set(undefined);
  assert.equal(composerDraft.get(), undefined);
});
