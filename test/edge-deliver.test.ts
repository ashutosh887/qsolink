// Edge cases for EMAIL delivery and the reply MCP server: header injection through addresses, subjects and bodies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type AddressInfo } from "node:net";
import { spawn } from "node:child_process";
import { deliverEmail, isAddress, smtpSend } from "../src/deliver.ts";

// A tiny SMTP server that records every line it receives.
function fakeSmtp(): Promise<{ port: number; lines: string[]; close: () => void }> {
  return new Promise((resolve) => {
    const lines: string[] = [];
    const server = createServer((sock) => {
      sock.setEncoding("utf8");
      sock.write("220 hi\r\n");
      let buf = "";
      let inData = false;
      sock.on("data", (d: string) => {
        buf += d;
        let nl: number;
        while ((nl = buf.indexOf("\r\n")) >= 0) {
          const l = buf.slice(0, nl);
          buf = buf.slice(nl + 2);
          lines.push(l);
          if (inData) { if (l === ".") { inData = false; sock.write("250 ok\r\n"); } continue; }
          if (l === "DATA") { inData = true; sock.write("354 go\r\n"); }
          else if (l === "QUIT") sock.write("221 bye\r\n");
          else sock.write("250 ok\r\n");
        }
      });
    });
    server.listen(0, "127.0.0.1", () => resolve({ port: (server.address() as AddressInfo).port, lines, close: () => server.close() }));
  });
}

const attacks = [
  "a@b.org>\r\nBcc: evil@x.org\r\nX:",
  "a@b.org>",
  "<a@b.org>",
  "a@b.org\nBcc: evil@x.org",
  "a b@c.org",
  "a@b.org, c@d.org",
  "a@b",
  "",
  "@b.org",
  "a@b.org\u2028Bcc: x@y.org",
];

test("isAddress accepts plain addresses and refuses every injection attempt", () => {
  for (const ok of ["a@b.org", "ops@example.org", "first.last+tag@mail.example.co.uk"]) assert.ok(isAddress(ok), ok);
  for (const bad of attacks) assert.equal(isAddress(bad), false, JSON.stringify(bad));
});

test("smtpSend never writes an injected recipient or header", async () => {
  const s = await fakeSmtp();
  try {
    for (const to of attacks) {
      await assert.rejects(smtpSend({ host: "127.0.0.1", port: s.port, from: "k1abc@qsolink.local", to, subject: "S", body: "B" }), /bad address/);
    }
    await assert.rejects(smtpSend({ host: "127.0.0.1", port: s.port, from: "x@y.org>\r\nBcc: e@x.org", to: "a@b.org", subject: "S", body: "B" }), /bad address/);
    assert.equal(s.lines.length, 0, "nothing reached the server");
  } finally { s.close(); }
});

test("a subject and body with CR, LF or line separators stay on one line", async () => {
  const s = await fakeSmtp();
  try {
    await smtpSend({ host: "127.0.0.1", port: s.port, from: "k1abc@qsolink.local", to: "a@b.org", subject: "HI\r\nBcc: evil@x.org", body: "A\r\nBcc: evil@x.org\u2028B" });
    assert.ok(!s.lines.some((l) => /^Bcc:/i.test(l)), s.lines.join("|"));
    assert.ok(s.lines.some((l) => l === "RCPT TO:<a@b.org>"));
  } finally { s.close(); }
});

test("deliverEmail refuses a bad address even when no SMTP host is set, so the reply never echoes it", async () => {
  for (const to of attacks) await assert.rejects(deliverEmail(to, "S", "B", {}), /bad address/);
  assert.match(await deliverEmail("ops@example.org", "S", "B", {}), /^QUEUED EMAIL TO ops@example.org/);
});

function callTool(args: object, env: Record<string, string>): Promise<any[]> {
  return new Promise((resolve) => {
    const p = spawn("node", ["--experimental-strip-types", "mcp/reply.mjs"], { env: { ...process.env, ...env } });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.on("close", () => resolve(out.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l))));
    const calls = [
      { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "send_email", arguments: args } },
    ];
    p.stdin.end(calls.map((c) => JSON.stringify(c)).join("\n") + "\n");
  });
}

test("send_email on the MCP path refuses a model-supplied address with a header in it", async () => {
  const s = await fakeSmtp();
  try {
    const res = await callTool({ to: "a@b.org>\r\nBcc: evil@x.org\r\nX:", subject: "S", body: "B" }, { QSOLINK_SMTP_HOST: "127.0.0.1", QSOLINK_SMTP_PORT: String(s.port), QSOLINK_CALLSIGN: "K1ABC" });
    assert.equal(res[1].result.isError, true);
    assert.match(res[1].result.content[0].text, /bad address/);
    assert.equal(s.lines.length, 0);
  } finally { s.close(); }
});

test("send_email on the MCP path strips line breaks from the subject", async () => {
  const s = await fakeSmtp();
  try {
    const res = await callTool({ to: "a@b.org", subject: "HI\r\nBcc: evil@x.org", body: "B" }, { QSOLINK_SMTP_HOST: "127.0.0.1", QSOLINK_SMTP_PORT: String(s.port), QSOLINK_CALLSIGN: "K1ABC" });
    assert.match(res[1].result.content[0].text, /^SENT EMAIL TO a@b.org/);
    assert.ok(!s.lines.some((l) => /^Bcc:/i.test(l)));
  } finally { s.close(); }
});
