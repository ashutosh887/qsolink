// Kiro runtime path: the template hook hands PRI/FMT to the delivery tools, driven by a fake kiro-cli.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { kiroAgent } from "../src/agents.ts";
import { parse } from "../src/templates.ts";

const root = process.cwd();

// Stands in for kiro-cli: runs the real template hook, then the real reply server, as the model would,
// without passing precedence or format in the tool arguments.
function fakeKiro(dir: string): string {
  const bin = join(dir, "kiro-cli");
  writeFileSync(bin, `#!/usr/bin/env node
import { spawnSync } from "node:child_process";
const line = process.argv[process.argv.length - 1];
const hook = spawnSync("node", [".kiro/hooks/scripts/template.mjs"], { input: JSON.stringify({ prompt: line }), encoding: "utf8" });
if (!/^PARSED /.test(hook.stdout)) process.exit(0);
const m = JSON.parse(hook.stdout.slice(7, hook.stdout.indexOf("} ") + 1));
const calls = [
  { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
  { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "store_message", arguments: { callsign: m.callsign, text: m.text } } },
];
const r = spawnSync("node", ["mcp/reply.mjs"], { input: calls.map((c) => JSON.stringify(c)).join("\\n") + "\\n", encoding: "utf8" });
const ack = JSON.parse(r.stdout.trim().split("\\n")[1]).result.content[0].text;
const send = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "send_reply", arguments: { reply: ack + " N0CALL" } } };
spawnSync("node", ["mcp/reply.mjs"], { input: JSON.stringify(send) + "\\n", encoding: "utf8" });
`);
  chmodSync(bin, 0o755);
  return dir;
}

test("hook text carries PRECEDENCE and FORMAT", () => {
  const p = parse("MSG:W1AW:ALL SAFE PRI:WELFARE FMT:ICS213");
  assert.ok(p.ok && p.template === "MSG" && p.precedence === "WELFARE" && p.format === "ICS213");
});

test("kiroAgent delivers ICS213 and precedence through the hook file", async () => {
  const dir = mkdtempSync(join(tmpdir(), "qso-kiro-"));
  const mailbox = join(dir, "mailbox.jsonl");
  const saved = { PATH: process.env.PATH, QSOLINK_MAILBOX: process.env.QSOLINK_MAILBOX, QSOLINK_CALLSIGN: process.env.QSOLINK_CALLSIGN };
  process.env.PATH = `${fakeKiro(dir)}:${process.env.PATH}`;
  process.env.QSOLINK_MAILBOX = mailbox;
  process.env.QSOLINK_CALLSIGN = "N0CALL";
  try {
    const line = "MSG:W1AW:ALL SAFE PRI:WELFARE FMT:ICS213";
    const req = parse(line);
    assert.ok(req.ok);
    const reply = await kiroAgent({ cwd: root, timeoutMs: 20_000 })(req as never, line);
    assert.match(reply ?? "", /STORED MSG M1 FOR W1AW ICS213 NR1 WELFARE/);
    const entry = JSON.parse(readFileSync(mailbox, "utf8").trim());
    assert.match(entry.text, /ICS213/);
    assert.match(entry.text, /WELFARE/);
  } finally {
    for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
});
