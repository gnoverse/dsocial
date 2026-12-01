import { test } from "node:test";
import assert from "node:assert/strict";
import { orderReplies } from "../reply-order.ts";

const reply = (id: number, author: string, n_gnods = 0) => ({ id: String(id), user: { address: author }, n_gnods });
const ids = (replies: { id: string }[]) => replies.map((r) => Number(r.id));

test("the author's own replies first, oldest first: the thread reads on", () => {
  const replies = [reply(5, "bob"), reply(2, "carol", 9), reply(4, "alice"), reply(3, "bob")];
  assert.deepEqual(ids(orderReplies(replies, "bob")), [3, 5, 2, 4]);
});

test("then the others, the most gnodded first", () => {
  const replies = [reply(2, "carol", 1), reply(3, "dave", 4), reply(4, "erin", 2)];
  assert.deepEqual(ids(orderReplies(replies, "bob")), [3, 4, 2]);
});

test("equal gnods: oldest first", () => {
  const replies = [reply(7, "erin"), reply(3, "dave"), reply(5, "carol")];
  assert.deepEqual(ids(orderReplies(replies, "bob")), [3, 5, 7]);
});

test("ids compare as numbers, not strings", () => {
  const replies = [reply(10, "carol"), reply(9, "dave")];
  assert.deepEqual(ids(orderReplies(replies, "bob")), [9, 10]);
});

test("leaves its input alone", () => {
  const replies = [reply(2, "carol"), reply(1, "dave")];
  orderReplies(replies, "bob");
  assert.deepEqual(ids(replies), [2, 1]);
});
