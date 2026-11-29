// Tests for QSOLINK_TRANSPORT=kiss in the server, the CLI and createRadio, using a fake TCP TNC.
import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import type { AddressInfo } from "node:net";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "../src/server.ts";
import { directAgent } from "../src/agents.ts";
import { KissDecoder, KissTransport, parseUiFrame, fmtCall } from "../src/kiss.ts";
import { ThrottledLink, createRadio } from "../src/transport.ts";

const CS = "K1ABC";
const run = promisify(execFile);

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

async function listen(s: ReturnType<typeof createServer>): Promise<string> {
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
}

const key = (base: string, line: string) =>
  fetch(base + "/api/key", { method: "POST", body: JSON.stringify({ line, seed: 1 }) }).then((r) => r.json() as Promise<Record<string, unknown>>);

test("server sends the signed reply as one KISS frame and still returns it", async () => {
  const tnc = await fakeTnc();
  const radio = new KissTransport({ port: tnc.port, callsign: CS });
  const server = createServer({ agent: directAgent, callsign: CS, radio, rateLimit: 1000, dropRate: 0, fadeRate: 0 });
  const base = await listen(server);
  try {
    const body = await key(base, "MSG:W1AW:ALL SAFE");
    assert.equal(body.status, "ok");
    assert.equal(body.radio, "sent");
    await tnc.wait(1);
    assert.equal(tnc.frames.length, 1);
    const f = parseUiFrame(tnc.frames[0]);
    assert.equal(fmtCall(f.src), CS);
    assert.equal(new TextDecoder().decode(f.info), body.reply);
    assert.ok((body.reply as string).endsWith(CS));
  } finally {
    server.close();
    radio.close();
    tnc.close();
  }
});

test("a radio failure is reported and the reply still comes back", async () => {
  const radio = new KissTransport({ port: 1, callsign: CS, connectTimeoutMs: 300 });
  const server = createServer({ agent: directAgent, callsign: CS, radio, rateLimit: 1000, dropRate: 0, fadeRate: 0 });
  const base = await listen(server);
  try {
    const body = await key(base, "MSG:W1AW:ALL SAFE");
    assert.equal(body.radio, "failed");
    assert.ok((body.reply as string).endsWith(CS));
  } finally {
    server.close();
  }
});

test("default path has no radio field and opens no socket", async () => {
  const server = createServer({ agent: directAgent, callsign: CS, radio: null, rateLimit: 1000, dropRate: 0, fadeRate: 0 });
  const base = await listen(server);
  try {
    const body = await key(base, "MSG:W1AW:ALL SAFE");
    assert.equal(body.status, "ok");
    assert.equal("radio" in body, false);
  } finally {
    server.close();
  }
});

test("createRadio is null unless kiss, and the simulated link stays the default", () => {
  assert.equal(createRadio({}), null);
  assert.equal(createRadio({ QSOLINK_TRANSPORT: "sim" }), null);
  assert.ok(new ThrottledLink() instanceof ThrottledLink);
});

test("createRadio refuses kiss without a licensed callsign", () => {
  for (const callsign of [undefined, "", "N0CALL"]) {
    assert.throws(() => createRadio({ QSOLINK_TRANSPORT: "kiss", QSOLINK_CALLSIGN: callsign }), /97\.119/);
  }
  const r = createRadio({ QSOLINK_TRANSPORT: "kiss", QSOLINK_CALLSIGN: "W1AW" });
  assert.ok(r instanceof KissTransport);
  r?.close();
});

test("createRadio ignores kiss on Vercel and logs an error", () => {
  const errors: string[] = [];
  const orig = console.error;
  console.error = (m: string) => void errors.push(String(m));
  try {
    assert.equal(createRadio({ QSOLINK_TRANSPORT: "kiss", QSOLINK_CALLSIGN: "W1AW", VERCEL: "1" }), null);
    assert.equal(createRadio({ QSOLINK_TRANSPORT: "kiss", VERCEL: "1" }), null); // no callsign check needed: nothing is opened
  } finally {
    console.error = orig;
  }
  assert.equal(errors.length, 2);
  assert.match(errors[0], /Vercel/);
});

test("server refuses to start when kiss is configured without a callsign", () => {
  const prev = { t: process.env.QSOLINK_TRANSPORT, c: process.env.QSOLINK_CALLSIGN, v: process.env.VERCEL };
  process.env.QSOLINK_TRANSPORT = "kiss";
  process.env.QSOLINK_CALLSIGN = "N0CALL";
  delete process.env.VERCEL;
  try {
    assert.throws(() => createServer({ agent: directAgent }), /97\.119/);
  } finally {
    for (const [k, v] of [["QSOLINK_TRANSPORT", prev.t], ["QSOLINK_CALLSIGN", prev.c], ["VERCEL", prev.v]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("cli exits 1 with a clear message when kiss has no callsign", async () => {
  await assert.rejects(
    run(process.execPath, ["src/cli.ts", "MSG:W1AW:ALL SAFE", "--direct"], {
      env: { ...process.env, QSOLINK_TRANSPORT: "kiss", QSOLINK_CALLSIGN: "N0CALL", VERCEL: "" },
    }),
    (e: { code?: number; stderr?: string }) => e.code === 1 && /97\.119/.test(e.stderr ?? ""),
  );
});

test("cli sends the reply to a fake TNC as one frame and prints it", async () => {
  const tnc = await fakeTnc();
  try {
    const { stdout } = await run(process.execPath, ["src/cli.ts", "MSG:W1AW:ALL SAFE", "--direct"], {
      env: { ...process.env, QSOLINK_TRANSPORT: "kiss", QSOLINK_CALLSIGN: CS, QSOLINK_KISS_PORT: String(tnc.port), VERCEL: "" },
    });
    await tnc.wait(1);
    assert.equal(tnc.frames.length, 1);
    assert.equal(new TextDecoder().decode(parseUiFrame(tnc.frames[0]).info), stdout.trim());
  } finally {
    tnc.close();
  }
});
