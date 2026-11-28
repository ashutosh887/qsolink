// Shared by hook scripts: read the event JSON from stdin.
// Set QSOLINK_HOOK_LOG to a file path to record each hook decision (for the demo and for debugging).
import { appendFileSync } from "node:fs";
import { BUDGETS, DEFAULT_MODE } from "../../../src/budget.ts";

export async function readEvent() {
  let data = "";
  for await (const chunk of process.stdin) data += chunk;
  try {
    return JSON.parse(data || "{}");
  } catch {
    return {};
  }
}

export function log(hook, decision, detail = "") {
  const file = process.env.QSOLINK_HOOK_LOG;
  if (file) appendFileSync(file, JSON.stringify({ t: new Date().toISOString(), hook, decision, detail }) + "\n");
}

// The band mode comes from the environment, never from the model. Unknown values fall back to the default.
export function currentMode() {
  const m = process.env.QSOLINK_MODE;
  return m && Object.hasOwn(BUDGETS, m) ? m : DEFAULT_MODE;
}
