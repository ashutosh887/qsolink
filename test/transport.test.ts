// Tests for the simulated 300-baud link.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ThrottledLink, airtimeMs } from "../src/transport.ts";

test("300 baud carries 30 bytes a second", () => {
  assert.equal(airtimeMs(30, 300), 1000);
  assert.equal(airtimeMs(256, 300), 8533);
});

test("clean link delivers the payload", async () => {
  const r = await new ThrottledLink().send("WX:97035");
  assert.equal(r.status, "delivered");
});

test("full drop rate drops everything", async () => {
  const r = await new ThrottledLink({ dropRate: 1 }).send("WX:97035");
  assert.equal(r.status, "dropped");
});

test("full fade rate cuts to a strict prefix", async () => {
  const r = await new ThrottledLink({ fadeRate: 1 }).send("WX:97035");
  assert.equal(r.status, "cut");
  if (r.status === "cut") assert.ok("WX:97035".startsWith(r.payload) && r.payload.length < 8);
});

test("same seed gives the same outcomes", async () => {
  const run = async () => {
    const l = new ThrottledLink({ seed: 7, dropRate: 0.3, fadeRate: 0.3 });
    const out: string[] = [];
    for (let i = 0; i < 20; i++) out.push((await l.send("HFAsk:TEST QUESTION")).status);
    return out;
  };
  assert.deepEqual(await run(), await run());
});

test("per-byte fading cuts long transmissions more often than short ones", async () => {
  const rate = async (payload: string) => {
    let cuts = 0;
    for (let seed = 1; seed <= 2000; seed++) {
      if ((await new ThrottledLink({ seed, fadePerByte: 0.001 }).send(payload)).status === "cut") cuts++;
    }
    return cuts / 2000;
  };
  const short = await rate("x".repeat(30));
  const long = await rate("x".repeat(500));
  assert.ok(long > short * 5, `short ${short} long ${long}`);
});
