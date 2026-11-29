// Runs the real hook scripts in .kiro/hooks/scripts/ with crafted stdin and environment, and checks exit codes and output.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BUDGETS } from "../src/budget.ts";

const root = new URL("..", import.meta.url).pathname;
const CALL = "W1TEST";

function run(script: string, stdin: unknown, env: Record<string, string> = {}) {
  const r = spawnSync("node", [join(root, ".kiro/hooks/scripts", script)], {
    cwd: root,
    input: typeof stdin === "string" ? stdin : JSON.stringify(stdin),
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", QSOLINK_CALLSIGN: CALL, ...env },
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const send = (reply: string) => ({ tool_name: "send_reply", tool_input: { reply } });

test("budget: a reply over the hf300 budget exits 2 and names the count", () => {
  const reply = "A".repeat(BUDGETS.hf300 + 1 - CALL.length) + CALL;
  const r = run("budget.mjs", send(reply));
  assert.equal(r.code, 2);
  assert.match(r.err, new RegExp(`^ERR:BUDGET:${BUDGETS.hf300 + 1}/${BUDGETS.hf300} BYTES`));
});

test("budget: a reply of exactly the budget exits 0", () => {
  const r = run("budget.mjs", send("A".repeat(BUDGETS.hf300 - CALL.length) + CALL));
  assert.equal(r.code, 0);
});

test("budget: counts bytes, not characters", () => {
  const r = run("budget.mjs", send("é".repeat(BUDGETS.hf300 / 2 + 1)));
  assert.equal(r.code, 2);
});

test("budget: QSOLINK_MODE raises the budget and an unknown mode falls back to hf300", () => {
  const reply = "A".repeat(BUDGETS.hf300 + 10);
  assert.equal(run("budget.mjs", send(reply), { QSOLINK_MODE: "hf1200" }).code, 0);
  assert.equal(run("budget.mjs", send(reply), { QSOLINK_MODE: "nonsense" }).code, 2);
});

test("budget: the model cannot pick the mode through tool input", () => {
  const e = { tool_input: { reply: "A".repeat(BUDGETS.hf300 + 10), mode: "vara" } };
  assert.equal(run("budget.mjs", e).code, 2);
});

test("part97: a reply with no callsign exits 2", () => {
  const r = run("part97.mjs", send("WX 97035 SUNNY 60F"));
  assert.equal(r.code, 2);
  assert.match(r.err, /^ERR:PART97:NO CALLSIGN/);
});

test("part97: business traffic exits 2 even when signed", () => {
  const r = run("part97.mjs", send(`INVOICE 4411 DUE FRIDAY ${CALL}`));
  assert.equal(r.code, 2);
  assert.match(r.err, /ERR:PART97:NO BUSINESS TRAFFIC/);
});

test("part97: a signed plain reply exits 0, and trailing whitespace is tolerated", () => {
  assert.equal(run("part97.mjs", send(`WX 97035 SUNNY 60F ${CALL}`)).code, 0);
  assert.equal(run("part97.mjs", send(`OK ${CALL}\n`)).code, 0);
});

test("part97: the default callsign applies when QSOLINK_CALLSIGN is empty", () => {
  assert.equal(run("part97.mjs", send("OK N0CALL"), { QSOLINK_CALLSIGN: "" }).code, 0);
  assert.equal(run("part97.mjs", send(`OK ${CALL}`), { QSOLINK_CALLSIGN: "" }).code, 2);
});

test("budget and part97 treat empty or malformed stdin as an empty reply", () => {
  assert.equal(run("budget.mjs", "not json").code, 0);
  assert.equal(run("part97.mjs", "not json").code, 2);
  assert.equal(run("part97.mjs", {}).code, 2);
});

test("hook log records each decision when QSOLINK_HOOK_LOG is set", () => {
  const dir = mkdtempSync(join(tmpdir(), "qsl-hook-"));
  const logFile = join(dir, "hooks.jsonl");
  try {
    run("budget.mjs", send(`OK ${CALL}`), { QSOLINK_HOOK_LOG: logFile });
    run("part97.mjs", send("OK"), { QSOLINK_HOOK_LOG: logFile });
    const rows = readFileSync(logFile, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.deepEqual(rows.map((r) => [r.hook, r.decision]), [["budget", "allow"], ["part97", "block"]]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("template: a valid line prints PARSED with callsign and budget, and writes the request file", () => {
  const dir = mkdtempSync(join(tmpdir(), "qsl-hook-"));
  const file = join(dir, "request.json");
  try {
    const r = run("template.mjs", { prompt: "MSG:W1AW:HELLO PRI:EMERGENCY" }, { QSOLINK_REQUEST: file });
    assert.equal(r.code, 0);
    assert.match(r.out, /^PARSED /);
    assert.match(r.out, new RegExp(`PRECEDENCE=EMERGENCY CALLSIGN=${CALL} BUDGET=${BUDGETS.hf300}`));
    const req = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(req.template, "MSG");
    assert.equal(req.precedence, "EMERGENCY");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("template: a bad line exits 0 (it cannot block) and prints the ghost line to send", () => {
  const r = run("template.mjs", { prompt: "WX:9703" });
  assert.equal(r.code, 0);
  assert.match(r.out, /^MALFORMED\. Call send_reply with exactly this reply/);
  assert.match(r.out, new RegExp(`KEY:.* ${CALL}\\n$`));
});

test("template: user_prompt is read when prompt is absent", () => {
  assert.match(run("template.mjs", { user_prompt: "WX:97035" }).out, /^PARSED /);
});

test("review-diff: prints a DIFF header and exits 0 and ignores stdin", () => {
  const r = run("review-diff.mjs", "");
  assert.equal(r.code, 0);
  assert.match(r.out, /^DIFF/);
});
