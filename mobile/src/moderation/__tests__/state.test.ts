import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { activeBan, banMessage, describeRefusal, mustAcceptTerms, parseModerationState } from "../state.ts";

const base = parseModerationState({});
const timed = { ...base, banned: true, banUntil: "2026-12-09T10:00:00Z", banReason: "spam" };

describe("moderation state", () => {
  it("parses the realm's JSON", () => {
    const s = parseModerationState({
      accepted: true,
      terms_enabled: true,
      banned: true,
      ban_permanent: false,
      ban_until: "2026-12-09T10:00:00Z",
      ban_reason: "spam",
      blocks: ["g1a"],
      muted: ["cat"],
      reported: ["account:g1b"],
      account_hidden: true,
    });
    assert.deepEqual(s, {
      accepted: true,
      termsEnabled: true,
      banned: true,
      banPermanent: false,
      banUntil: "2026-12-09T10:00:00Z",
      banReason: "spam",
      blocks: ["g1a"],
      muted: ["cat"],
      reported: ["account:g1b"],
      accountHidden: true,
    });
  });

  it("terms", () => {
    assert.equal(mustAcceptTerms({ ...base, termsEnabled: true, accepted: false }), true);
    assert.equal(mustAcceptTerms({ ...base, termsEnabled: true, accepted: true }), false);
    assert.equal(mustAcceptTerms({ ...base, termsEnabled: false, accepted: false }), false);
  });

  it("a ban ends at its time", () => {
    assert.ok(activeBan(timed, new Date("2026-12-09T09:59:59Z")));
    assert.equal(activeBan(timed, new Date("2026-12-09T10:00:00Z")), undefined);
    const perm = { ...base, banned: true, banPermanent: true };
    assert.equal(activeBan(perm, new Date("2099-01-01T00:00:00Z"))?.permanent, true);
    assert.equal(activeBan({ ...timed, banned: false }, new Date("2026-12-09T09:59:59Z")), undefined);
  });

  it("ban message", () => {
    const perm = activeBan({ ...base, banned: true, banPermanent: true, banReason: "spam" }, new Date())!;
    const m = banMessage(perm);
    assert.match(m, /permanently/);
    assert.match(m, /Spam or scam/);
    assert.match(banMessage(activeBan(timed, new Date("2026-12-08T00:00:00Z"))!), /until/);
  });

  it("refusals", () => {
    const p = "The chain rejected the transaction: ";
    assert.match(describeRefusal(p + "terms of use not accepted")!, /terms/);
    assert.match(describeRefusal(p + "banned until 2026-12-09T10:00:00Z")!, /banned until/);
    assert.match(describeRefusal(p + "banned permanently")!, /permanently/);
    assert.equal(describeRefusal(p + "blocked by the author"), "The author has blocked you.");
    assert.equal(describeRefusal(p + "post is hidden"), "This post was hidden by moderation.");
    assert.equal(describeRefusal(p + "account is hidden"), "This account was hidden by moderation.");
    assert.equal(
      describeRefusal(p + "moderation: word is longer than 50 bytes"),
      "The chain replied: Word is longer than 50 bytes.",
    );
    const long = describeRefusal(p + "moderation: " + "x".repeat(500))!;
    assert.ok(long.startsWith("The chain replied: X"), long);
    assert.ok(long.length <= "The chain replied: ".length + 200, String(long.length));
    assert.ok(long.endsWith("…"), long);
    assert.equal(
      describeRefusal(p + "moderation: hash does not match the current terms"),
      "The terms of use changed. Read them again and accept.",
    );
    assert.equal(describeRefusal("something else"), undefined);
  });
});
