import { test } from "node:test";
import assert from "node:assert/strict";
import { hashtagFromQuery, peopleQueryFrom } from "../search-query.ts";

test("hashtagFromQuery", () => {
  assert.equal(hashtagFromQuery("ali"), "ali");
  assert.equal(hashtagFromQuery("#GnoLand"), "gnoland");
  assert.equal(hashtagFromQuery("  #gno_dev "), "gno_dev");
  assert.equal(hashtagFromQuery("été"), "été");
  for (const q of ["", "   ", "#", "#123", "two words", "a#b"]) {
    assert.equal(hashtagFromQuery(q), undefined, `query ${JSON.stringify(q)}`);
  }
});

test("peopleQueryFrom", () => {
  assert.equal(peopleQueryFrom(" ali "), "ali");
  for (const q of ["", "   ", "#gno", "#"]) {
    assert.equal(peopleQueryFrom(q), undefined, `query ${JSON.stringify(q)}`);
  }
});
