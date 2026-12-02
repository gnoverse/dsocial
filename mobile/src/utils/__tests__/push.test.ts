import { test } from "node:test";
import assert from "node:assert/strict";
import { permissionMatters, pushState, shouldOfferPush, threadOfNotification, type PushInputs } from "../push.ts";

const granted = { status: "granted", canAskAgain: true } as const;
const undetermined = { status: "undetermined", canAskAgain: true } as const;
const denied = { status: "denied", canAskAgain: true } as const;
const blocked = { status: "denied", canAskAgain: false } as const;

const base: PushInputs = { isDevice: true, hasService: true, guest: false, choice: undefined, permission: undetermined };

test("pushState", () => {
  assert.equal(pushState({ ...base, isDevice: false }), "simulator");
  // A guest or a network without a service: nothing to show, even on a simulator.
  assert.equal(pushState({ ...base, isDevice: false, hasService: false }), "unavailable");
  assert.equal(pushState({ ...base, isDevice: false, guest: true }), "unavailable");
  assert.equal(pushState({ ...base, hasService: false }), "unavailable");
  assert.equal(pushState({ ...base, guest: true }), "unavailable");
  assert.equal(pushState({ ...base, permission: blocked }), "blocked");
  assert.equal(pushState({ ...base, choice: "on", permission: blocked }), "blocked");
  assert.equal(pushState({ ...base, choice: "on", permission: granted }), "on");
  assert.equal(pushState({ ...base, choice: "off", permission: granted }), "off");
  assert.equal(pushState({ ...base, choice: undefined, permission: granted }), "off");
  // The permission was taken back in the OS settings: off, and asking again is possible.
  assert.equal(pushState({ ...base, choice: "on", permission: denied }), "off");
  assert.equal(pushState(base), "off");
});

test("shouldOfferPush only when never asked and the permission is undecided", () => {
  assert.equal(shouldOfferPush(base), true);
  assert.equal(shouldOfferPush({ ...base, choice: "off" }), false);
  assert.equal(shouldOfferPush({ ...base, choice: "on" }), false);
  assert.equal(shouldOfferPush({ ...base, permission: granted }), false);
  assert.equal(shouldOfferPush({ ...base, permission: denied }), false);
  assert.equal(shouldOfferPush({ ...base, isDevice: false }), false);
  assert.equal(shouldOfferPush({ ...base, guest: true }), false);
  assert.equal(shouldOfferPush({ ...base, hasService: false }), false);
});

test("permissionMatters only on a device, with a service, signed in", () => {
  assert.equal(permissionMatters(base), true);
  assert.equal(permissionMatters({ ...base, isDevice: false }), false);
  assert.equal(permissionMatters({ ...base, hasService: false }), false);
  assert.equal(permissionMatters({ ...base, guest: true }), false);
});

test("when the permission doesn't matter, no decision depends on it", () => {
  for (const isDevice of [true, false])
    for (const hasService of [true, false])
      for (const guest of [true, false])
        for (const choice of ["on", "off", undefined] as const) {
          const inputs = { isDevice, hasService, guest, choice };
          if (permissionMatters(inputs)) continue;
          for (const permission of [granted, undetermined, denied, blocked]) {
            assert.equal(pushState({ ...inputs, permission }), pushState({ ...inputs, permission: undetermined }));
            assert.equal(shouldOfferPush({ ...inputs, permission }), shouldOfferPush({ ...inputs, permission: undetermined }));
          }
        }
});

test("threadOfNotification", () => {
  const address = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";
  assert.deepEqual(threadOfNotification({ UserPostAddr: address, ThreadID: "5", PostID: "7", NewPostID: "9" }), {
    address,
    threadId: 5,
  });
  assert.equal(threadOfNotification(undefined), undefined);
  assert.equal(threadOfNotification({}), undefined);
  assert.equal(threadOfNotification({ UserPostAddr: address, ThreadID: "x" }), undefined);
  assert.equal(threadOfNotification({ UserPostAddr: address, ThreadID: "0" }), undefined);
  assert.equal(threadOfNotification({ UserPostAddr: '") + evil("', ThreadID: "5" }), undefined);
});
