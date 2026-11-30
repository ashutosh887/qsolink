// Edge cases for the headless Kiro agent: its temp folder is deleted, and a timeout kills the whole process group.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { kiroAgent } from "../src/agents.ts";
import { parse } from "../src/templates.ts";

const req = parse("WX:97035") as never;
// Read once at load and restored as a real path: on the Linux CI runner tmpdir() returned "undefined" after deleting TMPDIR.
const TMP = tmpdir();
const qsoDirs = () => readdirSync(tmpdir()).filter((n) => n.startsWith("qsolink-"));

function withFakeKiro<T>(script: string, run: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(TMP, "qso-fake-"));
  const bin = join(dir, "kiro-cli");
  writeFileSync(bin, `#!/usr/bin/env node\n${script}\n`);
  chmodSync(bin, 0o755);
  const saved = process.env.PATH;
  process.env.PATH = `${dir}:${saved}`;
  return run(dir).finally(() => { process.env.PATH = saved; });
}

test("kiroAgent removes its temp folder after a reply and after a failure", async () => {
  // Other test files create qsolink-* folders in parallel, so this test gets its own TMPDIR.
  const savedTmp = process.env.TMPDIR;
  process.env.TMPDIR = mkdtempSync(join(TMP, "qso-agenttmp-"));
  try {
  const before = qsoDirs().length;
  const ok = await withFakeKiro(
    `import { appendFileSync } from "node:fs"; appendFileSync(process.env.QSOLINK_OUTBOX, JSON.stringify({ reply: "OK N0CALL" }) + "\\n");`,
    () => kiroAgent({ timeoutMs: 10_000 })(req, "WX:97035"),
  );
  assert.equal(ok, "OK N0CALL");
  const none = await withFakeKiro(`process.exit(1);`, () => kiroAgent({ timeoutMs: 10_000 })(req, "WX:97035"));
  assert.equal(none, null);
  assert.equal(qsoDirs().length, before, "no qsolink-* folder left behind");
  } finally { process.env.TMPDIR = savedTmp ?? TMP; }
});

test("kiroAgent on timeout kills the child and the process it started", async () => {
  const pidFile = join(mkdtempSync(join(TMP, "qso-pid-")), "grandchild.pid");
  const t0 = Date.now();
  const reply = await withFakeKiro(
    `import { spawn } from "node:child_process"; import { writeFileSync } from "node:fs";
     const g = spawn("sleep", ["30"], { stdio: "ignore" }); writeFileSync(${JSON.stringify(pidFile)}, String(g.pid)); setTimeout(() => {}, 60000);`,
    () => kiroAgent({ timeoutMs: 3000 })(req, "WX:97035"),
  );
  assert.equal(reply, null);
  assert.ok(Date.now() - t0 < 10_000);
  assert.ok(existsSync(pidFile));
  const pid = Number(readFileSync(pidFile, "utf8"));
  await new Promise((r) => setTimeout(r, 200));
  let alive = true;
  try { process.kill(pid, 0); } catch { alive = false; }
  assert.equal(alive, false, "the grandchild is gone");
});
