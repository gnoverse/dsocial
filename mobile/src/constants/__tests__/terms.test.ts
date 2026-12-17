import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { EMBEDDED_TERMS } from "../terms.ts";

test("the embedded hash is the SHA-256 of the embedded text", () => {
  assert.ok(EMBEDDED_TERMS.text.length > 0);
  assert.equal(createHash("sha256").update(EMBEDDED_TERMS.text, "utf8").digest("hex"), EMBEDDED_TERMS.hash);
});
