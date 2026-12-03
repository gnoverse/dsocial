import { test } from "node:test";
import assert from "node:assert/strict";
import { createGenerationCache } from "../generation-cache.ts";

test("a value fetched before a clear is not kept", () => {
  const cache = createGenerationCache<string, number>();
  const before = cache.generation();
  cache.clear();
  cache.set("a", 1, before);
  assert.equal(cache.get("a"), undefined);
  cache.set("a", 2, cache.generation());
  assert.equal(cache.get("a"), 2);
  assert.equal(cache.has("a"), true);
});
