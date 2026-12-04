import { test } from "node:test";
import assert from "node:assert/strict";
import { isRoutePost, postRoute } from "../post-route.ts";

const post = { id: 7, user_posts_addr: "g1alice" };

test("postRoute: the post's id and the owner of its thread", () => {
  assert.deepEqual(postRoute(post), { pathname: "/post/[post_id]", params: { post_id: "7", address: "g1alice" } });
});

test("isRoutePost: the opened post is the one the route names", () => {
  assert.equal(isRoutePost({ post_id: "7", address: "g1alice" }, post), true);
  // A reply opened above this screen: it is not this screen's post.
  assert.equal(isRoutePost({ post_id: "7", address: "g1alice" }, { id: 8, user_posts_addr: "g1alice" }), false);
  assert.equal(isRoutePost({ post_id: "7", address: "g1alice" }, { id: 7, user_posts_addr: "g1bob" }), false);
  // A route that names no post takes the opened one.
  assert.equal(isRoutePost({}, post), true);
  assert.equal(isRoutePost({ post_id: "7" }, post), true);
});
