import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, type World } from "../world.ts";
import { createDemoStore } from "../store.ts";
import { STEPS, type GuideEvent } from "../guide/steps.ts";
import { demoPushState } from "../push.ts";

const REALM = "gno.land/r/berty/social";

const setup = () => {
  const cancelled: World[] = [];
  const pending: (() => void)[] = [];
  const worlds: World[] = [];
  const store = createDemoStore(() => {
    const w: World = createWorld({
      now: () => new Date("2026-12-03T12:00:00Z"),
      scheduler: { after: (_, f) => void pending.push(f), cancelAll: () => void cancelled.push(w) },
      realm: REALM,
    });
    worlds.push(w);
    return w;
  });
  return { store, cancelled, worlds, pending };
};

const user = { name: "test1", bech32: "g1x", address: new Uint8Array(20) } as any;

test("enter starts the guide on a fresh world", () => {
  const { store, worlds } = setup();
  const epoch = store.get().epoch;
  store.enter(undefined);
  const s = store.get();
  assert.equal(s.on, true);
  assert.equal(s.guideStep, 0);
  assert.equal(s.epoch, epoch + 1);
  assert.equal(s.world, worlds[0]);
  assert.equal(s.pushChoice, undefined);
});

test("next walks the 9 steps then ends", () => {
  const { store } = setup();
  store.enter(undefined);
  for (let i = 1; i < 9; i++) {
    store.next();
    assert.equal(store.get().guideStep, i);
  }
  store.next();
  assert.equal(store.get().guideStep, null);
  assert.equal(store.get().on, true);
});

test("emit advances only on the awaited event", () => {
  const { store } = setup();
  store.enter(undefined);
  store.emit("post.posted");
  assert.equal(store.get().guideStep, 0);
  store.next();
  store.next();
  store.next(); // step 4 (index 3) waits for post.posted
  assert.equal(store.get().guideStep, 3);
  store.emit("post.gnoded");
  assert.equal(store.get().guideStep, 3);
  store.emit("post.posted");
  assert.equal(store.get().guideStep, 4);
});

test("emit is a no-op outside demo", () => {
  const { store } = setup();
  store.emit("post.gnoded");
  assert.equal(store.get().guideStep, null);
  assert.equal(store.get().on, false);
});

test("closeGuide keeps the demo on", () => {
  const { store } = setup();
  store.enter(undefined);
  store.closeGuide();
  assert.equal(store.get().guideStep, null);
  assert.equal(store.get().on, true);
});

test("back returns to the previous step, not before the first, not when closed", () => {
  const { store } = setup();
  store.enter(undefined);
  store.next();
  store.next();
  store.next();
  store.back();
  assert.equal(store.get().guideStep, 2);
  store.back();
  store.back();
  store.back();
  assert.equal(store.get().guideStep, 0);
  store.closeGuide();
  store.back();
  assert.equal(store.get().guideStep, null);
});

test("leave and restart dispose the world", () => {
  const { store, cancelled, worlds } = setup();
  store.enter(undefined);
  const first = store.get().world!;
  first.apply({ packagePath: REALM, fnc: "PostMessage", args: [["body", "hi"]] }, first.me);
  store.setPushChoice("on");
  store.showBanner({ from: "maya_lin", body: "x", thread: { address: first.me, threadId: 1 } });
  const epoch = store.get().epoch;

  store.restart();
  assert.deepEqual(cancelled, [first]);
  assert.equal(store.get().on, true);
  assert.notEqual(store.get().world, first);
  assert.equal(store.get().world, worlds[1]);
  assert.equal(store.get().epoch, epoch + 1);
  assert.equal(store.get().guideStep, 0);
  assert.equal(store.get().pushChoice, undefined);
  assert.equal(store.get().banner, undefined);

  store.leave();
  assert.deepEqual(cancelled, [first, worlds[1]]);
  assert.equal(store.get().on, false);
  assert.equal(store.get().world, undefined);
  assert.equal(store.get().epoch, epoch + 2);
  assert.equal(store.get().guideStep, null);
});

test("restart is a no-op outside demo", () => {
  const { store, worlds } = setup();
  store.restart();
  assert.equal(worlds.length, 0);
  assert.equal(store.get().on, false);
});

test("previous is handed back once", () => {
  const { store } = setup();
  const previous = { account: user, guest: false };
  store.enter(previous);
  assert.equal(store.takePrevious(), undefined); // not while in demo
  store.leave();
  assert.equal(store.takePrevious(), previous);
  assert.equal(store.takePrevious(), undefined);
});

test("subscribers hear every change", () => {
  const { store } = setup();
  let calls = 0;
  const off = store.subscribe(() => calls++);
  store.enter(undefined);
  store.next();
  off();
  store.next();
  assert.equal(calls, 2);
});

test("demoPushState", () => {
  assert.equal(demoPushState(undefined), "off");
  assert.equal(demoPushState("off"), "off");
  assert.equal(demoPushState("on"), "on");
});

test("steps are well formed", () => {
  const events: GuideEvent[] = [
    "post.gnoded",
    "thread.replied",
    "post.posted",
    "reply.opened",
    "account.followed",
    "hashtag.opened",
  ];
  assert.equal(STEPS.length, 9);
  for (const s of STEPS) if (s.waitFor) assert.ok(events.includes(s.waitFor), s.waitFor);
  assert.deepEqual(STEPS[0].targets, []);
  for (const s of STEPS) for (const id of Object.keys(s.targetBodies ?? {})) assert.ok(s.targets.includes(id), id);
  assert.deepEqual(
    STEPS.map((s) => s.waitFor ?? null),
    [null, "post.gnoded", "thread.replied", "post.posted", "reply.opened", "account.followed", "hashtag.opened", null, null]
  );
});

test("the scripted reply waits for the opt-in's answer", () => {
  const { store } = setup();
  store.enter(undefined);
  const banner = { from: "maya_lin", body: "hi", thread: { address: "g1me", threadId: 1 } };
  store.replied(banner);
  assert.equal(store.get().banner, undefined);
  store.setPushChoice("on");
  assert.deepEqual(store.get().banner, banner);
});

test("closing the opt-in without answering is Not now, and drops the waiting reply", () => {
  const { store } = setup();
  store.enter(undefined);
  store.replied({ from: "maya_lin", body: "hi", thread: { address: "g1me", threadId: 1 } });
  store.offerClosed();
  assert.equal(store.get().pushChoice, "off");
  store.setPushChoice("on");
  assert.equal(store.get().banner, undefined);
});

test("closing the opt-in keeps an answer already given", () => {
  const { store } = setup();
  store.enter(undefined);
  store.setPushChoice("on");
  store.offerClosed();
  assert.equal(store.get().pushChoice, "on");
  const banner = { from: "maya_lin", body: "hi", thread: { address: "g1me", threadId: 1 } };
  store.replied(banner);
  assert.deepEqual(store.get().banner, banner);
});

test("step 8 points at the follower counts", () => {
  assert.equal(STEPS[7].targets[0], "profile.counts");
});
