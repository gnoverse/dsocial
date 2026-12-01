import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidRealm } from "../realm-path.ts";

test("isValidRealm accepts realm paths", () => {
  assert.equal(isValidRealm("gno.land/r/berty/social"), true);
  assert.equal(isValidRealm("gno.land/r/nym-berty000/social"), true);
  assert.equal(isValidRealm("gno.land/r/g1qynsu9dwj9lq0m5fkje7jh6qy3md80ztqnshhm/social/v1"), true);
});

test("isValidRealm rejects other paths", () => {
  assert.equal(isValidRealm(""), false);
  assert.equal(isValidRealm("gno.land/p/berty/social"), false); // a package, not a realm
  assert.equal(isValidRealm("gno.land/r"), false);
  assert.equal(isValidRealm("gno.land/r/Berty/social"), false);
  assert.equal(isValidRealm("https://gno.land/r/berty/social"), false);
  assert.equal(isValidRealm("gno.land/r/berty/social/"), false);
  assert.equal(isValidRealm("r/berty/social"), false);
});
