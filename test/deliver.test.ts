// Tests for EMAIL delivery over SMTP and the MSG mailbox, alone and through the gateway.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type AddressInfo, type Server } from "node:net";
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { smtpSend, deliverEmail, deliverMessage, storeMessage, readMailbox } from "../src/deliver.ts";
import { handle } from "../src/gateway.ts";
import { directAgent } from "../src/agents.ts";
import { withinBudget, BUDGETS, type Mode } from "../src/budget.ts";

const CS = "K1ABC";

// A fake SMTP server that records each command and the DATA payload. `failAt` answers 550 to that command.
function fakeSmtp(failAt?: string): Promise<{ server: Server; port: number; commands: string[]; data: string[] }> {
  const commands: string[] = [];
  const data: string[] = [];
  const server = createServer((sock) => {
    sock.setEncoding("utf8");
    let buf = "";
    let inData = false;
    sock.write("220 fake ESMTP\r\n");
    sock.on("data", (chunk: string) => {
      buf += chunk;
      if (inData) {
        const end = buf.indexOf("\r\n.\r\n");
        if (end < 0) return;
        data.push(buf.slice(0, end));
        buf = buf.slice(end + 5);
        inData = false;
        sock.write("250 queued\r\n");
      }
      let nl: number;
      while (!inData && (nl = buf.indexOf("\r\n")) >= 0) {
        const cmd = buf.slice(0, nl);
        buf = buf.slice(nl + 2);
        commands.push(cmd);
        const verb = cmd.split(/[ :]/)[0];
        if (failAt && cmd.startsWith(failAt)) sock.write("550 no\r\n");
        else if (verb === "HELO") sock.write("250-fake\r\n250 ok\r\n");
        else if (verb === "DATA") { inData = true; sock.write("354 go\r\n"); }
        else if (verb === "QUIT") { sock.write("221 bye\r\n"); sock.end(); }
        else sock.write("250 ok\r\n");
      }
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () =>
    resolve({ server, port: (server.address() as AddressInfo).port, commands, data })));
}

test("smtpSend speaks the SMTP dialogue and delivers the message", async () => {
  const s = await fakeSmtp();
  try {
    await smtpSend({ host: "127.0.0.1", port: s.port, from: "k1abc@qsolink.local", to: "a@b.org", subject: "ALL SAFE", body: "AT SHELTER\nB\n.DONE" });
    assert.deepEqual(s.commands, ["HELO qsolink", "MAIL FROM:<k1abc@qsolink.local>", "RCPT TO:<a@b.org>", "DATA", "QUIT"]);
    assert.equal(s.data.length, 1);
    assert.match(s.data[0], /^From: <k1abc@qsolink\.local>\r\nTo: <a@b\.org>\r\nSubject: ALL SAFE\r\nDate: .+\r\n\r\nAT SHELTER B \.DONE$/);
  } finally {
    s.server.close();
  }
});

test("smtpSend dot-stuffs a body line that starts with a dot", async () => {
  const s = await fakeSmtp();
  try {
    await smtpSend({ host: "127.0.0.1", port: s.port, from: "x@y.z", to: "a@b.org", subject: "S", body: ".HIDDEN" });
    assert.match(s.data[0], /\r\n\r\n\.\.HIDDEN$/);
  } finally {
    s.server.close();
  }
});

test("smtpSend rejects when the server refuses the recipient", async () => {
  const s = await fakeSmtp("RCPT");
  try {
    await assert.rejects(smtpSend({ host: "127.0.0.1", port: s.port, from: "x@y.z", to: "a@b.org", subject: "S", body: "B" }), /550/);
  } finally {
    s.server.close();
  }
});

test("deliverEmail acknowledges only when no SMTP host is set", async () => {
  assert.equal(await deliverEmail("a@b.org", "S", "B", {}), "QUEUED EMAIL TO a@b.org");
  assert.equal(await deliverEmail("a@b.org", "S", "B", { QSOLINK_SMTP_HOST: "${QSOLINK_SMTP_HOST}" }), "QUEUED EMAIL TO a@b.org");
});

test("EMAIL through the gateway is sent over SMTP, signed and within every budget", async () => {
  const s = await fakeSmtp();
  const saved = { ...process.env };
  process.env.QSOLINK_SMTP_HOST = "127.0.0.1";
  process.env.QSOLINK_SMTP_PORT = String(s.port);
  process.env.QSOLINK_CALLSIGN = CS;
  try {
    for (const mode of Object.keys(BUDGETS) as Mode[]) {
      const r = await handle("EMAIL:a@b.org:ALL SAFE:AT SHELTER B", { agent: directAgent, callsign: CS, mode });
      assert.equal(r, `SENT EMAIL TO a@b.org ${CS}`);
      assert.ok(withinBudget(r, mode));
    }
    assert.equal(s.data.length, Object.keys(BUDGETS).length);
    assert.match(s.data[0], /Subject: ALL SAFE\r\n[\s\S]*\r\n\r\nAT SHELTER B$/);
    assert.ok(s.commands.includes("MAIL FROM:<k1abc@qsolink.local>"));
  } finally {
    process.env = saved;
    s.server.close();
  }
});

test("EMAIL with an unreachable SMTP server gives a signed ghost line naming the same line", async () => {
  const s = await fakeSmtp();
  const port = s.port;
  await new Promise((r) => s.server.close(r));
  const saved = { ...process.env };
  process.env.QSOLINK_SMTP_HOST = "127.0.0.1";
  process.env.QSOLINK_SMTP_PORT = String(port);
  try {
    const r = await handle("EMAIL:a@b.org:S:B", { agent: directAgent, callsign: CS });
    assert.equal(r, `ERR:NO SOURCE KEY:EMAIL:a@b.org:S:B ${CS}`);
  } finally {
    process.env = saved;
  }
});

test("mailbox stores messages per callsign with ids and reads them back in order", () => {
  const file = join(mkdtempSync(join(tmpdir(), "qso-")), "sub", "mailbox.jsonl");
  assert.deepEqual(readMailbox(file, "W1AW"), []);
  const a = storeMessage(file, "W1AW", "ALL SAFE", CS);
  const b = storeMessage(file, "N4HUR", "BRIDGE OUT", CS);
  const c = storeMessage(file, "W1AW", "BACK AT 6", CS);
  assert.deepEqual([a.id, b.id, c.id], ["M1", "M2", "M3"]);
  assert.deepEqual(readMailbox(file, "W1AW").map((m) => [m.id, m.text, m.via]), [["M1", "ALL SAFE", CS], ["M3", "BACK AT 6", CS]]);
  assert.equal(readMailbox(file, "N4HUR")[0].text, "BRIDGE OUT");
  assert.equal(readFileSync(file, "utf8").trim().split("\n").length, 3);
});

test("deliverMessage acknowledges only when no mailbox is set", () => {
  assert.equal(deliverMessage("W1AW", "HI", {}), "QUEUED MSG TO W1AW");
});

test("MSG through the gateway is stored, signed and within every budget", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "qso-")), "mailbox.jsonl");
  const saved = { ...process.env };
  process.env.QSOLINK_MAILBOX = file;
  process.env.QSOLINK_CALLSIGN = CS;
  try {
    const replies: string[] = [];
    for (const mode of Object.keys(BUDGETS) as Mode[]) {
      const r = await handle("MSG:W1AW:ALL SAFE AT SHELTER B", { agent: directAgent, callsign: CS, mode });
      assert.ok(withinBudget(r, mode));
      assert.ok(r.endsWith(` ${CS}`));
      replies.push(r);
    }
    assert.deepEqual(replies, ["M1", "M2", "M3"].map((id) => `STORED MSG ${id} FOR W1AW ${CS}`));
    assert.deepEqual(readMailbox(file, "W1AW").map((m) => m.text), Array(3).fill("ALL SAFE AT SHELTER B"));
  } finally {
    process.env = saved;
  }
});

test("mailbox ids never repeat after lines are removed or the file is deleted", () => {
  const file = join(mkdtempSync(join(tmpdir(), "qso-")), "mailbox.jsonl");
  storeMessage(file, "W1AW", "ONE", CS);
  storeMessage(file, "W1AW", "TWO", CS);
  writeFileSync(file, readFileSync(file, "utf8").split("\n")[1] + "\n"); // M1 removed, M2 left
  assert.equal(storeMessage(file, "W1AW", "THREE", CS).id, "M3");
  unlinkSync(file); // whole mailbox deleted
  assert.equal(storeMessage(file, "W1AW", "FOUR", CS).id, "M4");
  assert.equal(deliverMessage("W1AW", "FIVE", { QSOLINK_MAILBOX: file, QSOLINK_CALLSIGN: CS }).includes("M5"), true);
});
