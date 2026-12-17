import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chooseTerms, createTermsGate } from "../terms.ts";

const embedded = { text: "# Terms", hash: "e1" };

describe("chooseTerms", () => {
  it("same hash, embedded copy, no fetch", async () => {
    let fetched = 0;
    const t = await chooseTerms(embedded, "e1", async () => {
      fetched++;
      return "other";
    });
    assert.equal(t, embedded);
    assert.equal(fetched, 0);
  });

  it("terms changed on chain", async () => {
    assert.deepEqual(await chooseTerms(embedded, "abc", async () => "new"), { text: "new", hash: "abc" });
  });

  it("enforcement off", async () => {
    let fetched = 0;
    const t = await chooseTerms(embedded, "", async () => {
      fetched++;
      return "other";
    });
    assert.equal(t, embedded);
    assert.equal(fetched, 0);
  });
});

describe("terms gate", () => {
  it("one sheet for two requests", async () => {
    const gate = createTermsGate();
    const heard: boolean[] = [];
    gate.subscribe(() => heard.push(gate.isOpen()));
    assert.equal(gate.isOpen(), false);
    const a = gate.request();
    const b = gate.request();
    assert.equal(gate.isOpen(), true);
    gate.answer(true);
    assert.deepEqual(await Promise.all([a, b]), [true, true]);
    assert.equal(gate.isOpen(), false);
    assert.deepEqual(heard, [true, false]);
  });

  it("cancel", async () => {
    const gate = createTermsGate();
    const a = gate.request();
    gate.answer(false);
    assert.equal(await a, false);
    assert.equal(gate.isOpen(), false);
    const b = gate.request();
    assert.equal(gate.isOpen(), true);
    gate.answer(true);
    assert.equal(await b, true);
  });

  it("an answer with no request does nothing", () => {
    const gate = createTermsGate();
    let heard = 0;
    gate.subscribe(() => heard++);
    gate.answer(true);
    assert.equal(gate.isOpen(), false);
    assert.equal(heard, 0);
  });

  it("unsubscribe stops the calls", () => {
    const gate = createTermsGate();
    let heard = 0;
    const off = gate.subscribe(() => heard++);
    off();
    gate.request();
    assert.equal(heard, 0);
  });
});
