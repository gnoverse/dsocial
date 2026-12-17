import { test } from "node:test";
import assert from "node:assert/strict";
import { reportEmailUrl, type ReportTarget } from "../report-email.ts";

const realm = "gno.land/r/nym-berty000/social";
const onyx = { label: "Onyx", chainId: "onyx-1", realm, gnoweb: "https://onyx.testnets.gno.land" };
const reply: ReportTarget = { kind: "post", userPostsAddr: "g1a", threadId: 3, postId: 7, authorName: "alice" };

const parse = (url: string) => {
  assert.ok(url.startsWith("mailto:contact@berty.tech?subject="), url);
  const [subject, body] = url
    .slice("mailto:contact@berty.tech?".length)
    .split("&")
    .map((p) => decodeURIComponent(p.slice(p.indexOf("=") + 1)));
  return { subject, body };
};

test("post with gnoweb", () => {
  const { subject, body } = parse(reportEmailUrl({ target: reply, reason: "other", comment: "Bad stuff", network: onyx }));
  assert.equal(subject, "dSocial report: Other");
  assert.ok(body.includes("https://onyx.testnets.gno.land/r/nym-berty000/social:g1a/3/7"));
  assert.ok(body.includes("Network: Onyx (onyx-1)"));
  assert.ok(body.includes("Reason: Other"));
  assert.ok(body.includes("Bad stuff"));
});

test("thread link", () => {
  const t: ReportTarget = { ...reply, postId: 3 };
  const { body } = parse(reportEmailUrl({ target: t, reason: "spam", comment: "", network: onyx }));
  assert.ok(body.includes("Post: https://onyx.testnets.gno.land/r/nym-berty000/social:g1a/3\n"));
});

test("no gnoweb", () => {
  const { body } = parse(reportEmailUrl({ target: reply, reason: "hate", comment: "", network: { ...onyx, gnoweb: "" } }));
  assert.ok(body.includes(`Post: ${realm}:g1a/3/7`));
  assert.ok(body.includes("Network: Onyx (onyx-1)"));
});

test("account", () => {
  const t: ReportTarget = { kind: "account", address: "g1b", name: "bob" };
  const { body } = parse(reportEmailUrl({ target: t, reason: "spam", comment: "", network: onyx }));
  assert.ok(body.includes("Account: https://onyx.testnets.gno.land/r/nym-berty000/social:g1b"));
});

test("encoding", () => {
  const comment = "a & b? \nété";
  const { body } = parse(reportEmailUrl({ target: reply, reason: "other", comment, network: onyx }));
  assert.ok(body.endsWith("\n\n" + comment));
});
