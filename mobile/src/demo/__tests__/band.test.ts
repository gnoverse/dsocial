import { test } from "node:test";
import assert from "node:assert/strict";
import { hidesBandOnIos } from "../band.ts";

test("the band hides on every iOS modal sheet, the followers' and following's included", () => {
  for (const p of ["/post", "/repost", "/push-notifications", "/account/following", "/account/followers"])
    assert.equal(hidesBandOnIos(p), true, p);
});

test("the band stays on full screens, the thread and a hashtag named like a sheet included", () => {
  for (const p of ["/home/feed", "/post/[post_id]", "/post/12", "/account", "/hashtag/post", "/home/profile"])
    assert.equal(hidesBandOnIos(p), false, p);
});
