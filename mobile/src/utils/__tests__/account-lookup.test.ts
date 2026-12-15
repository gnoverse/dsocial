import assert from "node:assert/strict";
import { test } from "node:test";
import { lookUpAccount, type AccountLookups } from "../account-lookup.ts";

const ADDR = "g1qynsu9dwj9lq0m5fkje7jh6qy3md80ztqnshhm";

const lookups = (over: Partial<AccountLookups> = {}): AccountLookups => ({
  byName: async (name) => (name === "alice" ? { name: "alice", bech32: "g1alice" } : undefined),
  byAddress: async () => undefined,
  known: async () => true,
  hidden: async () => false,
  ...over,
});

test("a name is looked up by name", async () => {
  assert.deepEqual(await lookUpAccount("alice", lookups()), { name: "alice", bech32: "g1alice" });
  assert.equal(await lookUpAccount("bob", lookups()), undefined);
});

test("an account without a name, known to the realm, opens by its address", async () => {
  assert.deepEqual(await lookUpAccount(ADDR, lookups()), { name: ADDR, bech32: ADDR });
});

test("an address whose account registered a name since gets that name", async () => {
  const named = { name: "nym-berty000", bech32: ADDR };
  assert.deepEqual(await lookUpAccount(ADDR, lookups({ byAddress: async () => named })), named);
});

test("an address the realm doesn't know, or a hidden account, is not found", async () => {
  assert.equal(await lookUpAccount(ADDR, lookups({ known: async () => false })), undefined);
  assert.equal(await lookUpAccount(ADDR, lookups({ hidden: async () => true })), undefined);
});

test("one's own account opens before any post or follow, unless hidden", async () => {
  const unknown = lookups({ known: async () => false });
  assert.deepEqual(await lookUpAccount(ADDR, unknown, ADDR), { name: ADDR, bech32: ADDR });
  // Someone else's address is still not found.
  assert.equal(await lookUpAccount(ADDR, unknown, "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"), undefined);
  assert.equal(await lookUpAccount(ADDR, lookups({ known: async () => false, hidden: async () => true }), ADDR), undefined);
});

test("something that only looks like an address is a name", async () => {
  let asked = "";
  await lookUpAccount("g1notanaddress", lookups({ byName: async (n) => void (asked = n) }));
  assert.equal(asked, "g1notanaddress");
});
