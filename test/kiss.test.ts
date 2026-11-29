// Tests for the KISS/AX.25 transport: framing, addressing, budget, callsign guard, and a fake TCP TNC.
import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import fc from "fast-check";
import {
  FEND, FESC, KissDecoder, KissTransport, buildUiFrame, escapeKiss, fmtCall, isKeyableCallsign, kissFrame, parseUiFrame, unescapeKiss,
} from "../src/kiss.ts";
import { BUDGETS } from "../src/budget.ts";
import { ThrottledLink, createTransport } from "../src/transport.ts";

const bytes = fc.uint8Array({ maxLength: 600 });

test("escape then unescape returns any byte string", () => {
  fc.assert(fc.property(bytes, (b) => assert.deepEqual(unescapeKiss(escapeKiss(b)), b)));
});

test("escaped data never contains FEND", () => {
  fc.assert(fc.property(bytes, (b) => assert.ok(!escapeKiss(b).includes(FEND))));
});

test("FEND and FESC are escaped to the two-byte sequences", () => {
  assert.deepEqual([...escapeKiss(Uint8Array.of(FEND, FESC))], [0xdb, 0xdc, 0xdb, 0xdd]);
});

test("decoder recovers frames from arbitrary chunking", () => {
  fc.assert(
    fc.property(fc.array(fc.uint8Array({ minLength: 1, maxLength: 600 }), { maxLength: 4 }), fc.integer({ min: 1, max: 50 }), (bodies, step) => {
      const wire = Uint8Array.from(bodies.flatMap((b) => [...kissFrame(b)]));
      const dec = new KissDecoder();
      const got: Uint8Array[] = [];
      for (let i = 0; i < wire.length; i += step) got.push(...dec.push(wire.slice(i, i + step)));
      assert.deepEqual(got, bodies);
    }),
  );
});

test("AX.25 UI frame round-trips callsigns, SSID and info", () => {
  fc.assert(
    fc.property(
      fc.stringMatching(/^[A-Z][0-9][A-Z]{1,3}$/),
      fc.integer({ min: 0, max: 15 }),
      bytes,
      (call, ssid, info) => {
        const src = ssid ? `${call}-${ssid}` : call;
        const f = parseUiFrame(buildUiFrame("QSOLNK", src, info));
        assert.equal(fmtCall(f.src), src);
        assert.equal(fmtCall(f.dest), "QSOLNK");
        assert.deepEqual(f.info, info);
      },
    ),
  );
});

test("AX.25 address bytes are the shifted ASCII with the end bit on the source", () => {
  const f = buildUiFrame("QSOLNK", "W1AW", new Uint8Array());
  assert.equal(f[0], "Q".charCodeAt(0) << 1);
  assert.equal(f[7], "W".charCodeAt(0) << 1);
  assert.equal(f[13] & 1, 1);
  assert.equal(f[14], 0x03);
  assert.equal(f[15], 0xf0);
});

test("keyable callsigns need a digit and are not N0CALL", () => {
  assert.equal(isKeyableCallsign("W1AW"), true);
  assert.equal(isKeyableCallsign("w1aw-7"), true);
  assert.equal(isKeyableCallsign("N0CALL"), false);
  assert.equal(isKeyableCallsign(""), false);
  assert.equal(isKeyableCallsign(undefined), false);
  assert.equal(isKeyableCallsign("ABCD"), false);
});

test("constructor refuses to key without a licensed callsign", () => {
  assert.throws(() => new KissTransport({}), /97\.119/);
  assert.throws(() => new KissTransport({ callsign: "N0CALL" }), /97\.119/);
});

test("default transport is the simulated link, also when KISS has no callsign configured", () => {
  assert.ok(createTransport({}) instanceof ThrottledLink);
  assert.ok(createTransport({ QSOLINK_TRANSPORT: "sim" }) instanceof ThrottledLink);
  assert.throws(() => createTransport({ QSOLINK_TRANSPORT: "kiss" }), /97\.119/);
  assert.ok(createTransport({ QSOLINK_TRANSPORT: "kiss", QSOLINK_CALLSIGN: "W1AW" }) instanceof KissTransport);
});

// A fake TNC: a TCP server that decodes KISS frames.
async function fakeTnc() {
  const frames: Uint8Array[] = [];
  const dec = new KissDecoder();
  const server = net.createServer((s) => s.on("data", (d) => frames.push(...dec.push(d))));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as net.AddressInfo).port;
  const wait = async (n: number) => {
    for (let i = 0; i < 200 && frames.length < n; i++) await new Promise((r) => setTimeout(r, 5));
  };
  return { frames, port, wait, close: () => server.close() };
}

test("sends a reply as one AX.25 UI frame to a fake TNC", async () => {
  const tnc = await fakeTnc();
  const t = new KissTransport({ port: tnc.port, callsign: "W1AW" });
  try {
    const r = await t.send("WX:97035 52F CLEAR W1AW");
    assert.equal(r.status, "delivered");
    await tnc.wait(1);
    assert.equal(tnc.frames.length, 1);
    const f = parseUiFrame(tnc.frames[0]);
    assert.equal(fmtCall(f.src), "W1AW");
    assert.equal(new TextDecoder().decode(f.info), "WX:97035 52F CLEAR W1AW");
  } finally {
    t.close();
    tnc.close();
  }
});

test("queued sends arrive in order", async () => {
  const tnc = await fakeTnc();
  const t = new KissTransport({ port: tnc.port, callsign: "W1AW" });
  try {
    await Promise.all(["one W1AW", "two W1AW", "three W1AW"].map((p) => t.send(p)));
    await tnc.wait(3);
    assert.deepEqual(tnc.frames.map((f) => new TextDecoder().decode(parseUiFrame(f).info)), ["one W1AW", "two W1AW", "three W1AW"]);
  } finally {
    t.close();
    tnc.close();
  }
});

test("refuses a reply over the mode budget and writes nothing", async () => {
  const tnc = await fakeTnc();
  const t = new KissTransport({ port: tnc.port, callsign: "W1AW" });
  try {
    await assert.rejects(t.send("x".repeat(BUDGETS.hf300) + " W1AW"), /budget/);
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(tnc.frames.length, 0);
    const ok = await t.send("x".repeat(BUDGETS.hf300 - 5) + " W1AW"); // a refusal does not block the queue
    assert.equal(ok.status, "delivered");
  } finally {
    t.close();
    tnc.close();
  }
});

test("refuses a reply that is not signed with the callsign", async () => {
  const t = new KissTransport({ port: 1, callsign: "W1AW" });
  await assert.rejects(t.send("WX:97035 52F CLEAR"), /97\.119/);
});

test("frames carry at most the budget of info bytes", async () => {
  const tnc = await fakeTnc();
  const t = new KissTransport({ port: tnc.port, callsign: "W1AW", mode: "hf300" });
  let sent = 0;
  try {
    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: 400 }), async (s) => {
        const payload = `${s} W1AW`;
        const over = new TextEncoder().encode(payload).length > BUDGETS.hf300;
        if (over) return assert.rejects(t.send(payload), /budget/);
        sent++;
        await t.send(payload);
      }),
      { numRuns: 40 },
    );
    await tnc.wait(sent);
    assert.equal(tnc.frames.length, sent);
    for (const f of tnc.frames) assert.ok(parseUiFrame(f).info.length <= BUDGETS.hf300);
  } finally {
    t.close();
    tnc.close();
  }
});

test("connect failure rejects the send without throwing elsewhere", async () => {
  const t = new KissTransport({ port: 1, callsign: "W1AW", connectTimeoutMs: 500 });
  await assert.rejects(t.send("hi W1AW"));
});
