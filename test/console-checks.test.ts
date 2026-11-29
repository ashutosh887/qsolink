// Tests for the console's check rows: the text shown under each reply and the parse of the decisions array.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkText, checksSummary, type Decision } from "../site/src/lib/console.ts";

const ok = (check: string, reason: string, bytes: number | null = null, budget: number | null = null): Decision => ({ check, decision: "allow", reason, bytes, budget });

test("check rows read like the gateway log", () => {
  assert.equal(checkText(ok("budget", "102/256 bytes", 102, 256)), "budget 102/256 ok");
  assert.equal(checkText(ok("part97", "signed N0CALL")), "part97 signed N0CALL ok");
  assert.equal(checkText({ check: "part97", decision: "block", reason: "NO BUSINESS TRAFFIC", bytes: null, budget: null }), "part97 blocked: NO BUSINESS TRAFFIC");
});

test("summary counts passes or names the blocked checks", () => {
  assert.equal(checksSummary([ok("template", "parsed WX"), ok("budget", "1/256", 1, 256)]), "Checks: 2 of 2 ok");
  assert.equal(checksSummary([{ check: "template", decision: "block", reason: "case", bytes: null, budget: null }, ok("budget", "1/256", 1, 256)]), "Checks: template blocked");
});
