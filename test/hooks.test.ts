import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const run = (script: string, event: object, env: Record<string, string> = {}) =>
  spawnSync("node", [`.kiro/hooks/scripts/${script}`], {
    input: JSON.stringify(event),
    encoding: "utf8",
    env: { ...process.env, QSOLINK_CALLSIGN: "K1ABC", ...env },
  });

const send = (reply: string) => ({ hook_event_name: "PreToolUse", tool_name: "send_reply", tool_input: { reply } });

test("budget hook allows a reply at the budget", () => {
  assert.equal(run("budget.mjs", send("x".repeat(256))).status, 0);
});

test("budget hook blocks a reply over the budget with the ghost message", () => {
  const r = run("budget.mjs", send("x".repeat(257)));
  assert.equal(r.status, 2);
  assert.equal(r.stderr.trim(), "ERR:BUDGET:257/256 BYTES");
});

test("budget hook counts bytes, not characters", () => {
  assert.equal(run("budget.mjs", send("é".repeat(129))).status, 2);
});

test("part97 hook allows a reply ending with the callsign", () => {
  assert.equal(run("part97.mjs", send("SUNNY 72F K1ABC")).status, 0);
});

test("part97 hook blocks a reply without the callsign", () => {
  const r = run("part97.mjs", send("SUNNY 72F"));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /NO CALLSIGN/);
});

test("part97 hook blocks business content", () => {
  const r = run("part97.mjs", send("PAY THE INVOICE K1ABC"));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /NO BUSINESS TRAFFIC/);
});

test("template hook prints the parsed request for a valid line", () => {
  const r = run("template.mjs", { hook_event_name: "UserPromptSubmit", prompt: "WX:97035" });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /PARSED .*"zip":"97035"/);
});

test("template hook prints the ghost line for a bad line and never blocks", () => {
  const r = run("template.mjs", { hook_event_name: "UserPromptSubmit", prompt: "wx:97035" });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /ERR:CASE KEY:WX:97035 K1ABC/);
});
