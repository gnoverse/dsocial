import { test } from "node:test";
import assert from "node:assert/strict";
import { bandRoom, hidesBandOnIos } from "../band.ts";

test("the band hides on every iOS modal sheet, the followers' and following's included", () => {
  for (const p of ["/post", "/repost", "/push-notifications", "/account/following", "/account/followers"])
    assert.equal(hidesBandOnIos(p), true, p);
});

test("the band stays on full screens, the thread and a hashtag named like a sheet included", () => {
  for (const p of ["/home/feed", "/post/[post_id]", "/post/12", "/account", "/hashtag/post", "/home/profile"])
    assert.equal(hidesBandOnIos(p), false, p);
});

test("the room kept for the band: none where it is not drawn, so a sheet's content stays where it was laid out", () => {
  assert.equal(bandRoom({ on: true, ios: true, pathname: "/home/feed" }, 20), 20);
  assert.equal(bandRoom({ on: true, ios: true, pathname: "/post" }, 20), 0);
  assert.equal(bandRoom({ on: true, ios: false, pathname: "/post" }, 20), 20);
  assert.equal(bandRoom({ on: false, ios: true, pathname: "/home/feed" }, 20), 0);
});
